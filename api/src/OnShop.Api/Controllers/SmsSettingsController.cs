using System.Security.Cryptography;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;
using OnShop.Api.Common;
using OnShop.Api.Services;
using OnShop.Domain;
using OnShop.Infrastructure.Persistence;

namespace OnShop.Api.Controllers;

public record SmsTestRequest(string Phone);

/// <summary>
/// SMS gateway (Asanak template) configuration for Admin → Settings → SMS.
/// The password is write-only: GET only reports whether one is stored, and a blank password on save keeps it.
/// </summary>
[ApiController, Route("api/admin/sms")]
[Authorize(Policy = Permissions.SettingsManage)]
public class SmsSettingsController(
    AppDbContext db, SmsSettingsStore store, ISmsSender sms, ILogger<SmsSettingsController> log) : ControllerBase
{
    [HttpGet]
    public async Task<IActionResult> Get(CancellationToken ct)
    {
        var s = await store.GetAsync(ct);
        return Ok(new
        {
            username = s.Username,
            hasPassword = !string.IsNullOrWhiteSpace(s.Password),
            baseUrl = s.BaseUrl,
            templateId = s.TemplateId,
            codeParameter = s.CodeParameter,
            ready = s.Ready,
            missing = s.Missing,
        });
    }

    [HttpPut]
    public async Task<IActionResult> Save(Dictionary<string, string?> values, CancellationToken ct)
    {
        var current = await store.GetAsync(ct);

        static string Pick(Dictionary<string, string?> v, string key, string fallback) =>
            v.TryGetValue(key, out var raw) && raw is not null ? raw.Trim() : fallback;

        var templateRaw = Pick(values, SmsKeys.TemplateId, current.TemplateId.ToString());
        if (templateRaw.Length == 0) templateRaw = "0";
        if (!int.TryParse(templateRaw, out var templateId) || templateId < 0 || templateId > 999_999_999)
            return BadRequest(new { error = "شماره قالب (Template ID) باید یک عدد درست باشد." });

        var baseUrl = Pick(values, SmsKeys.BaseUrl, current.BaseUrl);
        if (baseUrl.Length > 0 && (!Uri.TryCreate(baseUrl, UriKind.Absolute, out var uri)
                                   || (uri.Scheme != Uri.UriSchemeHttp && uri.Scheme != Uri.UriSchemeHttps)))
            return BadRequest(new { error = "آدرس سرویس پیامک باید یک نشانی کامل http یا https باشد." });

        var codeParameter = Pick(values, SmsKeys.CodeParameter, current.CodeParameter);
        if (codeParameter.Length == 0) codeParameter = "Code";
        if (codeParameter.Length > 64 || codeParameter.Contains('\n'))
            return BadRequest(new { error = "نام پارامتر کد در قالب پیامک نامعتبر است." });

        var username = Pick(values, SmsKeys.Username, current.Username);
        if (username.Length > 128) return BadRequest(new { error = "نام کاربری پیامک بیش از حد طولانی است." });

        // Blank password = keep the stored one.
        var password = values.TryGetValue(SmsKeys.Password, out var pw) && !string.IsNullOrWhiteSpace(pw)
            ? pw.Trim()
            : current.Password;
        if (password.Length > 512 || password.Contains('\n'))
            return BadRequest(new { error = "رمز عبور پیامک نامعتبر است." });

        var rows = await db.Settings.Where(s => s.Key.StartsWith("sms.")).ToDictionaryAsync(s => s.Key, ct);
        void Set(string key, string value)
        {
            if (rows.TryGetValue(key, out var row)) row.Value = value;
            else db.Settings.Add(new SiteSetting { Key = key, Value = value });
        }

        Set(SmsKeys.Username, username);
        Set(SmsKeys.Password, password);
        Set(SmsKeys.BaseUrl, baseUrl.Length == 0 ? "https://panel.asanak.com/webservice/v2rest" : baseUrl);
        Set(SmsKeys.TemplateId, templateId.ToString());
        Set(SmsKeys.CodeParameter, codeParameter);
        await db.SaveChangesAsync(ct);

        var saved = await store.GetAsync(ct);
        return Ok(new
        {
            username = saved.Username,
            hasPassword = !string.IsNullOrWhiteSpace(saved.Password),
            baseUrl = saved.BaseUrl,
            templateId = saved.TemplateId,
            codeParameter = saved.CodeParameter,
            ready = saved.Ready,
            missing = saved.Missing,
        });
    }

    /// <summary>Sends a real test code with the saved settings to the given mobile number.</summary>
    [HttpPost("test")]
    public async Task<IActionResult> Test(SmsTestRequest req, CancellationToken ct)
    {
        var phone = Text.NormalizePhone(req.Phone);
        if (!Text.IsMobile(phone))
            return BadRequest(new { error = "شماره موبایل نامعتبر است. شماره را به شکل ۰۹۱۲۳۴۵۶۷۸۹ وارد کنید." });

        var settings = await store.GetAsync(ct);
        if (settings.Missing is { } missing) return BadRequest(new { error = missing });

        var code = RandomNumberGenerator.GetInt32(0, 1_000_000).ToString("D6");
        var res = await sms.SendOtpAsync(phone, code, ct);
        if (!res.Ok)
        {
            log.LogWarning("Test SMS to {Phone} failed", phone);
            return BadRequest(new { error = res.Error ?? "ارسال پیامک آزمایشی ناموفق بود." });
        }
        return Ok(new { sent = true, message = "پیامک آزمایشی فرستاده شد. صندوق پیامک گوشی را بررسی کنید." });
    }
}
