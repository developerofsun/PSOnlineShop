using Microsoft.EntityFrameworkCore;
using OnShop.Infrastructure.Persistence;

namespace OnShop.Api.Services;

/// <summary>
/// Canonical gateway names. The admin picks one of these in Admin → Settings → Payments; the same
/// names (plus the Mellat aliases) are accepted from Payment:Gateway in configuration.
/// </summary>
public static class PaymentGateways
{
    public const string Mellat = "BehpardakhtMellat";
    public const string Zarinpal = "Zarinpal";
    public const string Zibal = "Zibal";
    public const string Offline = "Offline";
    public const string Fake = "Fake";

    /// <summary>Gateways offered in the admin panel, in display order.</summary>
    public static readonly string[] All = [Mellat, Zarinpal, Zibal, Offline, Fake];

    /// <summary>The canonical spelling of a configured name, or null when it is not a known gateway.</summary>
    public static string? Canonical(string? name) => name?.Trim().ToLowerInvariant() switch
    {
        "behpardakhtmellat" or "behpardakht" or "mellat" => Mellat,
        "zarinpal" => Zarinpal,
        "zibal" => Zibal,
        "offline" => Offline,
        "fake" => Fake,
        _ => null
    };
}

/// <summary>
/// Setting keys for the payment gateway. These are stored in SiteSetting like everything else, but
/// they are reserved: the generic settings endpoints hide them, because the terminal password is one
/// of them and GET /api/admin/settings returns every row.
/// </summary>
public static class PaymentKeys
{
    public const string Gateway = "payment.gateway";
    public const string CustomerChoice = "payment.customer_choice";
    public const string ZarinpalMerchantId = "payment.zarinpal.merchant_id";
    public const string ZarinpalSandbox = "payment.zarinpal.sandbox";
    public const string ZibalMerchant = "payment.zibal.merchant";
    public const string MellatTerminalId = "payment.mellat.terminal_id";
    public const string MellatUserName = "payment.mellat.user_name";
    public const string MellatUserPassword = "payment.mellat.user_password";
    public const string MellatServiceUrl = "payment.mellat.service_url";
    public const string MellatStartPayUrl = "payment.mellat.start_pay_url";

    /// <summary>Keys the payment endpoints own; the generic settings endpoint must not read or write them.</summary>
    public static readonly string[] All =
    [
        Gateway,
        CustomerChoice,
        ZarinpalMerchantId, ZarinpalSandbox,
        ZibalMerchant,
        MellatTerminalId, MellatUserName, MellatUserPassword, MellatServiceUrl, MellatStartPayUrl
    ];

    public static bool IsReserved(string? key) =>
        key is not null && key.StartsWith("payment.", StringComparison.OrdinalIgnoreCase);
}

/// <summary>
/// The payment configuration in effect for one request: the database wins, configuration is the
/// fallback so an existing deployment keeps working without touching the admin panel.
/// </summary>
public sealed record PaymentSettings
{
    public string Gateway { get; init; } = PaymentGateways.Fake;

    /// <summary>When on, the checkout page lets the customer pick among the gateways that are ready.</summary>
    public bool CustomerChoice { get; init; }

    public string ZarinpalMerchantId { get; init; } = "";
    public bool ZarinpalSandbox { get; init; }

    public string ZibalMerchant { get; init; } = "";

    public string MellatTerminalId { get; init; } = "";
    public string MellatUserName { get; init; } = "";
    public string MellatUserPassword { get; init; } = "";
    public string MellatServiceUrl { get; init; } = "";
    public string MellatStartPayUrl { get; init; } = "";
}

/// <summary>
/// Reads the payment settings for the current request. Resolved per request (scoped) instead of at
/// startup, so saving the gateway in the admin panel takes effect without restarting the API.
/// </summary>
public sealed class PaymentSettingsStore(AppDbContext db, IConfiguration config)
{
    private const string DefaultMellatServiceUrl = "https://bpm.shaparak.ir/pgwchannel/services/pgw";
    private const string DefaultMellatStartPayUrl = "https://bpm.shaparak.ir/pgwchannel/startpay.mellat";

    public async Task<PaymentSettings> GetAsync(CancellationToken ct)
    {
        var rows = await db.Settings.AsNoTracking()
            .Where(s => s.Key.StartsWith("payment."))
            .ToDictionaryAsync(s => s.Key, s => s.Value, ct);

        string? Stored(string key) =>
            rows.TryGetValue(key, out var v) && !string.IsNullOrWhiteSpace(v) ? v.Trim() : null;

        string Config(string key) => config[key] is { Length: > 0 } c ? c.Trim() : "";

        static string Or(IConfiguration cfg, string key, string fallback) =>
            cfg[key] is { Length: > 0 } v ? v.Trim() : fallback;

        bool StoredFlag(string key, string configKey)
        {
            var stored = Stored(key);
            if (stored is null) return config.GetValue(configKey, false);

            return stored.Equals("true", StringComparison.OrdinalIgnoreCase) || stored == "1";
        }

        return new PaymentSettings
        {
            Gateway = PaymentGateways.Canonical(Stored(PaymentKeys.Gateway) ?? config["Payment:Gateway"])
                      ?? "",
            CustomerChoice = StoredFlag(PaymentKeys.CustomerChoice, "Payment:CustomerChoice"),
            ZarinpalMerchantId = Stored(PaymentKeys.ZarinpalMerchantId) ?? Config("Payment:Zarinpal:MerchantId"),
            ZarinpalSandbox = StoredFlag(PaymentKeys.ZarinpalSandbox, "Payment:Zarinpal:Sandbox"),
            ZibalMerchant = Stored(PaymentKeys.ZibalMerchant) ?? Config("Payment:Zibal:Merchant"),
            MellatTerminalId = Stored(PaymentKeys.MellatTerminalId) ?? Config("Payment:Mellat:TerminalId"),
            MellatUserName = Stored(PaymentKeys.MellatUserName) ?? Config("Payment:Mellat:UserName"),
            MellatUserPassword = Stored(PaymentKeys.MellatUserPassword) ?? Config("Payment:Mellat:UserPassword"),
            MellatServiceUrl = Stored(PaymentKeys.MellatServiceUrl) ?? Or(config, "Payment:Mellat:ServiceUrl", DefaultMellatServiceUrl),
            MellatStartPayUrl = Stored(PaymentKeys.MellatStartPayUrl) ?? Or(config, "Payment:Mellat:StartPayUrl", DefaultMellatStartPayUrl)
        };
    }
}

/// <summary>
/// Whether a gateway can take a payment as configured. Saving is never blocked by this: the admin panel
/// shows what is still missing so a half-filled gateway is never a mystery.
/// </summary>
public static class PaymentReadiness
{
    /// <summary>What is still missing before that gateway can take a payment, or null when it is ready.</summary>
    public static string? Missing(PaymentSettings s, string? gateway) => PaymentGateways.Canonical(gateway) switch
    {
        PaymentGateways.Mellat => new[]
        {
            (string.IsNullOrWhiteSpace(s.MellatTerminalId), "شماره ترمینال"),
            (string.IsNullOrWhiteSpace(s.MellatUserName), "نام کاربری"),
            (string.IsNullOrWhiteSpace(s.MellatUserPassword), "رمز درگاه"),
        }.Where(x => x.Item1).Select(x => x.Item2).ToList() is { Count: > 0 } missing
            ? $"درگاه به‌پرداخت ملت هنوز {string.Join("، ", missing)} را ندارد؛ تا تکمیل آن پرداخت انجام نمی‌شود."
            : null,

        PaymentGateways.Zarinpal when string.IsNullOrWhiteSpace(s.ZarinpalMerchantId) =>
            "شناسه پذیرنده (Merchant ID) زرین‌پال را وارد کنید؛ تا آن زمان پرداخت انجام نمی‌شود.",

        PaymentGateways.Zibal when string.IsNullOrWhiteSpace(s.ZibalMerchant) =>
            "کد پذیرنده (Merchant) زیبال را وارد کنید؛ تا آن زمان پرداخت انجام نمی‌شود.",

        PaymentGateways.Zarinpal or PaymentGateways.Zibal or PaymentGateways.Offline or PaymentGateways.Fake => null,

        _ => "درگاه پرداخت انتخاب‌شده معتبر نیست."
    };
}

/// <summary>One gateway a customer may pick at checkout (key is the canonical gateway name).</summary>
public sealed record PaymentChoice(string Key, bool RequiresPayment);

/// <summary>Thrown when the gateway chosen in settings cannot be used as configured.</summary>
public sealed class PaymentConfigurationException(string message) : Exception(message);

/// <summary>
/// Picks the active gateway for the current request. All gateways are registered once at startup and
/// the choice is made here, which is what lets an admin switch providers without a restart.
/// </summary>
public sealed class PaymentGatewayResolver(
    PaymentSettingsStore store,
    MellatPaymentGateway mellat,
    ZarinpalPaymentGateway zarinpal,
    ZibalPaymentGateway zibal,
    OfflinePaymentGateway offline,
    FakePaymentGateway fake,
    IHostEnvironment env)
{
    public async Task<(IPaymentGateway Gateway, PaymentSettings Settings)> ResolveAsync(CancellationToken ct) =>
        await ResolveAsync(null, ct);

    /// <summary>
    /// The gateway for a new payment. <paramref name="requested"/> is the customer's pick from the
    /// checkout page; it is honoured only when the admin allows a choice and that gateway is ready,
    /// otherwise the configured gateway is used (which is also what an older client sends).
    /// </summary>
    public async Task<(IPaymentGateway Gateway, PaymentSettings Settings)> ResolveAsync(
        string? requested, CancellationToken ct)
    {
        var settings = await store.GetAsync(ct);

        var name = PaymentGateways.Canonical(settings.Gateway)
                   ?? throw new PaymentConfigurationException(
                       $"Unknown payment gateway '{settings.Gateway}'. Choose one in Admin → Settings → Payments.");

        var picked = PaymentGateways.Canonical(requested);
        if (settings.CustomerChoice && picked is not null && Selectable(settings).Any(c => c.Key == picked))
            name = picked;

        return (ByName(name), settings);
    }

    /// <summary>
    /// The callback does not say which gateway sent it, so the configured gateway is tried first and,
    /// when the admin allows a choice, the other ready gateways are asked in turn: each one only
    /// recognizes its own parameters (Mellat posts a form, Zibal sends trackId, Zarinpal an authority).
    /// </summary>
    public async Task<(IPaymentGateway Gateway, PaymentSettings Settings)> ResolveCallbackAsync(
        HttpRequest request, CancellationToken ct)
    {
        var settings = await store.GetAsync(ct);
        var configured = ByName(PaymentGateways.Canonical(settings.Gateway)
            ?? throw new PaymentConfigurationException(
                $"Unknown payment gateway '{settings.Gateway}'. Choose one in Admin → Settings → Payments."));

        if (await configured.ReadCallbackAsync(request, ct) is not null) return (configured, settings);
        if (!settings.CustomerChoice) return (configured, settings);

        foreach (var candidate in new IPaymentGateway[] { zibal, mellat, zarinpal })
        {
            if (candidate.Name == configured.Name) continue;
            if (PaymentReadiness.Missing(settings, candidate.Name) is not null) continue;
            if (await candidate.ReadCallbackAsync(request, ct) is not null) return (candidate, settings);
        }

        return (configured, settings);
    }

    /// <summary>Gateways the checkout page may offer, or null when the admin keeps the choice to themselves.</summary>
    public async Task<IReadOnlyList<PaymentChoice>?> SelectableAsync(CancellationToken ct)
    {
        var settings = await store.GetAsync(ct);
        return settings.CustomerChoice ? Selectable(settings) : null;
    }

    /// <summary>The gateway instance for a canonical name (for routes that work with every gateway).</summary>
    public IPaymentGateway ForName(string name) => ByName(PaymentGateways.Canonical(name) ?? string.Empty);

    /// <summary>
    /// The configured gateway plus every other gateway that has all of its credentials. Cash on delivery
    /// is only offered when the shop itself runs on it, so enabling the choice never quietly adds COD.
    /// </summary>
    private List<PaymentChoice> Selectable(PaymentSettings settings)
    {
        var configured = PaymentGateways.Canonical(settings.Gateway);
        var list = new List<PaymentChoice>();
        foreach (var name in PaymentGateways.All)
        {
            if (name == PaymentGateways.Fake) continue; // development only, never offered to customers
            if (name == PaymentGateways.Offline && name != configured) continue;
            if (PaymentReadiness.Missing(settings, name) is not null) continue;
            list.Add(new PaymentChoice(name, ByName(name).RequiresPayment));
        }
        return list.OrderByDescending(c => c.Key == configured).ToList();
    }

    /// <summary>The gateway instance for a canonical name; the Fake one is refused in Production.</summary>
    private IPaymentGateway ByName(string name)
    {
        if (name == PaymentGateways.Fake && env.IsProduction())
            throw new PaymentConfigurationException(
                "The Fake payment gateway must not be used in Production. Choose a real gateway in Admin → Settings → Payments.");

        return name switch
        {
            PaymentGateways.Mellat => mellat,
            PaymentGateways.Zarinpal => zarinpal,
            PaymentGateways.Zibal => zibal,
            PaymentGateways.Offline => offline,
            _ => fake
        };
    }
}
