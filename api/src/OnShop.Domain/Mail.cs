namespace OnShop.Domain;

/// <summary>Where a mail row in the queue is: waiting to send, sent, or given up after too many failures.</summary>
public static class MailStatus
{
    public const string Queued = "queued";
    public const string Sent = "sent";
    public const string Failed = "failed";
    /// <summary>Received mail stored in the inbox (Direction = "in").</summary>
    public const string Received = "received";
}

/// <summary>
/// One mail row. Outgoing mail is saved as <see cref="MailStatus.Queued"/> first and sent later by the
/// mail queue, so nothing is lost when the SMTP server or the internet is down. Received mail from the
/// local Postfix delivery endpoint is saved with Direction = "in" and <see cref="MailStatus.Received"/>.
/// </summary>
public class MailMessage : Entity
{
    /// <summary>"out" for sent mail, "in" for received mail.</summary>
    public string Direction { get; set; } = "out";
    /// <summary>Sender address(es) of received mail, e.g. "Name &lt;addr@example.com&gt;" or a comma list.</summary>
    public string From { get; set; } = "";
    public string To { get; set; } = "";
    public string? Cc { get; set; }
    public string? Bcc { get; set; }
    public string Subject { get; set; } = "";
    public string BodyText { get; set; } = "";
    public string? BodyHtml { get; set; }
    public string Status { get; set; } = MailStatus.Queued;
    /// <summary>True for the "send test mail" button; kept apart from real shop mail.</summary>
    public bool IsTest { get; set; }
    public int Attempts { get; set; }
    /// <summary>When the queue may try again. Null = right away.</summary>
    public DateTime? NextAttemptAt { get; set; }
    public DateTime? LastAttemptAt { get; set; }
    public DateTime? SentAt { get; set; }
    /// <summary>RFC Message-ID returned by the SMTP server.</summary>
    public string? MessageId { get; set; }
    /// <summary>Last failure, readable by the admin.</summary>
    public string? Error { get; set; }

    /// <summary>Wait before the next try, after <paramref name="attempts"/> failed tries. Sent mail waits in the queue.</summary>
    public static readonly TimeSpan[] RetryDelays =
    [
        TimeSpan.FromMinutes(1),
        TimeSpan.FromMinutes(5),
        TimeSpan.FromMinutes(15),
        TimeSpan.FromMinutes(60),
        TimeSpan.FromMinutes(360),
    ];

    /// <summary>After this many failed tries the row is marked failed and no longer retried.</summary>
    public const int MaxAttempts = 6;

    public static DateTime? NextRetry(int attempts, DateTime now)
    {
        if (attempts >= MaxAttempts) return null;
        var delay = RetryDelays[Math.Clamp(attempts - 1, 0, RetryDelays.Length - 1)];
        return now.Add(delay);
    }
}
