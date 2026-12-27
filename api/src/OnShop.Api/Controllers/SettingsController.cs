using System.Text.RegularExpressions;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;
using OnShop.Api.Services;
using OnShop.Domain;
using OnShop.Infrastructure.Persistence;

namespace OnShop.Api.Controllers;

[ApiController]
public partial class SettingsController(AppDbContext db) : ControllerBase
{
    [GeneratedRegex("^#[0-9a-fA-F]{6}$")]
    private static partial Regex ColorRx();

    /// <summary>Only keys starting with "site." are public (site name, description...).</summary>
    [HttpGet("api/settings/public"), AllowAnonymous]
    public async Task<Dictionary<string, string?>> Public()
        => await db.Settings.AsNoTracking().Where(s => s.Key.StartsWith("site."))
            .ToDictionaryAsync(s => s.Key, s => s.Value);

    /// <summary>
    /// Every site setting. Payment and AI keys are excluded on purpose: they hold credentials and are
    /// reached through /api/admin/payment and /api/admin/media/ai, which never return them.
    /// </summary>
    [HttpGet("api/admin/settings"), Authorize(Policy = Permissions.SettingsManage)]
    public async Task<Dictionary<string, string?>> All()
        => await db.Settings.AsNoTracking()
            .Where(s => !s.Key.StartsWith("payment.") && !s.Key.StartsWith("ai.") && !s.Key.StartsWith("sms.") && !s.Key.StartsWith("mail."))
            .ToDictionaryAsync(s => s.Key, s => s.Value);

    [HttpPut("api/admin/settings"), Authorize(Policy = Permissions.SettingsManage)]
    public async Task<IActionResult> Save(Dictionary<string, string?> values)
    {
        if (values.Keys.Any(k => string.IsNullOrWhiteSpace(k) || k.Length > 128))
            return BadRequest(new { error = "کلید تنظیمات نامعتبر است." });

        // Payment keys hold credentials and are validated + written only by PaymentSettingsController.
        if (values.Keys.Any(PaymentKeys.IsReserved))
            return BadRequest(new { error = "تنظیمات درگاه پرداخت فقط از بخش «درگاه پرداخت» ذخیره می‌شود." });

        // AI keys are secret too, and are written only by /api/admin/media/ai.
        if (values.Keys.Any(ImageAiKeys.IsReserved))
            return BadRequest(new { error = "تنظیمات هوش مصنوعی تصویر فقط از بخش «هوش مصنوعی تصویر» ذخیره می‌شود." });

        // SMS keys hold the SMS panel password; they are written only by /api/admin/sms.
        if (values.Keys.Any(Services.SmsKeys.IsReserved))
            return BadRequest(new { error = "تنظیمات پیامک فقط از بخش «پیامک» ذخیره می‌شود." });

        // Mail keys hold the SMTP password; they are written only by /api/admin/mail.
        if (values.Keys.Any(Services.MailKeys.IsReserved))
            return BadRequest(new { error = "تنظیمات ایمیل فقط از بخش «ایمیل» ذخیره می‌شود." });

        // Logo: only a local upload (or empty). Minutes: a whole number 0..1440 (0 = unlimited).
        if (values.TryGetValue("site.logo_url", out var logo) && !Common.Text.IsLocalImage(logo))
            return BadRequest(new { error = "فقط تصاویر آپلودشده‌ی محلی برای لوگو مجاز هستند." });
        if (values.TryGetValue("site.favicon_url", out var favicon) && !Common.Text.IsLocalImage(favicon))
            return BadRequest(new { error = "فقط تصاویر آپلودشده‌ی محلی برای فاوآیکون مجاز هستند." });
        if (values.TryGetValue("site.strip_bg_image", out var stripImage) && !Common.Text.IsLocalImage(stripImage))
            return BadRequest(new { error = "فقط تصاویر آپلودشده‌ی محلی برای نوار بالای هدر مجاز هستند." });

        // Header sizes/colours (admin → Settings → Header). Ranges match the storefront's parser.
        foreach (var (key, min, max, label) in new[]
                 {
                     ("site.header_height", 48, 120, "ارتفاع نوار هدر"),
                     ("site.header_logo_height", 24, 96, "ارتفاع لوگو"),
                     ("site.header_logo_width", 60, 400, "حداکثر عرض لوگو"),
                     ("site.header_name_size", 16, 40, "اندازه نام فروشگاه در هدر"),
                     ("site.header_search_width", 0, 900, "عرض کادر جستجو"),
                     ("site.header_icon_size", 16, 36, "اندازه آیکون‌ها"),
                     ("site.header_cart_height", 32, 64, "ارتفاع دکمه سبد خرید"),
                     ("site.strip_height", 0, 120, "ارتفاع نوار بالای هدر"),
                 })
        {
            if (!values.TryGetValue(key, out var v) || string.IsNullOrWhiteSpace(v)) continue;
            if (!int.TryParse(v, out var n) || n < min || n > max)
                return BadRequest(new { error = $"{label} باید عددی بین {min} تا {max} باشد." });
        }
        foreach (var key in new[] { "site.header_bg_color", "site.header_text_color", "site.header_accent_color", "site.strip_bg_color", "site.strip_text_color" })
        {
            if (!values.TryGetValue(key, out var c) || string.IsNullOrWhiteSpace(c)) continue;
            if (!ColorRx().IsMatch(c)) return BadRequest(new { error = "رنگ‌های هدر باید به شکل #RRGGBB باشند." });
        }
        if (values.TryGetValue("site.header_preset", out var presetUp) && !string.IsNullOrWhiteSpace(presetUp)
            && !new[] { "brand", "dark", "light", "warm" }.Contains(presetUp))
            return BadRequest(new { error = "قالب هدر نامعتبر است." });
        if (values.TryGetValue("site.shop3d_daily_minutes", out var mins)
            && !(int.TryParse(mins, out var m) && m is >= 0 and <= 1440))
            return BadRequest(new { error = "محدودیت روزانه باید عددی بین ۰ تا ۱۴۴۰ دقیقه باشد." });

        // Slider size and spacing (admin → Settings → Slider). Ranges match the storefront's parser.
        foreach (var (key, min, max, label) in new[]
                 {
                     ("site.slider_height", 0, 900, "ارتفاع اسلایدر در کامپیوتر"),
                     ("site.slider_height_mobile", 0, 600, "ارتفاع اسلایدر در موبایل"),
                     ("site.slider_max_width", 0, 2400, "حداکثر عرض اسلایدر"),
                     ("site.slider_side_gap", 0, 200, "فاصله اسلایدر از چپ و راست"),
                     ("site.slider_radius", 0, 64, "گردی گوشه اسلایدر"),
                     ("site.slider_margin_top", 0, 160, "فاصله بالای اسلایدر"),
                     ("site.slider_margin_bottom", 0, 160, "فاصله پایین اسلایدر"),
                     ("site.slider_content_padding", 0, 100, "فاصله متن از لبه اسلاید"),
                 })
        {
            if (!values.TryGetValue(key, out var sv) || string.IsNullOrWhiteSpace(sv)) continue;
            if (!int.TryParse(sv, out var sn) || sn < min || sn > max)
                return BadRequest(new { error = $"{label} باید عددی بین {min} تا {max} باشد." });
        }

        // Page loader (admin → Settings → Loader): its colours and the scope it is shown in.
        foreach (var key in new[] { "site.loader_bg_color", "site.loader_text_color", "site.loader_accent_color" })
        {
            if (!values.TryGetValue(key, out var loaderColor) || string.IsNullOrWhiteSpace(loaderColor)) continue;
            if (!ColorRx().IsMatch(loaderColor))
                return BadRequest(new { error = "رنگ‌های لودر باید به شکل #RRGGBB باشند." });
        }
        // Section colours (admin → Settings → section colours): page, blocks, product cards, bottom menu, timer, footer.
        foreach (var key in new[]
                 {
                     "site.color_page_bg", "site.color_page_fg", "site.color_section_bg", "site.color_section_fg",
                     "site.color_card_bg", "site.color_card_fg", "site.color_dock_bg", "site.color_dock_fg",
                     "site.color_dock_active", "site.color_timer_bg", "site.color_timer_fg",
                     "site.color_footer_bg", "site.color_footer_fg",
                 })
        {
            if (!values.TryGetValue(key, out var sectionColor) || string.IsNullOrWhiteSpace(sectionColor)) continue;
            if (!ColorRx().IsMatch(sectionColor))
                return BadRequest(new { error = "رنگ بخش‌ها باید به شکل #RRGGBB باشند." });
        }
        if (values.TryGetValue("site.loader_scope", out var loaderScope) && !string.IsNullOrWhiteSpace(loaderScope)
            && !new[] { "home", "all" }.Contains(loaderScope))
            return BadRequest(new { error = "محل نمایش لودر نامعتبر است." });

        // Bottom menu (admin → Content → bottom menu): JSON with the shown tabs and their labels.
        if (values.TryGetValue("site.bottom_menu", out var bottomMenu) && !string.IsNullOrWhiteSpace(bottomMenu))
        {
            if (bottomMenu.Length > 4000)
                return BadRequest(new { error = "تنظیمات منوی پایین بیش از حد طولانی است." });
            try
            {
                using var doc = System.Text.Json.JsonDocument.Parse(bottomMenu);
                if (doc.RootElement.ValueKind != System.Text.Json.JsonValueKind.Object
                    || !doc.RootElement.TryGetProperty("items", out var items)
                    || items.ValueKind != System.Text.Json.JsonValueKind.Array)
                    return BadRequest(new { error = "تنظیمات منوی پایین نامعتبر است." });
            }
            catch (System.Text.Json.JsonException)
            {
                return BadRequest(new { error = "تنظیمات منوی پایین نامعتبر است." });
            }
        }

        var existing = await db.Settings.ToDictionaryAsync(s => s.Key);
        foreach (var (k, v) in values)
        {
            if (existing.TryGetValue(k, out var row)) row.Value = v;
            else db.Settings.Add(new SiteSetting { Key = k, Value = v });
        }
        await db.SaveChangesAsync();
        return NoContent();
    }
}
