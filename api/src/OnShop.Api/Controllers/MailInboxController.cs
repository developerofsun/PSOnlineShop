using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;
using OnShop.Domain;
using OnShop.Infrastructure.Persistence;

namespace OnShop.Api.Controllers;

/// <summary>
/// Admin inbox: lists received mail (Direction = "in") newest first and shows one message.
/// Access needs the mail.manage permission.
/// </summary>
[ApiController, Route("api/admin/mail/inbox")]
[Authorize(Policy = Permissions.MailManage)]
public class MailInboxController(AppDbContext db) : ControllerBase
{
    [HttpGet]
    public async Task<IActionResult> List(
        [FromQuery] string? q, [FromQuery] int page = 1, [FromQuery] int pageSize = 20, CancellationToken ct = default)
    {
        page = Math.Max(1, page);
        pageSize = Math.Clamp(pageSize, 1, 100);

        var query = db.MailMessages.AsNoTracking().Where(m => m.Direction == "in");
        if (!string.IsNullOrWhiteSpace(q))
        {
            var term = q.Trim();
            query = query.Where(m =>
                EF.Functions.ILike(m.Subject, $"%{term}%")
                || EF.Functions.ILike(m.From, $"%{term}%")
                || EF.Functions.ILike(m.To, $"%{term}%"));
        }

        var total = await query.CountAsync(ct);
        var items = await query
            .OrderByDescending(m => m.CreatedAt).ThenByDescending(m => m.Id)
            .Skip((page - 1) * pageSize).Take(pageSize)
            .Select(m => new
            {
                id = m.Id,
                from = m.From,
                to = m.To,
                cc = m.Cc,
                subject = m.Subject,
                createdAt = m.CreatedAt,
                hasHtml = m.BodyHtml != null && m.BodyHtml != "",
                snippet = m.BodyText.Length > 180 ? m.BodyText.Substring(0, 180) : m.BodyText,
            })
            .ToListAsync(ct);

        return Ok(new { items, total, page, pageSize });
    }

    [HttpGet("{id:int}")]
    public async Task<IActionResult> Get(int id, CancellationToken ct)
    {
        var msg = await db.MailMessages.AsNoTracking()
            .Where(m => m.Id == id && m.Direction == "in")
            .Select(m => new
            {
                id = m.Id,
                from = m.From,
                to = m.To,
                cc = m.Cc,
                subject = m.Subject,
                bodyText = m.BodyText,
                bodyHtml = m.BodyHtml,
                createdAt = m.CreatedAt,
                messageId = m.MessageId,
            })
            .FirstOrDefaultAsync(ct);

        if (msg is null) return NotFound(new { error = "ایمیل مورد نظر پیدا نشد." });
        return Ok(msg);
    }
}
