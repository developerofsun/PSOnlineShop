using System.Security.Cryptography;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;
using OnShop.Api.Services;
using OnShop.Domain;
using OnShop.Infrastructure.Persistence;

namespace OnShop.Api.Controllers;

public record MailTestRequest(string? To);

/// <summary>
/// Mail (SMTP) configuration for Admin → Settings → Mail, plus the test button.
/// The password is write-only: GET only reports whether one is stored, and a blank password on save keeps it.
/// </summary>
[ApiController, Route("api/admin/mail")]
[Authorize(Policy = Permissions.SettingsManage)]
public class MailSettingsController(
    AppDbContext db, MailSettingsStore store, MailQueueService queue, ILogger<MailSettingsController> log) : ControllerBase
{
    [HttpGet]
    public async Task<IActionResult> Get(CancellationToken ct)
    {
        var s = await store.GetAsync(ct);
        var counts = await db.MailMessages.AsNoTracking()
            .Where(m => m.Direction == "out")
            .GroupBy(m => m.Status)
            .Select(g => new { Status = g.Key, Count = g.Count() })
            .ToDictionaryAsync(x => x.Status, x => x.Count, ct);

        var inboundSecret = await EnsureInboundSecretAsync(ct);

        return Ok(new
        {
            inboundSecret,
            host = s.Host,
            port = s.Port,
            security = s.Security,
            username = s.Username,
            hasPassword = !string.IsNullOrWhiteSpace(s.Password),
            fromAddress = s.FromAddress,
            fromName = s.FromName,
            ready = s.Ready,
            missing = s.Missing,
            queue = new
            {
                queued = counts.GetValueOrDefault(MailStatus.Queued),
                sent = counts.GetValueOrDefault(MailStatus.Sent),
                failed = counts.GetValueOrDefault(MailStatus.Failed),
            },
        });
    }

    [HttpPut]
    public async Task<IActionResult> Save(Dictionary<string, string?> values, CancellationToken ct)
    {
        var current = await store.GetAsync(ct);

        static string Pick(Dictionary<string, string?> v, string key, string fallback) =>
            v.TryGetValue(key, out var raw) && raw is not null ? raw.Trim() : fallback;

        var host = Pick(values, MailKeys.Host, current.Host);
        if (host.Length == 0) return BadRequest(new { error = "آدرس سرور SMTP را وارد کنید." });
        if (host.Length > 255 || host.Any(char.IsWhiteSpace))
            return BadRequest(new { error = "آدرس سرور SMTP نامعتبر است. فقط نام سرور یا IP را وارد کنید (مثل 127.0.0.1 یا smtp.example.com)." });

        var portRaw = Pick(values, MailKeys.Port, current.Port.ToString());
        if (!int.TryParse(portRaw, out var port) || port is < 1 or > 65535)
            return BadRequest(new { error = "پورت SMTP باید عددی بین ۱ تا ۶۵۵۳۵ باشد." });

        var security = MailSecurity.Canonical(Pick(values, MailKeys.Security, current.Security));

        var fromAddress = Pick(values, MailKeys.FromAddress, current.FromAddress);
        if (!MailSettings.IsEmail(fromAddress))
            return BadRequest(new { error = "نشانی فرستنده (From) معتبر نیست. مثل info@example.com وارد کنید." });

        var fromName = Pick(values, MailKeys.FromName, current.FromName);
        if (fromName.Length > 100 || fromName.Contains('\n') || fromName.Contains('\r'))
            return BadRequest(new { error = "نام فرستنده نامعتبر است." });

        var username = Pick(values, MailKeys.Username, current.Username);
        if (username.Length > 256 || username.Contains('\n') || username.Contains('\r'))
            return BadRequest(new { error = "نام کاربری SMTP نامعتبر است." });

        // Blank password = keep the stored one.
        var password = values.TryGetValue(MailKeys.Password, out var pw) && !string.IsNullOrWhiteSpace(pw)
            ? pw.Trim()
            : current.Password;
        if (password.Length > 512 || password.Contains('\n') || password.Contains('\r'))
            return BadRequest(new { error = "رمز عبور SMTP نامعتبر است." });

        var rows = await db.Settings.Where(s => s.Key.StartsWith("mail.")).ToDictionaryAsync(s => s.Key, ct);
        void Set(string key, string value)
        {
            if (rows.TryGetValue(key, out var row)) row.Value = value;
            else db.Settings.Add(new SiteSetting { Key = key, Value = value });
        }

        Set(MailKeys.Host, host);
        Set(MailKeys.Port, port.ToString());
        Set(MailKeys.Security, security);
        Set(MailKeys.Username, username);
        Set(MailKeys.Password, password);
        Set(MailKeys.FromAddress, fromAddress);
        Set(MailKeys.FromName, fromName);
        await db.SaveChangesAsync(ct);

        return await Get(ct);
    }

    /// <summary>Creates a new shared secret for POST /api/mail/inbound. The old secret stops working at once.</summary>
    [HttpPost("inbound-secret")]
    public async Task<IActionResult> RotateInboundSecret(CancellationToken ct)
    {
        var row = await db.Settings.FirstOrDefaultAsync(s => s.Key == MailKeys.InboundSecret, ct);
        var secret = GenerateSecret();
        if (row is null) db.Settings.Add(new SiteSetting { Key = MailKeys.InboundSecret, Value = secret });
        else row.Value = secret;
        await db.SaveChangesAsync(ct);
        return Ok(new { inboundSecret = secret });
    }

    private async Task<string> EnsureInboundSecretAsync(CancellationToken ct)
    {
        var row = await db.Settings.FirstOrDefaultAsync(s => s.Key == MailKeys.InboundSecret, ct);
        if (row is not null && !string.IsNullOrWhiteSpace(row.Value)) return row.Value.Trim();
        var secret = GenerateSecret();
        if (row is null) db.Settings.Add(new SiteSetting { Key = MailKeys.InboundSecret, Value = secret });
        else row.Value = secret;
        await db.SaveChangesAsync(ct);
        return secret;
    }

    private static string GenerateSecret() =>
        Convert.ToHexString(RandomNumberGenerator.GetBytes(32)).ToLowerInvariant();

    /// <summary>Queues a real test message and tries to send it at once. The result is the real SMTP outcome.</summary>
    [HttpPost("test")]
    public async Task<IActionResult> Test(MailTestRequest req, CancellationToken ct)
    {
        var to = req.To?.Trim() ?? "";
        if (!MailSettings.IsEmail(to))
            return BadRequest(new { error = "نشانی ایمیل گیرنده معتبر نیست." });

        var settings = await store.GetAsync(ct);
        if (settings.Missing is { } missing) return BadRequest(new { error = missing });

        var msg = await queue.EnqueueAsync(
            to: to,
            subject: "تست ایمیل فروشگاه",
            textBody: "این یک ایمیل آزمایشی از فروشگاه است. اگر آن را می‌بینید، ارسال ایمیل درست کار می‌کند.\r\n\r\n"
                      + $"زمان: {DateTime.Now:yyyy-MM-dd HH:mm}",
            isTest: true,
            ct: ct);

        var sent = await queue.TrySendNowAsync(msg.Id, ct);
        if (sent.Status == MailStatus.Sent)
            return Ok(new { sent = true, message = $"ایمیل آزمایشی به {to} فرستاده شد. صندوق ورودی (و پوشه‌ی هرزنامه) را بررسی کنید." });

        log.LogWarning("Test mail {Id} to {To} failed: {Error}", sent.Id, to, sent.Error);
        return BadRequest(new
        {
            error = $"ارسال ایمیل آزمایشی ناموفق بود: {sent.Error}",
            queued = sent.Status == MailStatus.Queued,
        });
    }
}
