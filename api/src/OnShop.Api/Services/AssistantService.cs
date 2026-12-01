using Microsoft.EntityFrameworkCore;
using OnShop.Api.Contracts;
using OnShop.Domain;
using OnShop.Infrastructure.Persistence;

namespace OnShop.Api.Services;

public record AssistantLink(string Label, string Url);
public record AssistantReply(string Reply, List<ProductListItem> Products, List<AssistantLink> Links, List<string>? Suggestions = null);

/// <summary>
/// The shop assistant. This is a local, rule-based helper (keyword intents + the catalog search), not a language
/// model. To use a real model later, implement <see cref="IAssistantBrain"/> (for example against a local Ollama)
/// and register it instead of <see cref="RuleBasedAssistant"/>.
/// </summary>
public interface IAssistantBrain
{
    Task<AssistantReply> AskAsync(string message, string lang, int? userId, IReadOnlyCollection<int> cart);
}

public class RuleBasedAssistant(AppDbContext db, CatalogService catalog, RecommendationService recs) : IAssistantBrain
{
    private static readonly HashSet<string> Stop = new()
    {
        // Persian filler words (ZWNJ is normalized to a space, so "می‌خوام" becomes "می" + "خوام")
        "می", "خوام", "میخوام", "میخواهم", "خواهم", "دارید", "دارین", "دارم", "لطفا", "یک", "یه", "برای", "من", "را", "رو",
        "هست", "آیا", "چه", "کجا", "پیدا", "کن", "کنید", "نشان", "بده", "بدید", "میشه", "می‌شه", "شه", "و", "با", "از", "به",
        // English
        "i", "want", "a", "an", "the", "please", "need", "looking", "for", "show", "me", "do", "you", "have", "find", "any",
        "some", "is", "there", "can", "get", "buy", "of", "to",
        // words of "where is X?" questions
        "کجاست", "کجا", "قفسه", "فروشگاه", "میتونم", "میتوانم", "کنم", "where", "locate", "aisle", "store", "shop", "in", "my", "on"
    };

    /// <summary>Words that only carry the "is it in stock?" question, never the product name.</summary>
    private static readonly HashSet<string> StockWords = new()
    {
        "موجود", "موجودی", "موجوده", "هست", "است", "stock", "available", "availability", "in"
    };

    private static readonly Dictionary<string, (string Fa, string En)> Status = new()
    {
        ["Pending"] = ("در انتظار پرداخت", "awaiting payment"),
        ["Paid"] = ("پرداخت‌شده", "paid"),
        ["Processing"] = ("در حال آماده‌سازی", "being prepared"),
        ["Shipped"] = ("ارسال شده", "shipped"),
        ["Delivered"] = ("تحویل داده شده", "delivered"),
        ["Cancelled"] = ("لغو شده", "cancelled"),
        ["Refunded"] = ("مسترد شده", "refunded"),
    };

    public async Task<AssistantReply> AskAsync(string message, string langRaw, int? userId, IReadOnlyCollection<int> cart)
    {
        var lang = CatalogService.Lang(langRaw);
        var fa = lang == "fa";
        string T(string f, string e) => fa ? f : e;
        // Follow-up questions offered under the answer, in the customer's language.
        List<string> S(params (string Fa, string En)[] items) => items.Select(x => fa ? x.Fa : x.En).ToList();

        var text = Normalizer.ForSearch(message);
        var tokens = text.Split(' ', StringSplitOptions.RemoveEmptyEntries).ToHashSet();
        // Short Latin words must match whole words ("hi" must not match "this"); longer words may match inside.
        bool Has(params string[] words) => words.Any(w => w.Length <= 3 ? tokens.Contains(w) : text.Contains(w));

        // ---- greeting
        if (Has("سلام", "درود", "hi", "hello", "hey") && tokens.Count <= 3)
            return new(T("سلام! 👋 خوش آمدید. من دستیار فروشگاه هستم و همین حالا کنار شمایم: محصول پیدا می‌کنم، از روی خریدهای قبلی‌تان پیشنهاد می‌دهم، تخفیف‌ها را نشان می‌دهم و سفارش‌تان را پیگیری می‌کنم. چه چیزی لازم دارید؟",
                         "Hello! 👋 Welcome. I'm right here: I can find products, suggest things from your past orders, show the current deals and track your order. What do you need?"),
                [], [],
                S(("تخفیف‌های امروز", "Today's deals"), ("پیشنهاد برای من", "Suggest for me"), ("وضعیت سفارش من", "My order status")));

        // ---- order status
        if (Has("سفارش", "پیگیری", "order", "track", "tracking"))
        {
            if (userId is null)
                return new(T("برای پیگیری سفارش ابتدا وارد حساب کاربری شوید؛ پس از ورود، آخرین وضعیت سفارش را همین‌جا می‌گویم.", "Please sign in to track your order; after signing in I can tell you its latest status right here."),
                    [], [new(T("ورود / ثبت‌نام", "Sign in / Register"), "/account/login")],
                    S(("تخفیف‌ها", "Deals"), ("پیشنهاد برای من", "Suggest for me")));

            var o = await db.Orders.AsNoTracking().Where(x => x.UserId == userId).OrderByDescending(x => x.Id).FirstOrDefaultAsync();
            if (o is null)
                return new(T("هنوز سفارشی ثبت نکرده‌اید. هر وقت سفارش دادید، وضعیتش را از همین‌جا پیگیری کنید.", "You have not placed any orders yet. Once you do, you can track them right here."),
                    [], [new(T("مشاهده محصولات", "Browse products"), "/products")],
                    S(("پیشنهاد برای من", "Suggest for me"), ("تخفیف‌های امروز", "Today's deals")));

            var st = Status.TryGetValue(o.Status.ToString(), out var s) ? (fa ? s.Fa : s.En) : o.Status.ToString();
            return new(T($"آخرین سفارش شما ({o.Number}) {st} است. اگر بخواهید، سفارش‌های قبلی را هم نشان می‌دهم.",
                         $"Your latest order ({o.Number}) is {st}. I can show your earlier orders too."),
                [], [new(T("همه سفارش‌های من", "All my orders"), "/account")],
                S(("همه سفارش‌های من", "All my orders"), ("هزینه ارسال", "Delivery cost")));
        }

        // ---- "where is X?": find the product and offer to guide the customer to its shelf in the 3D store
        if (Has("کجاست", "کجا", "قفسه", "where", "locate", "aisle"))
        {
            var what = tokens.Where(x => !Stop.Contains(x)).ToList();
            if (what.Count == 0)
                return new(T("دنبال چه محصولی هستید؟ مثلاً بنویسید «شیر کجاست؟»", "Which product are you looking for? For example: \"where is milk?\""),
                    [], [], S(("تخفیف‌های امروز", "Today's deals"), ("هزینه ارسال", "Delivery cost")));

            var found = await catalog.SearchAsync(new ProductQuery(lang, null, string.Join(' ', what), null, null, null, true, false, 1, 3));
            if (found.Items.Count == 0)
                return new(T("چنین محصولی پیدا نکردم. نام دیگری را امتحان کنید یا بگویید دنبال چه چیزی هستید تا نزدیک‌ترین‌ها را نشان دهم.", "I could not find that product. Try another name, or tell me what you need and I'll show the closest matches."),
                    [], [], S(("پیشنهاد برای من", "Suggest for me"), ("تخفیف‌های امروز", "Today's deals")));

            // The 3D store is optional (admin setting); without it we can only show the product.
            var flag = await db.Settings.Where(x => x.Key == "site.shop3d_enabled").Select(x => x.Value).FirstOrDefaultAsync();
            var links = flag == "false"
                ? new List<AssistantLink>()
                : found.Items.Select(p => new AssistantLink(
                    T($"راهنمایی تا «{p.Name}» در فروشگاه سه‌بعدی", $"Guide me to \"{p.Name}\" in the 3D store"),
                    $"/shop3d?find={p.Id}")).ToList();
            return new(T("پیدا شد! می‌توانم شما را در فروشگاه سه‌بعدی تا قفسه‌اش راهنمایی کنم:", "Found it! I can guide you to its shelf in the 3D store:"),
                found.Items.ToList(), links,
                S(("تخفیف‌های امروز", "Today's deals"), ("پیشنهاد برای من", "Suggest for me")));
        }

        // ---- "is it in stock?"
        if (Has("موجود", "موجودی", "موجوده", "stock", "available", "availability"))
        {
            var what = tokens.Where(x => !Stop.Contains(x) && !StockWords.Contains(x)).ToList();
            if (what.Count == 0)
                return new(T("موجودی چه محصولی را چک کنم؟ نامش را بنویسید، مثلاً «موجودی شیر».",
                             "Which product's stock should I check? Type its name, for example \"is milk in stock?\""),
                    [], [], S(("تخفیف‌های امروز", "Today's deals"), ("پیشنهاد برای من", "Suggest for me")));

            var found = await catalog.SearchAsync(new ProductQuery(lang, null, string.Join(' ', what), null, null, null, true, false, 1, 4));
            return found.Items.Count == 0
                ? new(T("این محصول را موجود ندارم. اگر بخواهید، نزدیک‌ترین جایگزین‌ها را پیدا می‌کنم.",
                        "That product is not in stock. I can look for the closest alternatives if you like."),
                    [], [], S(("پیشنهاد برای من", "Suggest for me"), ("تخفیف‌های امروز", "Today's deals")))
                : new(T("بله، این‌ها موجودند و همین حالا قابل سفارش هستند:", "Yes, these are in stock right now:"),
                    found.Items.ToList(), [],
                    S(("تخفیف‌های امروز", "Today's deals"), ("هزینه ارسال", "Delivery cost")));
        }

        // ---- suggestions (uses purchase history, cart and favorites)
        if (Has("پیشنهاد", "توصیه", "suggest", "recommend", "recommendation") || text.Contains("چی بخرم"))
        {
            var sections = await recs.BuildAsync(userId, cart, lang, 6);
            var pick = sections.FirstOrDefault(x => x.Key is "buyAgain" or "forYou") ?? sections.FirstOrDefault();
            if (pick is null)
                return new(T("فعلاً پیشنهادی ندارم.", "I have no suggestions yet."), [], [new(T("مشاهده محصولات", "Browse products"), "/products")],
                    S(("تخفیف‌های امروز", "Today's deals"), ("هزینه ارسال", "Delivery cost")));
            var reply = pick.Key switch
            {
                "buyAgain" => T("بر اساس خریدهای قبلی شما، شاید دوباره به این‌ها نیاز داشته باشید:", "Based on what you bought before, you may need these again:"),
                "forYou" => T("بر اساس خریدهای شما و سبد فعلی، این‌ها را پیشنهاد می‌کنم:", "Based on your purchases and current cart, I suggest:"),
                _ => T("این‌ها پرفروش‌ترین‌های فروشگاه هستند:", "These are our best sellers:")
            };
            return new(reply, pick.Items, [],
                S(("تخفیف‌های امروز", "Today's deals"), ("هزینه ارسال", "Delivery cost"), ("وضعیت سفارش من", "My order status")));
        }

        // ---- deals
        if (Has("تخفیف", "حراج", "ارزان", "شگفت", "deal", "deals", "offer", "offers", "sale", "discount", "cheap"))
        {
            var r = await catalog.SearchAsync(new ProductQuery(lang, null, null, "discount", null, null, true, true, 1, 6));
            return r.Items.Count == 0
                ? new(T("در حال حاضر کالای تخفیف‌داری نداریم؛ به‌محض اضافه شدن، همین‌جا نشان می‌دهم.", "There are no discounted items right now; I'll show them here as soon as there are."),
                    [], [], S(("پیشنهاد برای من", "Suggest for me"), ("هزینه ارسال", "Delivery cost")))
                : new(T($"این {r.Items.Count} کالا الان تخفیف دارند (بیشترین تخفیف اول):", $"These {r.Items.Count} items are on sale right now (biggest discount first):"),
                    r.Items.ToList(), [new(T("همه تخفیف‌ها", "All offers"), "/products?onSale=true")],
                    S(("پیشنهاد برای من", "Suggest for me"), ("هزینه ارسال", "Delivery cost")));
        }

        // ---- cart and checkout
        if (Has("سبد", "cart", "basket", "checkout", "پرداخت نهایی"))
        {
            var lines = cart.Count;
            return lines == 0
                ? new(T("سبد خرید شما خالی است. بگویید چه می‌خواهید تا پیدا کنم و همان‌جا به سبد اضافه کنید.",
                        "Your cart is empty. Tell me what you need and I'll find it so you can add it right here."),
                    [], [new(T("مشاهده محصولات", "Browse products"), "/products")],
                    S(("تخفیف‌های امروز", "Today's deals"), ("پیشنهاد برای من", "Suggest for me")))
                : new(T($"{lines} قلم در سبد شماست. با دکمهٔ «ادامه و پرداخت» سفارش را کامل کنید؛ اگر بخواهید، پیشنهاد مکمل هم می‌دهم.",
                        $"You have {lines} item(s) in your cart. Finish with \"Continue to checkout\"; I can also suggest extras."),
                    [], [new(T("مشاهده سبد", "Open my cart"), "/cart")],
                    S(("پیشنهاد برای من", "Suggest for me"), ("هزینه ارسال", "Delivery cost")));
        }

        // ---- delivery / payment / support
        if (Has("ارسال", "تحویل", "پیک", "delivery", "shipping", "ship"))
        {
            var cost = await db.Settings.Where(x => x.Key == "shop.shipping_cost").Select(x => x.Value).FirstOrDefaultAsync();
            var free = long.TryParse(cost, out var c) && c == 0;
            return new(free
                ? T("ارسال سفارش‌ها رایگان است. آدرس تحویل را می‌توانید روی نقشه مشخص کنید تا پیک سریع‌تر شما را پیدا کند.",
                    "Delivery is free. You can pin your delivery point on the map so the courier finds you faster.")
                : T($"هزینه ارسال {c:N0} تومان است. آدرس تحویل را می‌توانید روی نقشه مشخص کنید.",
                    $"Delivery costs {c:N0} Toman. You can pin your delivery point on the map."),
                [], [],
                S(("وضعیت سفارش من", "My order status"), ("روش پرداخت", "How do I pay?")));
        }
        if (Has("پرداخت", "payment", "pay", "card"))
            return new(T("پرداخت به‌صورت آنلاین از طریق درگاه امن انجام می‌شود و پس از پرداخت موفق، سفارش شما ثبت می‌شود.",
                         "Payment is online through a secure gateway; your order is confirmed after a successful payment."),
                [], [], S(("هزینه ارسال", "Delivery cost"), ("وضعیت سفارش من", "My order status")));
        if (Has("پشتیبانی", "تماس", "support", "contact", "phone"))
        {
            var t = await db.ContentTexts.AsNoTracking().Where(x => x.Key == "footer" && x.IsActive).FirstOrDefaultAsync();
            var info = t is null ? null : Localized.Pick(t.ContentJson, lang);
            return new(info ?? T("برای پشتیبانی با ما تماس بگیرید.", "Please contact our support team."), [], [],
                S(("وضعیت سفارش من", "My order status"), ("هزینه ارسال", "Delivery cost")));
        }

        // ---- default: product search
        var terms = tokens.Where(x => !Stop.Contains(x)).ToList();
        if (terms.Count > 0)
        {
            var found = await catalog.SearchAsync(new ProductQuery(lang, null, string.Join(' ', terms), null, null, null, false, false, 1, 6));
            if (found.Items.Count > 0)
                return new(found.Fuzzy
                        ? T($"دقیقاً «{string.Join(' ', terms)}» را پیدا نکردم؛ نزدیک‌ترین‌ها این‌ها هستند:", $"I did not find an exact match for \"{string.Join(' ', terms)}\"; here are the closest items:")
                        : T($"این‌ها را برای «{string.Join(' ', terms)}» پیدا کردم:", $"Here is what I found for \"{string.Join(' ', terms)}\":"),
                    found.Items.ToList(),
                    [new(T("نمایش همه نتایج", "See all results"), $"/products?q={Uri.EscapeDataString(string.Join(' ', terms))}")],
                    S(("تخفیف‌های امروز", "Today's deals"), ("پیشنهاد برای من", "Suggest for me"), ("هزینه ارسال", "Delivery cost")));
        }

        return new(T("متوجه نشدم. می‌توانید نام محصول را بنویسید (مثلاً «شیر» یا «سیب»)، یا بپرسید: تخفیف‌ها، پیشنهاد برای من، وضعیت سفارش، هزینه ارسال.",
                     "I did not understand. Type a product name (for example \"milk\" or \"apple\"), or ask about deals, suggestions for me, order status or delivery."),
            [], [new(T("مشاهده محصولات", "Browse products"), "/products")],
            S(("تخفیف‌های امروز", "Today's deals"), ("وضعیت سفارش من", "My order status")));
    }
}
