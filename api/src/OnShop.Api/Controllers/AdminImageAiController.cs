using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;
using OnShop.Api.Services;
using OnShop.Domain;
using OnShop.Infrastructure.Persistence;

namespace OnShop.Api.Controllers;

/// <summary>Media editors run the AI, so media access or the site settings permission is enough to read it.</summary>
public static class ImageAiPolicy
{
    public const string Name = "imageai.access";
}

public record ImageAiSaveDto(
    bool? Enabled,
    string? RemoveBgKey,
    bool? ClearRemoveBgKey,
    string? OpenAiKey,
    bool? ClearOpenAiKey,
    string? OpenAiBaseUrl,
    string? OpenAiModel);

/// <summary>
/// Image AI used by the admin media editor. Reading the status and running an edit needs media access;
/// changing the API keys needs the site settings permission, exactly like the payment gateway.
/// </summary>
[ApiController, Route("api/admin/media/ai"), Authorize(Policy = ImageAiPolicy.Name)]
public class AdminImageAiController(ImageAiSettingsStore store, ImageAiService ai, AppDbContext db) : ControllerBase
{
    private const long MaxBytes = 10 * 1024 * 1024;

    /// <summary>What is configured, without ever returning a key.</summary>
    [HttpGet]
    public async Task<ImageAiStatus> Get(CancellationToken ct)
    {
        var s = await store.GetAsync(ct);
        return new ImageAiStatus(
            s.Enabled, s.RemoveBgReady, s.GenerateReady,
            s.RemoveBgKey.Length > 0, s.OpenAiKey.Length > 0, s.OpenAiBaseUrl, s.OpenAiModel);
    }

    /// <summary>Writes only the fields sent. A blank key keeps the stored one; the clear flags remove it.</summary>
    [HttpPut, Authorize(Policy = Permissions.SettingsManage)]
    public async Task<ActionResult<ImageAiStatus>> Save(ImageAiSaveDto dto, CancellationToken ct)
    {
        if (dto.OpenAiBaseUrl is { Length: > 0 } baseUrl)
        {
            if (!Uri.TryCreate(baseUrl.Trim(), UriKind.Absolute, out var uri)
                || (uri.Scheme != Uri.UriSchemeHttp && uri.Scheme != Uri.UriSchemeHttps))
                return BadRequest(new { error = "آدرس سرویس هوش مصنوعی باید یک نشانی کامل http یا https باشد." });
        }
        if (dto.OpenAiModel is { Length: > 100 })
            return BadRequest(new { error = "نام مدل حداکثر ۱۰۰ کاراکتر است." });

        var rows = await db.Settings.Where(s => s.Key.StartsWith("ai.")).ToDictionaryAsync(s => s.Key, ct);

        Task Set(string key, string value)
        {
            if (rows.TryGetValue(key, out var row))
            {
                row.Value = value;
            }
            else
            {
                var added = new SiteSetting { Key = key, Value = value };
                db.Settings.Add(added);
                rows[key] = added;
            }
            return Task.CompletedTask;
        }

        static bool Secret(string? value) =>
            value is not null && value.Trim().Length >= 8 && value.Trim().Length <= 512 && !value.Contains('\n');

        if (dto.Enabled is { } enabled)
            await Set(ImageAiKeys.Enabled, enabled ? "true" : "false");

        if (dto.ClearRemoveBgKey == true)
            await Set(ImageAiKeys.RemoveBgKey, "");
        else if (dto.RemoveBgKey is { Length: > 0 } removeBgKey)
        {
            if (!Secret(removeBgKey))
                return BadRequest(new { error = "کلید remove.bg معتبر نیست (۸ تا ۵۱۲ کاراکتر، یک خط)." });
            await Set(ImageAiKeys.RemoveBgKey, removeBgKey.Trim());
        }

        if (dto.ClearOpenAiKey == true)
            await Set(ImageAiKeys.OpenAiKey, "");
        else if (dto.OpenAiKey is { Length: > 0 } openAiKey)
        {
            if (!Secret(openAiKey))
                return BadRequest(new { error = "کلید سرویس هوش مصنوعی معتبر نیست (۸ تا ۵۱۲ کاراکتر، یک خط)." });
            await Set(ImageAiKeys.OpenAiKey, openAiKey.Trim());
        }

        if (dto.OpenAiBaseUrl is not null)
            await Set(ImageAiKeys.OpenAiBaseUrl, dto.OpenAiBaseUrl.Trim().TrimEnd('/'));
        if (dto.OpenAiModel is not null)
            await Set(ImageAiKeys.OpenAiModel,
                string.IsNullOrWhiteSpace(dto.OpenAiModel) ? "gpt-image-1" : dto.OpenAiModel.Trim());

        await db.SaveChangesAsync(ct);

        var s = await store.GetAsync(ct);
        return new ImageAiStatus(
            s.Enabled, s.RemoveBgReady, s.GenerateReady,
            s.RemoveBgKey.Length > 0, s.OpenAiKey.Length > 0, s.OpenAiBaseUrl, s.OpenAiModel);
    }

    /// <summary>Cuts the subject out of a product photo and returns a transparent PNG.</summary>
    [HttpPost("remove-background"), RequestSizeLimit(MaxBytes + 1024)]
    public async Task<IActionResult> RemoveBackground(
        IFormFile? file, [FromForm] string? size, CancellationToken ct)
        => await Run(file, ct, bytes => ai.RemoveBackgroundAsync(bytes, size, ct));

    /// <summary>Retouches the photo (or replaces its scene) from a plain-language description.</summary>
    [HttpPost("edit"), RequestSizeLimit(MaxBytes + 1024)]
    public async Task<IActionResult> Edit(
        IFormFile? file, [FromForm] string? prompt, [FromForm] string? size, CancellationToken ct)
        => await Run(file, ct, bytes => ai.EditAsync(bytes, prompt ?? "", size, ct));

    private async Task<IActionResult> Run(IFormFile? file, CancellationToken ct, Func<byte[], Task<byte[]>> action)
    {
        if (file is null || file.Length == 0) return BadRequest(new { error = "فایلی ارسال نشد." });
        if (file.Length > MaxBytes) return BadRequest(new { error = "حجم فایل بیشتر از ۱۰ مگابایت است." });

        await using var buffer = new MemoryStream();
        await using (var source = file.OpenReadStream())
            await source.CopyToAsync(buffer, ct);

        try
        {
            var result = await action(buffer.ToArray());
            Response.Headers.CacheControl = "no-store";
            return File(result, "image/png");
        }
        catch (ImageAiException e)
        {
            return StatusCode(e.StatusCode, new { error = e.Message });
        }
    }
}
