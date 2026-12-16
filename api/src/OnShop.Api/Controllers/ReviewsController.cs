using System.Security.Claims;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Identity;
using Microsoft.AspNetCore.Mvc;
using Microsoft.AspNetCore.RateLimiting;
using Microsoft.EntityFrameworkCore;
using OnShop.Api.Common;
using OnShop.Api.Contracts;
using OnShop.Domain;
using OnShop.Infrastructure.Identity;
using OnShop.Infrastructure.Persistence;

namespace OnShop.Api.Controllers;

/// <summary>
/// Customer reviews of products. Only a logged-in customer can write one, and the name on the review comes
/// from their account. An admin then approves or rejects it (Admin → Reviews). Only approved reviews are public.
/// The feature can be switched off in Settings ("site.reviews_enabled"): the endpoints then collect and return nothing.
/// </summary>
[ApiController]
public class ReviewsController(AppDbContext db, UserManager<AppUser> users) : ControllerBase
{
    private const int PageSize = 50;
    private const int MaxAuthor = 60;

    /// <summary>Reviews are on unless the administrator turned the setting off.</summary>
    private async Task<bool> EnabledAsync(CancellationToken ct)
    {
        var value = await db.Settings.AsNoTracking()
            .Where(s => s.Key == "site.reviews_enabled")
            .Select(s => s.Value)
            .FirstOrDefaultAsync(ct);
        return value != "false";
    }

    private Task<int> ProductIdAsync(string slug, CancellationToken ct)
    {
        slug = Uri.UnescapeDataString(slug);
        return db.Products.AsNoTracking()
            .Where(p => p.IsPublished && p.Translations.Any(t => t.Slug == slug))
            .Select(p => p.Id)
            .FirstOrDefaultAsync(ct);
    }

    // ---------------- storefront ----------------

    [HttpGet("api/catalog/products/{slug}/reviews"), AllowAnonymous]
    public async Task<ProductReviews> ForProduct(string slug, CancellationToken ct)
    {
        var productId = await ProductIdAsync(slug, ct);
        if (productId == 0 || !await EnabledAsync(ct))
            return new ProductReviews(false, null, 0, [0, 0, 0, 0, 0], []);

        var items = await db.ProductReviews.AsNoTracking()
            .Where(r => r.ProductId == productId && r.IsApproved)
            .OrderByDescending(r => r.CreatedAt)
            .Select(r => new PublicReview(r.Id, r.Author, r.Rating, r.Body, r.CreatedAt))
            .ToListAsync(ct);

        var distribution = new int[5];
        foreach (var review in items)
            if (review.Rating is >= 1 and <= 5) distribution[review.Rating - 1]++;

        double? average = items.Count == 0 ? null : Math.Round(items.Average(r => r.Rating), 1);
        return new ProductReviews(true, average, items.Count, distribution, items);
    }

    /// <summary>
    /// A review from a logged-in customer. It waits for the admin: nothing appears on the site until it is approved.
    /// </summary>
    [HttpPost("api/catalog/products/{slug}/reviews"), Authorize, EnableRateLimiting("reviews")]
    public async Task<IActionResult> Create(string slug, [FromBody] ReviewInput input, CancellationToken ct)
    {
        if (!int.TryParse(User.FindFirstValue("sub"), out var userId))
            return Unauthorized();
        var user = await users.FindByIdAsync(userId.ToString());
        if (user is null) return Unauthorized();

        if (!await EnabledAsync(ct))
            return BadRequest(new { error = "بخش نظرات در حال حاضر فعال نیست." });

        var productId = await ProductIdAsync(slug, ct);
        if (productId == 0) return NotFound();

        var body = (input.Body ?? string.Empty).Trim();

        if (input.Rating is < 1 or > 5)
            return BadRequest(new { error = "امتیاز باید بین ۱ تا ۵ باشد." });
        if (body.Length < 5)
            return BadRequest(new { error = "متن نظر باید حداقل ۵ کاراکتر باشد." });
        if (body.Length > 1000)
            return BadRequest(new { error = "متن نظر حداکثر ۱۰۰۰ کاراکتر است." });

        // The review shows the customer's own account name; a very long name is cut to the column size.
        var author = (user.FullName ?? user.UserName ?? "").Trim();
        if (author.Length == 0) author = "کاربر";
        if (author.Length > MaxAuthor) author = author[..MaxAuthor];

        db.ProductReviews.Add(new ProductReview
        {
            ProductId = productId,
            Author = author,
            Phone = user.PhoneNumber,
            Rating = input.Rating,
            Body = body,
            IsApproved = false,
        });
        await db.SaveChangesAsync(ct);
        return Ok(new { ok = true });
    }

    // ---------------- admin ----------------

    [HttpGet("api/admin/reviews"), Authorize(Policy = Permissions.ProductsManage)]
    public async Task<List<AdminReview>> List(
        [FromQuery] string? status, [FromQuery] int page = 1, CancellationToken ct = default)
    {
        var query = db.ProductReviews.AsNoTracking();
        if (status == "pending") query = query.Where(r => !r.IsApproved);
        else if (status == "approved") query = query.Where(r => r.IsApproved);

        return await query
            .OrderBy(r => r.IsApproved) // waiting reviews first
            .ThenByDescending(r => r.CreatedAt)
            .Skip((Math.Max(page, 1) - 1) * PageSize)
            .Take(PageSize)
            .Select(r => new AdminReview(
                r.Id, r.ProductId,
                r.Product.Translations.Where(t => t.Lang == Languages.Default).Select(t => t.Name).FirstOrDefault(),
                r.Product.Translations.Where(t => t.Lang == Languages.Default).Select(t => t.Slug).FirstOrDefault(),
                r.Author, r.Phone, r.Rating, r.Body, r.IsApproved, r.CreatedAt))
            .ToListAsync(ct);
    }

    /// <summary>How many reviews are waiting for the admin (used by the sidebar badge).</summary>
    [HttpGet("api/admin/reviews/pending-count"), Authorize(Policy = Permissions.ProductsManage)]
    public Task<int> PendingCount(CancellationToken ct) =>
        db.ProductReviews.CountAsync(r => !r.IsApproved, ct);

    [HttpPut("api/admin/reviews/{id:int}/approval"), Authorize(Policy = Permissions.ProductsManage)]
    public async Task<IActionResult> SetApproval(int id, [FromBody] ReviewApproval input, CancellationToken ct)
    {
        var row = await db.ProductReviews.FirstOrDefaultAsync(r => r.Id == id, ct);
        if (row is null) return NotFound();
        row.IsApproved = input.Approved;
        await db.SaveChangesAsync(ct);
        return NoContent();
    }

    [HttpDelete("api/admin/reviews/{id:int}"), Authorize(Policy = Permissions.ProductsManage)]
    public async Task<IActionResult> Delete(int id, CancellationToken ct)
    {
        await db.ProductReviews.Where(r => r.Id == id).ExecuteDeleteAsync(ct);
        return NoContent();
    }
}
