using System.Net.Sockets;
using System.Security.Authentication;
using MailKit.Net.Smtp;
using MailKit.Security;
using Microsoft.EntityFrameworkCore;
using MimeKit;
using MimeKit.Utils;
using OnShop.Domain;
using OnShop.Infrastructure.Persistence;

namespace OnShop.Api.Services;

/// <summary>Setting keys for outgoing mail (SMTP). Hidden from the generic settings endpoints.</summary>
public static class MailKeys
{
    public const string Host = "mail.smtp.host";
    public const string Port = "mail.smtp.port";
    public const string Security = "mail.smtp.security";
    public const string Username = "mail.smtp.username";
    public const string Password = "mail.smtp.password";
    public const string FromAddress = "mail.from_address";
    public const string FromName = "mail.from_name";
    /// <summary>Shared secret that Postfix sends in X-Mail-Secret to POST /api/mail/inbound.</summary>
    public const string InboundSecret = "mail.inbound.secret";

    public static bool IsReserved(string? key) =>
        key is not null && key.StartsWith("mail.", StringComparison.OrdinalIgnoreCase);
}

/// <summary>Connection modes offered in the admin. "none" = plain SMTP (local Postfix); "starttls" = upgrade on 587; "ssl" = TLS on 465.</summary>
public static class MailSecurity
{
    public const string None = "none";
    public const string StartTls = "starttls";
    public const string Ssl = "ssl";
    public static readonly string[] All = [None, StartTls, Ssl];
    public static string Canonical(string? value) =>
        All.FirstOrDefault(v => v.Equals(value?.Trim(), StringComparison.OrdinalIgnoreCase)) ?? None;
}

/// <summary>The SMTP configuration in effect: database (admin panel) first, appsettings as the fallback.</summary>
public sealed record MailSettings
{
    public string Host { get; init; } = "127.0.0.1";
    public int Port { get; init; } = 587;
    public string Security { get; init; } = MailSecurity.None;
    public string Username { get; init; } = "";
    public string Password { get; init; } = "";
    public string FromAddress { get; init; } = "";
    public string FromName { get; init; } = "";

    /// <summary>True when a message can be sent with these values.</summary>
    public bool Ready => Missing is null;

    /// <summary>What is still missing, or null when ready.</summary>
    public string? Missing
    {
        get
        {
            var list = new List<string>();
            if (string.IsNullOrWhiteSpace(Host)) list.Add("آدرس سرور SMTP");
            if (Port is < 1 or > 65535) list.Add("پورت SMTP");
            if (!IsEmail(FromAddress)) list.Add("نشانی فرستنده (From)");
            return list.Count == 0 ? null : $"تنظیمات ایمیل کامل نیست؛ {string.Join("، ", list)} را وارد کنید.";
        }
    }

    public static bool IsEmail(string? value)
    {
        if (string.IsNullOrWhiteSpace(value)) return false;
        var s = value.Trim();
        var at = s.IndexOf('@');
        return at > 0 && at == s.LastIndexOf('@') && at < s.Length - 3
               && !s.Any(char.IsWhiteSpace)
               && s[(at + 1)..].Contains('.')
               && !s[(at + 1)..].StartsWith('.') && !s[(at + 1)..].EndsWith('.');
    }
}

/// <summary>Reads the mail settings per request, so saving them in the admin panel works without a restart.</summary>
public sealed class MailSettingsStore(AppDbContext db, IConfiguration config)
{
    public async Task<MailSettings> GetAsync(CancellationToken ct = default)
    {
        var rows = await db.Settings.AsNoTracking()
            .Where(s => s.Key.StartsWith("mail."))
            .ToDictionaryAsync(s => s.Key, s => s.Value, ct);

        string? Stored(string key) =>
            rows.TryGetValue(key, out var v) && !string.IsNullOrWhiteSpace(v) ? v.Trim() : null;

        string Config(string key) => config[key] is { Length: > 0 } c ? c.Trim() : "";

        var portRaw = Stored(MailKeys.Port) ?? Config("Mail:Smtp:Port");
        var port = int.TryParse(portRaw, out var p) ? p : 587;

        return new MailSettings
        {
            Host = Stored(MailKeys.Host) ?? (Config("Mail:Smtp:Host") is { Length: > 0 } h ? h : "127.0.0.1"),
            Port = port,
            Security = MailSecurity.Canonical(Stored(MailKeys.Security) ?? Config("Mail:Smtp:Security")),
            Username = Stored(MailKeys.Username) ?? Config("Mail:Smtp:Username"),
            Password = Stored(MailKeys.Password) ?? Config("Mail:Smtp:Password"),
            FromAddress = Stored(MailKeys.FromAddress) ?? Config("Mail:Smtp:FromAddress"),
            FromName = Stored(MailKeys.FromName) ?? Config("Mail:Smtp:FromName"),
        };
    }
}

/// <summary>Result of one send attempt. Error is a readable Persian message for the admin.</summary>
public readonly record struct MailSendResult(bool Ok, string? Error, string? MessageId);

public interface IMailSender
{
    /// <summary>Sends one message over SMTP using the given settings. Never throws for SMTP failures; returns them in the result.</summary>
    Task<MailSendResult> SendAsync(MailSettings settings, MailMessage message, CancellationToken ct = default);
}

/// <summary>Sends mail through MailKit (works with local Postfix on 127.0.0.1 and with any SMTP relay).</summary>
public class SmtpMailSender(ILogger<SmtpMailSender> log) : IMailSender
{
    private static readonly TimeSpan Timeout = TimeSpan.FromSeconds(25);

    public async Task<MailSendResult> SendAsync(MailSettings settings, MailMessage message, CancellationToken ct = default)
    {
        if (settings.Missing is { } missing)
            return new MailSendResult(false, missing, null);

        try
        {
            var mime = new MimeMessage();
            mime.From.Add(new MailboxAddress(settings.FromName, settings.FromAddress));
            AddAddresses(mime.To, message.To);
            if (!string.IsNullOrWhiteSpace(message.Cc)) AddAddresses(mime.Cc, message.Cc);
            if (!string.IsNullOrWhiteSpace(message.Bcc)) AddAddresses(mime.Bcc, message.Bcc);
            mime.Subject = message.Subject;
            mime.MessageId = MimeUtils.GenerateMessageId();

            var body = new BodyBuilder { TextBody = message.BodyText };
            if (!string.IsNullOrWhiteSpace(message.BodyHtml)) body.HtmlBody = message.BodyHtml;
            mime.Body = body.ToMessageBody();

            using var timeout = CancellationTokenSource.CreateLinkedTokenSource(ct);
            timeout.CancelAfter(Timeout);

            using var client = new SmtpClient { Timeout = (int)Timeout.TotalMilliseconds };
            var socketOptions = settings.Security switch
            {
                MailSecurity.StartTls => SecureSocketOptions.StartTls,
                MailSecurity.Ssl => SecureSocketOptions.SslOnConnect,
                _ => SecureSocketOptions.None,
            };
            await client.ConnectAsync(settings.Host, settings.Port, socketOptions, timeout.Token);
            if (!string.IsNullOrWhiteSpace(settings.Username))
                await client.AuthenticateAsync(settings.Username, settings.Password, timeout.Token);
            await client.SendAsync(mime, timeout.Token);
            await client.DisconnectAsync(true, timeout.Token);

            log.LogInformation("Mail {Id} sent to {To} (Message-Id {MessageId})", message.Id, message.To, mime.MessageId);
            return new MailSendResult(true, null, mime.MessageId);
        }
        catch (OperationCanceledException) when (!ct.IsCancellationRequested)
        {
            return new MailSendResult(false, "ارتباط با سرور SMTP بیش از حد طول کشید. سرور ایمیل و پورت را بررسی کنید.", null);
        }
        catch (MailKit.Security.AuthenticationException)
        {
            return new MailSendResult(false, "نام کاربری یا رمز عبور SMTP پذیرفته نشد.", null);
        }
        catch (SslHandshakeException ex)
        {
            return new MailSendResult(false, $"خطای امنیتی SSL/TLS در اتصال به سرور ایمیل: {ex.Message}", null);
        }
        catch (FormatException ex)
        {
            return new MailSendResult(false, $"نشانی ایمیل نامعتبر است: {ex.Message}", null);
        }
        catch (SmtpCommandException ex)
        {
            var detail = ex.Message;
            var hint = ex.ErrorCode switch
            {
                SmtpErrorCode.MessageNotAccepted => "سرور ایمیل پیام را نپذیرفت",
                SmtpErrorCode.SenderNotAccepted => "سرور ایمیل فرستنده را نپذیرفت. نشانی فرستنده باید متعلق به همین سرور باشد",
                SmtpErrorCode.RecipientNotAccepted => "سرور ایمیل گیرنده را نپذیرفت. نشانی گیرنده را بررسی کنید",
                _ => "خطا در گفتگو با سرور ایمیل",
            };
            return new MailSendResult(false, $"{hint}: {detail}", null);
        }
        catch (SmtpProtocolException ex)
        {
            var hint = settings.Security == MailSecurity.None
                ? " شاید سرور شما STARTTLS لازم دارد؛ نوع امنیت را تغییر دهید."
                : "";
            return new MailSendResult(false, $"پاسخ سرور ایمیل نامعتبر بود: {ex.Message}.{hint}", null);
        }
        catch (SocketException ex)
        {
            return new MailSendResult(false, $"ارتباط با سرور ایمیل برقرار نشد ({settings.Host}:{settings.Port}). سرویس ایمیل روی سرور را بررسی کنید. {ex.Message}", null);
        }
        catch (Exception ex) when (ex is IOException or InvalidOperationException)
        {
            return new MailSendResult(false, $"ارسال ایمیل ناموفق بود: {ex.Message}", null);
        }
    }

    private static void AddAddresses(InternetAddressList list, string raw)
    {
        foreach (var part in raw.Split([',', ';'], StringSplitOptions.RemoveEmptyEntries | StringSplitOptions.TrimEntries))
        {
            if (!MailboxAddress.TryParse(part, out var address))
                throw new FormatException(part);
            list.Add(address);
        }
    }
}

/// <summary>
/// The database mail queue. Outgoing mail is saved as a row first, then sent by the background loop.
/// A failed try stays queued with a growing delay (1m, 5m, 15m, 1h, 6h) and is marked failed after
/// <see cref="MailMessage.MaxAttempts"/> tries.
/// </summary>
public class MailQueueService(
    AppDbContext db, MailSettingsStore settingsStore, IMailSender sender, ILogger<MailQueueService> log)
{
    /// <summary>Saves a message in the queue. Nothing is sent here.</summary>
    public async Task<MailMessage> EnqueueAsync(
        string to, string subject, string textBody, string? htmlBody = null,
        string? cc = null, string? bcc = null, bool isTest = false, CancellationToken ct = default)
    {
        var now = DateTime.UtcNow;
        var msg = new MailMessage
        {
            Direction = "out",
            To = to.Trim(),
            Cc = string.IsNullOrWhiteSpace(cc) ? null : cc.Trim(),
            Bcc = string.IsNullOrWhiteSpace(bcc) ? null : bcc.Trim(),
            Subject = subject.Trim(),
            BodyText = textBody,
            BodyHtml = htmlBody,
            Status = MailStatus.Queued,
            IsTest = isTest,
            CreatedAt = now,
            NextAttemptAt = now,
        };
        db.MailMessages.Add(msg);
        await db.SaveChangesAsync(ct);
        return msg;
    }

    /// <summary>Sends a queued row right now, ignoring its scheduled time (used by the test button and the background loop).</summary>
    public async Task<MailMessage> TrySendNowAsync(int id, CancellationToken ct = default)
    {
        var msg = await db.MailMessages.FirstOrDefaultAsync(m => m.Id == id, ct)
            ?? throw new InvalidOperationException("Mail message not found.");
        if (msg.Status == MailStatus.Sent) return msg;

        // Push the scheduled time out a little, so the background loop does not pick the same row while we send it.
        msg.NextAttemptAt = DateTime.UtcNow.AddMinutes(1);
        await db.SaveChangesAsync(ct);

        var settings = await settingsStore.GetAsync(ct);
        await AttemptAsync(msg, settings, ct);
        return msg;
    }

    /// <summary>Sends up to 20 queued rows whose time has come. Returns how many were tried.</summary>
    public async Task<int> ProcessDueAsync(CancellationToken ct = default)
    {
        var now = DateTime.UtcNow;
        var due = await db.MailMessages
            .Where(m => m.Direction == "out" && m.Status == MailStatus.Queued
                        && (m.NextAttemptAt == null || m.NextAttemptAt <= now))
            .OrderBy(m => m.CreatedAt)
            .Take(20)
            .ToListAsync(ct);
        if (due.Count == 0) return 0;

        var settings = await settingsStore.GetAsync(ct);
        foreach (var msg in due)
        {
            ct.ThrowIfCancellationRequested();
            await AttemptAsync(msg, settings, ct);
        }
        return due.Count;
    }

    private async Task AttemptAsync(MailMessage msg, MailSettings settings, CancellationToken ct)
    {
        var now = DateTime.UtcNow;
        msg.Attempts++;
        msg.LastAttemptAt = now;
        msg.UpdatedAt = now;

        MailSendResult result;
        if (settings.Missing is { } missing)
            result = new MailSendResult(false, missing, null);
        else
            result = await sender.SendAsync(settings, msg, ct);

        if (result.Ok)
        {
            msg.Status = MailStatus.Sent;
            msg.SentAt = now;
            msg.MessageId = result.MessageId;
            msg.Error = null;
            msg.NextAttemptAt = null;
        }
        else
        {
            var error = result.Error ?? "ارسال ایمیل ناموفق بود.";
            msg.Error = error.Length > 2000 ? error[..2000] : error;
            msg.NextAttemptAt = MailMessage.NextRetry(msg.Attempts, now);
            if (msg.NextAttemptAt is null) msg.Status = MailStatus.Failed;
            log.LogWarning("Mail {Id} to {To} failed (attempt {Attempt}/{Max}): {Error}",
                msg.Id, msg.To, msg.Attempts, MailMessage.MaxAttempts, msg.Error);
        }

        await db.SaveChangesAsync(ct);
    }
}

/// <summary>Runs the mail queue every 15 seconds: queued rows are sent, failed ones retried on their schedule.</summary>
public class MailQueueBackgroundService(IServiceScopeFactory scopes, ILogger<MailQueueBackgroundService> log) : BackgroundService
{
    protected override async Task ExecuteAsync(CancellationToken stoppingToken)
    {
        using var timer = new PeriodicTimer(TimeSpan.FromSeconds(15));
        while (!stoppingToken.IsCancellationRequested)
        {
            try
            {
                using var scope = scopes.CreateScope();
                var queue = scope.ServiceProvider.GetRequiredService<MailQueueService>();
                await queue.ProcessDueAsync(stoppingToken);
            }
            catch (OperationCanceledException) when (stoppingToken.IsCancellationRequested)
            {
                break;
            }
            catch (Exception ex)
            {
                log.LogError(ex, "Mail queue iteration failed.");
            }

            try
            {
                if (!await timer.WaitForNextTickAsync(stoppingToken)) break;
            }
            catch (OperationCanceledException)
            {
                break;
            }
        }
    }
}
