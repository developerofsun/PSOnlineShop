using System.Globalization;
using System.Security.Cryptography;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.AspNetCore.RateLimiting;
using Microsoft.EntityFrameworkCore;
using OnShop.Api.Common;
using OnShop.Api.Contracts;
using OnShop.Api.Services;
using OnShop.Domain;
using OnShop.Infrastructure.Persistence;

namespace OnShop.Api.Controllers;

[ApiController, Route("api")]
public class OrdersController(
    AppDbContext db, PaymentGatewayResolver gateways, IConfiguration config, ILogger<OrdersController> log) : ControllerBase
{
    // ---------- Checkout (logged-in customers only) ----------
    [HttpPost("orders"), Authorize, EnableRateLimiting("orders")]
    public async Task<ActionResult<CheckoutResponse>> Checkout(CheckoutRequest req, CancellationToken ct)
    {
        if (User.Identity?.IsAuthenticated != true || !int.TryParse(User.FindFirst("sub")?.Value, out var customerId))
            return Unauthorized(new { error = "برای ثبت سفارش ابتدا وارد حساب کاربری خود شوید." });
        if (req.Items is null || req.Items.Count == 0) return BadRequest(new { error = "سبد خرید خالی است." });

        if (req.Items.Count > 100 || req.Items.Any(i => i.Quantity is < 1 or > 100))
            return BadRequest(new { error = "تعداد اقلام نامعتبر است." });

        // Payments switched off in Admin → Settings: pause checkout. The storefront hides the cart
        // button, but this is the real guard — the API must refuse even if the page is bypassed.
        var paymentsOn = await db.Settings.Where(s => s.Key == "site.payment_enabled")
            .Select(s => s.Value).FirstOrDefaultAsync(ct);
        if (paymentsOn == "false")
            return StatusCode(503, new { error = "فروش موقتاً متوقف شده است؛ پرداخت آنلاین در دسترس نیست." });

        // The gateway is chosen per request (Admin → Settings → Payments), so a misconfiguration is a
        // runtime condition rather than a startup failure: stop here with a readable message.
        IPaymentGateway gateway;
        PaymentSettings paymentSettings;
        try
        {
            // The customer may have picked a gateway on the checkout page; the resolver validates the pick
            // against the gateways the admin allows and falls back to the configured one.
            (gateway, paymentSettings) = await gateways.ResolveAsync(req.Gateway, ct);
        }
        catch (PaymentConfigurationException ex)
        {
            log.LogError("Payment gateway is misconfigured: {Error}", ex.Message);
            return StatusCode(503, new { error = "درگاه پرداخت پیکربندی نشده است؛ لطفاً با پشتیبانی تماس بگیرید." });
        }

        var c = req.Customer;
        var phone = Text.NormalizePhone(c.Phone);
        var postal = Text.Normalize(c.PostalCode).Trim();
        // One message per field, all at once: the checkout page marks the exact input and never has to
        // guess which one of five problems the single old message meant.
        var errors = new Dictionary<string, string>();
        if (string.IsNullOrWhiteSpace(c.FullName)) errors["fullName"] = "نام و نام خانوادگی را کامل وارد کنید.";
        if (string.IsNullOrWhiteSpace(c.Province)) errors["province"] = "استان را وارد کنید.";
        if (string.IsNullOrWhiteSpace(c.City)) errors["city"] = "شهر را وارد کنید.";
        if (string.IsNullOrWhiteSpace(c.Address)) errors["address"] = "آدرس کامل را وارد کنید.";
        if (!Text.IsMobile(phone)) errors["phone"] = "شماره موبایل باید ۱۱ رقم و با ۰۹ شروع شود.";
        if (!Text.IsPostalCode(postal))
            errors["postalCode"] = postal.Length switch
            {
                0 => "کد پستی را وارد کنید.",
                10 => "کد پستی باید فقط رقم باشد.",
                _ => $"کد پستی باید ۱۰ رقم باشد (الان {postal.Length} رقم وارد شده).",
            };
        if (!Text.IsValidCoordinate(c.Lat, c.Lng))
            errors["location"] = "موقعیت انتخاب‌شده روی نقشه معتبر نیست؛ دوباره انتخاب کنید.";
        if (errors.Count > 0) return BadRequest(new { error = errors.Values.First(), errors });

        // Merge duplicate lines, load products from DB: the client never decides prices.
        var lines = req.Items.GroupBy(i => i.ProductId)
            .ToDictionary(g => g.Key, g => g.Sum(i => i.Quantity));
        var ids = lines.Keys.ToList();
        var products = await db.Products.Include(p => p.Translations)
            .Where(p => ids.Contains(p.Id) && p.IsPublished).ToListAsync(ct);
        if (products.Count != ids.Count) return BadRequest(new { error = "برخی محصولات دیگر موجود نیستند." });

        var order = new Order
        {
            Number = NewNumber(),
            Locale = req.Locale is not null && Languages.Supported.Contains(req.Locale) ? req.Locale : Languages.Default,
            FullName = c.FullName.Trim(), Phone = phone, Province = c.Province.Trim(), City = c.City.Trim(),
            Address = c.Address.Trim(), PostalCode = postal, Note = c.Note, Lat = c.Lat, Lng = c.Lng,
            UserId = customerId
        };

        foreach (var p in products)
        {
            var qty = lines[p.Id];
            if (p.Stock < qty)
                return BadRequest(new { error = $"موجودی «{p.Translations.FirstOrDefault(t => t.Lang == Languages.Default)?.Name}» کافی نیست." });
            order.Items.Add(new OrderItem
            {
                ProductId = p.Id,
                Name = p.Translations.FirstOrDefault(t => t.Lang == Languages.Default)?.Name ?? p.Sku,
                Sku = p.Sku,
                UnitPrice = p.SalePrice ?? p.Price,
                Quantity = qty
            });
        }

        order.Subtotal = order.Items.Sum(i => i.UnitPrice * i.Quantity);
        var shipping = await db.Settings.Where(s => s.Key == "shop.shipping_cost").Select(s => s.Value).FirstOrDefaultAsync(ct);
        order.ShippingCost = long.TryParse(shipping, out var sc) && sc >= 0 ? sc : 0;
        order.Total = order.Subtotal + order.ShippingCost;

        var callback = (config["Api:PublicBaseUrl"] ?? $"{Request.Scheme}://{Request.Host}").TrimEnd('/') + "/api/payments/callback";

        // Cash on delivery: no gateway round-trip. The order stays Pending and the customer goes
        // straight to the order page, where it shows as awaiting payment on delivery.
        if (!gateway.RequiresPayment)
        {
            db.Orders.Add(order);
            await db.SaveChangesAsync(ct);
            var storefront = (config["Storefront:BaseUrl"] ?? "http://localhost:3000").TrimEnd('/');
            return new CheckoutResponse(order.Number, $"{storefront}/{order.Locale}/order/{order.Number}?status=pending");
        }

        PaymentRequestResult pay;
        try
        {
            pay = await gateway.RequestAsync(
                new PaymentRequest(order.Number, order.Total, callback, phone), paymentSettings, ct);
        }
        catch (PaymentConfigurationException ex)
        {
            // Credentials missing in Admin → Settings → Payments (the gateway throws before contacting the bank).
            log.LogError("Payment gateway is not configured: {Error}", ex.Message);
            return StatusCode(503, new { error = "درگاه پرداخت کامل تنظیم نشده است؛ لطفاً با پشتیبانی تماس بگیرید." });
        }
        catch (Exception ex)
        {
            log.LogError(ex, "Payment request threw for {Order}", order.Number);
            return StatusCode(502, new { error = "اتصال به درگاه پرداخت ناموفق بود." });
        }
        if (!pay.Success || pay.RedirectUrl is null)
        {
            log.LogError("Payment request failed for {Order}: {Error}", order.Number, pay.Error);
            return StatusCode(502, new { error = "اتصال به درگاه پرداخت ناموفق بود." });
        }

        order.PaymentAuthority = pay.Authority;
        db.Orders.Add(order);
        await db.SaveChangesAsync(ct);
        return new CheckoutResponse(order.Number, pay.RedirectUrl);
    }

    // ---------- Gateway callback (GET for Zarinpal/Zibal, POSTed form for Mellat) ----------
    [HttpGet("payments/callback"), HttpPost("payments/callback"), AllowAnonymous]
    public async Task<IActionResult> Callback(CancellationToken ct)
    {
        var storefront = (config["Storefront:BaseUrl"] ?? "http://localhost:3000").TrimEnd('/');

        IPaymentGateway gateway;
        PaymentSettings paymentSettings;
        try
        {
            // The callback does not name its gateway: the configured one is tried first, then the other
            // ready gateways, each recognizing only its own parameters.
            (gateway, paymentSettings) = await gateways.ResolveCallbackAsync(Request, ct);
        }
        catch (PaymentConfigurationException ex)
        {
            log.LogError("Payment callback for a misconfigured gateway: {Error}", ex.Message);
            return StatusCode(503, new { error = "درگاه پرداخت پیکربندی نشده است؛ لطفاً با پشتیبانی تماس بگیرید." });
        }

        // Each provider returns its own parameters; the gateway normalizes them.
        var cb = await gateway.ReadCallbackAsync(Request, ct);
        if (cb is null) return BadRequest(new { error = "پاسخ درگاه پرداخت نامعتبر است." });

        // Providers that echo our order number identify the order directly; Zarinpal only returns its
        // authority, so fall back to the authority that checkout stored on the order.
        var o = cb.OrderNumber is not null
            ? await db.Orders.Include(x => x.Items).FirstOrDefaultAsync(x => x.Number == cb.OrderNumber, ct)
            : null;
        o ??= cb.Authority is not null
            ? await db.Orders.Include(x => x.Items).FirstOrDefaultAsync(x => x.PaymentAuthority == cb.Authority, ct)
            : null;
        if (o is null) return NotFound();

        string Back(bool ok) => $"{storefront}/{o.Locale}/order/{o.Number}?status={(ok ? "paid" : "failed")}";

        // A cancelled or declined payment carries no authority (Mellat sends only ResCode), but the order
        // is known, so send the customer back to it instead of to a dead end. Same for a mismatched
        // authority: we know the order, so the order page is the honest answer.
        if (cb.Authority is null) return Redirect(Back(false));

        if (o.Status != OrderStatus.Pending) return Redirect(Back(o.PaidAt != null)); // idempotent
        if (o.PaymentAuthority != cb.Authority) return Redirect(Back(false));

        var verify = await gateway.VerifyAsync(
            new PaymentVerify(o.Number, o.Total, cb.Authority, cb.Status, cb.Reference), paymentSettings, ct);
        if (!verify.Success) return Redirect(Back(false));

        await using var tx = await db.Database.BeginTransactionAsync(ct);
        var shortage = false;
        foreach (var item in o.Items.Where(i => i.ProductId != null))
        {
            var pid = item.ProductId!.Value;
            var qty = item.Quantity;
            var affected = await db.Products.Where(p => p.Id == pid && p.Stock >= qty)
                .ExecuteUpdateAsync(s => s.SetProperty(p => p.Stock, p => p.Stock - qty), ct);
            if (affected == 0) shortage = true;
        }

        o.Status = OrderStatus.Paid;
        o.PaidAt = DateTime.UtcNow;
        o.PaymentRef = verify.RefId;
        if (shortage)
            o.Note = (o.Note is null ? "" : o.Note + "\n") + "⚠ موجودی پس از پرداخت کافی نبود؛ نیاز به بررسی دستی.";
        o.UpdatedAt = DateTime.UtcNow;
        await db.SaveChangesAsync(ct);
        await tx.CommitAsync(ct);
        return Redirect(Back(true));
    }

    // ---------- POST-redirect start page (Mellat posts RefId to the bank) ----------
    [HttpGet("payments/start/{order}"), AllowAnonymous]
    public async Task<IActionResult> Start(string order, CancellationToken ct)
    {
        var o = await db.Orders.AsNoTracking().FirstOrDefaultAsync(x => x.Number == order, ct);
        if (o?.PaymentAuthority is null) return NotFound();

        try
        {
            // The customer may have paid through a gateway other than the configured one (customer choice),
            // so every ready gateway is asked for the page; only Mellat builds one.
            var (configured, paymentSettings) = await gateways.ResolveAsync(ct);
            var candidates = new List<IPaymentGateway> { configured };
            if (paymentSettings.CustomerChoice)
            {
                foreach (var name in PaymentGateways.All)
                {
                    if (name == PaymentGateways.Fake || name == configured.Name) continue;
                    if (PaymentReadiness.Missing(paymentSettings, name) is not null) continue;
                    candidates.Add(gateways.ForName(name));
                }
            }

            foreach (var gateway in candidates)
            {
                if (await gateway.BuildRedirectPageAsync(o.PaymentAuthority, paymentSettings) is { } html)
                    return Content(html, "text/html; charset=utf-8");
            }
            return NotFound();
        }
        catch (PaymentConfigurationException ex)
        {
            log.LogError("Payment start page for a misconfigured gateway: {Error}", ex.Message);
            return StatusCode(503, new { error = "درگاه پرداخت پیکربندی نشده است؛ لطفاً با پشتیبانی تماس بگیرید." });
        }
    }

    // ---------- Gateways the customer may pick on the checkout page ----------
    [HttpGet("payments/gateways"), AllowAnonymous]
    public async Task<ActionResult<IReadOnlyList<PaymentChoice>>> Gateways(CancellationToken ct)
    {
        // Payments switched off in the admin: checkout is paused, so there is nothing to pick.
        var paymentsOn = await db.Settings.Where(s => s.Key == "site.payment_enabled")
            .Select(s => s.Value).FirstOrDefaultAsync(ct);
        if (paymentsOn == "false") return Ok(Array.Empty<PaymentChoice>());

        return Ok(await gateways.SelectableAsync(ct) ?? (IReadOnlyList<PaymentChoice>)Array.Empty<PaymentChoice>());
    }

    // ---------- Guest order lookup (order number + phone) ----------
    [HttpGet("orders/{number}"), AllowAnonymous]
    public async Task<ActionResult<OrderDetailDto>> Lookup(string number, [FromQuery] string? phone)
    {
        var o = await db.Orders.AsNoTracking().Include(x => x.Items).FirstOrDefaultAsync(x => x.Number == number);
        if (o is null) return NotFound();
        // Order numbers are guessable-ish, so require the phone used at checkout.
        if (Text.NormalizePhone(phone) != o.Phone) return NotFound();
        return AdminOrdersController.ToDetail(o);
    }

    private static string NewNumber()
    {
        var rnd = RandomNumberGenerator.GetInt32(0, 1_000_000);
        return "OS" + DateTime.UtcNow.ToString("yyMMdd", CultureInfo.InvariantCulture) + rnd.ToString("D6", CultureInfo.InvariantCulture);
    }
}
