using System.Security.Cryptography;
using System.Text;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;
using MimeKit;
using OnShop.Api.Services;
using OnShop.Domain;
using OnShop.Infrastructure.Persistence;

namespace OnShop.Api.Controllers;

/// <summary>
/// Receives mail from the local Postfix pipe delivery agent and saves it in MailMessages (Direction = "in").
/// The caller must send the shared secret in the X-Mail-Secret header. The body is the raw RFC 822 message.
/// A duplicate Message-ID is accepted and ignored, so Postfix can retry safely.
/// </summary>
[ApiController, Route("api/mail")]
public class MailInboundController(AppDbContext db, ILogger<MailInboundController> log) : ControllerBase
{
    public const int MaxBytes = 10 * 1024 * 1024;

    [HttpPost("inbound")]
    [AllowAnonymous]
    [RequestSizeLimit(MaxBytes)]
    public async Task<IActionResult> Inbound(CancellationToken ct)
    {
        var secretRow = await db.Settings.AsNoTracking()
            .FirstOrDefaultAsync(s => s.Key == MailKeys.InboundSecret, ct);
        var expected = secretRow?.Value?.Trim();
        if (string.IsNullOrEmpty(expected))
            return StatusCode(StatusCodes.Status503ServiceUnavailable,
                new { error = "رمز دریافت ایمیل تنظیم نشده است." });

        var provided = Request.Headers["X-Mail-Secret"].ToString().Trim();
        if (!SecretEquals(expected, provided))
        {
            log.LogWarning("Inbound mail rejected: bad or missing X-Mail-Secret from {Ip}",
                HttpContext.Connection.RemoteIpAddress);
            return Unauthorized(new { error = "رمز دریافت ایمیل نامعتبر است." });
        }

        byte[] raw;
        using (var buffer = new MemoryStream())
        {
            var chunk = new byte[81920];
            int read;
            while ((read = await Request.Body.ReadAsync(chunk, ct)) > 0)
            {
                if (buffer.Length + read > MaxBytes)
                    return StatusCode(StatusCodes.Status413PayloadTooLarge,
                        new { error = "حجم ایمیل بیش از حد مجاز است." });
                buffer.Write(chunk, 0, read);
            }
            raw = buffer.ToArray();
        }
        if (raw.Length == 0) return BadRequest(new { error = "ایمیل خالی است." });

        MimeMessage mime;
        try
        {
            using var stream = new MemoryStream(raw);
            mime = await MimeMessage.LoadAsync(stream, ct);
        }
        catch (Exception ex) when (ex is FormatException or IOException or ArgumentException or NotSupportedException)
        {
            log.LogWarning(ex, "Inbound mail could not be parsed.");
            return BadRequest(new { error = "ساختار ایمیل نامعتبر است." });
        }

        var messageId = Truncate(mime.MessageId?.Trim(), 256);
        if (!string.IsNullOrEmpty(messageId))
        {
            var exists = await db.MailMessages.AsNoTracking()
                .AnyAsync(m => m.Direction == "in" && m.MessageId == messageId, ct);
            if (exists) return Ok(new { ok = true, duplicate = true });
        }

        var msg = new MailMessage
        {
            Direction = "in",
            From = Truncate(FormatAddresses(mime.From), 1000) ?? "",
            To = Truncate(FormatAddresses(mime.To), 1000) ?? "",
            Cc = Truncate(FormatAddresses(mime.Cc), 1000),
            Subject = Truncate(mime.Subject?.Trim(), 500) ?? "",
            BodyText = mime.TextBody ?? "",
            BodyHtml = mime.HtmlBody,
            Status = MailStatus.Received,
            CreatedAt = DateTime.UtcNow,
            MessageId = string.IsNullOrEmpty(messageId) ? null : messageId,
        };
        db.MailMessages.Add(msg);
        await db.SaveChangesAsync(ct);

        log.LogInformation("Inbound mail {Id} received from {From} ({Subject})", msg.Id, msg.From, msg.Subject);
        return Ok(new { ok = true, id = msg.Id });
    }

    private static string FormatAddresses(InternetAddressList list) =>
        string.Join(", ", list.Mailboxes.Select(m => m.ToString()));

    private static string? Truncate(string? value, int max) =>
        string.IsNullOrEmpty(value) ? null : value.Length <= max ? value : value[..max];

    /// <summary>Compares two secrets in constant time, regardless of their lengths.</summary>
    private static bool SecretEquals(string expected, string provided)
    {
        if (string.IsNullOrEmpty(provided)) return false;
        var a = SHA256.HashData(Encoding.UTF8.GetBytes(expected));
        var b = SHA256.HashData(Encoding.UTF8.GetBytes(provided));
        return CryptographicOperations.FixedTimeEquals(a, b);
    }
}
