using System.Security.Cryptography;
using System.Text;
using System.Text.Json;
using Microsoft.EntityFrameworkCore;
using OnShop.Domain;
using OnShop.Infrastructure.Persistence;

namespace OnShop.Api.Services;

/// <summary>Setting keys for the SMS gateway (Asanak). Hidden from the generic settings endpoints.</summary>
public static class SmsKeys
{
    public const string Username = "sms.asanak.username";
    public const string Password = "sms.asanak.password";
    public const string BaseUrl = "sms.asanak.base_url";
    public const string TemplateId = "sms.asanak.template_id";
    public const string CodeParameter = "sms.asanak.code_parameter";

    public static bool IsReserved(string? key) =>
        key is not null && key.StartsWith("sms.", StringComparison.OrdinalIgnoreCase);
}

/// <summary>The SMS configuration in effect: database (admin panel) first, appsettings as the fallback.</summary>
public sealed record SmsSettings
{
    public string Username { get; init; } = "";
    public string Password { get; init; } = "";
    public string BaseUrl { get; init; } = "https://panel.asanak.com/webservice/v2rest";
    public int TemplateId { get; init; }
    public string CodeParameter { get; init; } = "Code";

    /// <summary>True when a message can be sent with these values.</summary>
    public bool Ready => !string.IsNullOrWhiteSpace(Username) && !string.IsNullOrWhiteSpace(Password)
                         && TemplateId > 0 && Uri.TryCreate(BaseUrl, UriKind.Absolute, out _);

    /// <summary>What is still missing, or null when ready.</summary>
    public string? Missing
    {
        get
        {
            var list = new List<string>();
            if (string.IsNullOrWhiteSpace(Username)) list.Add("نام کاربری");
            if (string.IsNullOrWhiteSpace(Password)) list.Add("رمز عبور");
            if (TemplateId <= 0) list.Add("شماره قالب (Template ID)");
            if (!Uri.TryCreate(BaseUrl, UriKind.Absolute, out var uri) || (uri.Scheme != "http" && uri.Scheme != "https"))
                list.Add("آدرس سرویس");
            return list.Count == 0 ? null : $"تنظیمات پیامک کامل نیست؛ {string.Join("، ", list)} را وارد کنید.";
        }
    }
}

/// <summary>Reads the SMS settings per request, so saving them in the admin panel works without a restart.</summary>
public sealed class SmsSettingsStore(AppDbContext db, IConfiguration config)
{
    public async Task<SmsSettings> GetAsync(CancellationToken ct = default)
    {
        var rows = await db.Settings.AsNoTracking()
            .Where(s => s.Key.StartsWith("sms."))
            .ToDictionaryAsync(s => s.Key, s => s.Value, ct);

        string? Stored(string key) =>
            rows.TryGetValue(key, out var v) && !string.IsNullOrWhiteSpace(v) ? v.Trim() : null;

        string Config(string key) => config[key] is { Length: > 0 } c ? c.Trim() : "";

        var templateRaw = Stored(SmsKeys.TemplateId) ?? Config("Sms:Asanak:TemplateId");
        int.TryParse(templateRaw, out var templateId);

        return new SmsSettings
        {
            Username = Stored(SmsKeys.Username) ?? Config("Sms:Asanak:Username"),
            Password = Stored(SmsKeys.Password) ?? Config("Sms:Asanak:Password"),
            BaseUrl = Stored(SmsKeys.BaseUrl) ?? (Config("Sms:Asanak:BaseUrl") is { Length: > 0 } baseUrl
                ? baseUrl
                : "https://panel.asanak.com/webservice/v2rest"),
            TemplateId = templateId,
            CodeParameter = Stored(SmsKeys.CodeParameter) ?? (Config("Sms:Asanak:CodeParameter") is { Length: > 0 } p
                ? p
                : "Code"),
        };
    }
}

/// <summary>Result of one SMS send. Error is a readable Persian message for the admin.</summary>
public readonly record struct SmsSendResult(bool Ok, string? Error);

public interface ISmsSender
{
    Task<SmsSendResult> SendOtpAsync(string phone, string code, CancellationToken ct = default);
}

/// <summary>Asanak template SMS, same request shape as the warehouse app's AsanakSmsService.</summary>
public class AsanakSmsSender(HttpClient http, SmsSettingsStore settings, ILogger<AsanakSmsSender> log) : ISmsSender
{
    public async Task<SmsSendResult> SendOtpAsync(string phone, string code, CancellationToken ct = default)
    {
        var s = await settings.GetAsync(ct);
        if (s.Missing is { } missing)
        {
            log.LogError("SMS (Asanak) is not ready: {Missing}", missing);
            return new SmsSendResult(false, missing);
        }

        try
        {
            // Asanak expects the country code form: 09xxxxxxxxx -> 989xxxxxxxxx
            var destination = phone.StartsWith('0') ? "98" + phone[1..] : phone;
            var payload = new
            {
                username = s.Username,
                password = s.Password,
                template_id = s.TemplateId,
                destination,
                parameters = new Dictionary<string, string> { [s.CodeParameter] = code },
            };
            var url = $"{s.BaseUrl.TrimEnd('/')}/template";
            using var content = new StringContent(JsonSerializer.Serialize(payload), Encoding.UTF8, "application/json");
            using var res = await http.PostAsync(url, content, ct);
            if (res.IsSuccessStatusCode)
            {
                log.LogInformation("OTP SMS sent to {Destination}", destination);
                return new SmsSendResult(true, null);
            }
            var body = await res.Content.ReadAsStringAsync(ct);
            log.LogWarning("OTP SMS failed to {Destination}: {Status} {Body}", destination, res.StatusCode, body);
            return new SmsSendResult(false,
                "ارسال پیامک ناموفق بود. نام کاربری، رمز عبور، شماره قالب و اعتبار پنل آسانک را بررسی کنید.");
        }
        catch (Exception ex) when (ex is HttpRequestException or TaskCanceledException)
        {
            log.LogError(ex, "OTP SMS exception to {Phone}", phone);
            return new SmsSendResult(false,
                "ارتباط با سرویس پیامک برقرار نشد. اتصال سرور به اینترنت و آدرس سرویس را بررسی کنید.");
        }
    }
}

/// <summary>One-time SMS codes: hashed in the database, short-lived, limited wrong guesses and resend cooldown.</summary>
public class OtpService(AppDbContext db, ISmsSender sms, ILogger<OtpService> log)
{
    public const int ExpiryMinutes = 5;
    private const int MaxAttempts = 5;
    private static readonly TimeSpan ResendCooldown = TimeSpan.FromSeconds(60);

    /// <summary>Creates a 6-digit code, stores its hash and sends it. Returns an error message or null on success.</summary>
    public async Task<string?> SendAsync(string phone, CancellationToken ct = default)
    {
        var now = DateTime.UtcNow;

        var last = await db.OtpCodes.Where(o => o.Phone == phone && o.ConsumedAt == null)
            .OrderByDescending(o => o.CreatedAt).FirstOrDefaultAsync(ct);
        if (last is not null && now - last.CreatedAt < ResendCooldown)
            return "کد قبلی فرستاده شده است. لطفاً یک دقیقه بعد دوباره تلاش کنید.";

        // Anti-spam: a phone number may ask for at most 5 codes per hour.
        var hourAgo = now.AddHours(-1);
        var recent = await db.OtpCodes.CountAsync(o => o.Phone == phone && o.CreatedAt >= hourAgo, ct);
        if (recent >= 5)
            return "تعداد درخواست کد برای این شماره زیاد است. لطفاً یک ساعت دیگر دوباره تلاش کنید.";

        // Retire every older unused code for this phone: only the newest code works.
        foreach (var old in await db.OtpCodes.Where(o => o.Phone == phone && o.ConsumedAt == null).ToListAsync(ct))
            old.ConsumedAt = now;

        var code = RandomNumberGenerator.GetInt32(0, 1_000_000).ToString("D6");
        var otp = new OtpCode
        {
            Phone = phone,
            CodeHash = Hash(code),
            CreatedAt = now,
            ExpiresAt = now.AddMinutes(ExpiryMinutes),
        };
        db.OtpCodes.Add(otp);
        await db.SaveChangesAsync(ct);

        var sent = await sms.SendOtpAsync(phone, code, ct);
        if (!sent.Ok)
        {
            otp.ConsumedAt = DateTime.UtcNow;
            await db.SaveChangesAsync(ct);
            return sent.Error ?? "ارسال پیامک ناموفق بود. لطفاً کمی بعد دوباره تلاش کنید.";
        }
        return null;
    }

    /// <summary>Checks the newest code for this phone. A right code is consumed; too many wrong tries kill it.</summary>
    public async Task<bool> VerifyAsync(string phone, string code, CancellationToken ct = default)
    {
        var now = DateTime.UtcNow;
        var otp = await db.OtpCodes.Where(o => o.Phone == phone && o.ConsumedAt == null)
            .OrderByDescending(o => o.CreatedAt).FirstOrDefaultAsync(ct);
        if (otp is null) return false;
        if (otp.ExpiresAt <= now || otp.FailedAttempts >= MaxAttempts)
        {
            otp.ConsumedAt = now;
            await db.SaveChangesAsync(ct);
            return false;
        }

        if (!CryptographicOperations.FixedTimeEquals(
                Encoding.UTF8.GetBytes(otp.CodeHash), Encoding.UTF8.GetBytes(Hash(code))))
        {
            otp.FailedAttempts++;
            if (otp.FailedAttempts >= MaxAttempts) otp.ConsumedAt = now;
            await db.SaveChangesAsync(ct);
            log.LogWarning("Wrong OTP for {Phone} (attempt {Attempt}/{Max})", phone, otp.FailedAttempts, MaxAttempts);
            return false;
        }

        otp.ConsumedAt = now;
        await db.SaveChangesAsync(ct);
        return true;
    }

    private static string Hash(string code) =>
        Convert.ToHexString(SHA256.HashData(Encoding.UTF8.GetBytes(code)));
}
