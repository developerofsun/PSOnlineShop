using System.Globalization;
using System.Text.Json;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;
using OnShop.Api.Contracts;
using OnShop.Api.Services;
using OnShop.Domain;
using OnShop.Infrastructure.Persistence;

namespace OnShop.Api.Controllers;

/// <summary>Pages and their blocks, resolved for one language so the storefront can render them directly.</summary>
[ApiController, Route("api/content"), AllowAnonymous]
public class PublicContentController(AppDbContext db, CatalogService catalog) : ControllerBase
{
    [HttpGet("home")]
    public async Task<ActionResult<PublicPage>> Home([FromQuery] string? lang)
    {
        var page = await db.Pages.AsNoTracking().Include(p => p.Translations).Include(p => p.Blocks)
            .FirstOrDefaultAsync(p => p.IsHome && p.IsPublished);
        return page is null ? NotFound() : await Build(page, CatalogService.Lang(lang));
    }

    [HttpGet("pages/{slug}")]
    public async Task<ActionResult<PublicPage>> GetPage(string slug, [FromQuery] string? lang)
    {
        slug = Uri.UnescapeDataString(slug);
        var page = await db.Pages.AsNoTracking().Include(p => p.Translations).Include(p => p.Blocks)
            .FirstOrDefaultAsync(p => p.IsPublished && p.Translations.Any(t => t.Slug == slug));
        return page is null ? NotFound() : await Build(page, CatalogService.Lang(lang));
    }

    /// <summary>Active, non-expired story groups for the circles at the top of the storefront.</summary>
    [HttpGet("stories")]
    public async Task<List<StoryGroupDto>> Stories([FromQuery] string? lang)
    {
        var l = CatalogService.Lang(lang);
        var now = DateTime.UtcNow;
        var rows = await db.Stories.AsNoTracking().Include(s => s.Items)
            .Where(s => s.IsActive && (s.ExpiresAt == null || s.ExpiresAt > now))
            .OrderBy(s => s.SortOrder).ThenByDescending(s => s.Id).ToListAsync();

        return rows.Where(s => s.Items.Count > 0).Select(s => new StoryGroupDto(
            s.Id,
            Localized.Pick(s.TitleJson, l) ?? s.Name,
            s.CoverUrl,
            s.Items.OrderBy(i => i.SortOrder)
                .Select(i => new StoryItemDto(i.ImageUrl, Localized.Pick(i.CaptionJson, l), i.LinkUrl, i.DurationSec)).ToList())).ToList();
    }

    /// <summary>The footer built in the admin's designer, resolved for one language. Null when it has never been saved.</summary>
    [HttpGet("footer")]
    public async Task<ActionResult<PublicFooter>> Footer([FromQuery] string? lang)
    {
        var l = CatalogService.Lang(lang);
        var f = await db.FooterLayouts.AsNoTracking()
            .Include(x => x.Columns).ThenInclude(c => c.Elements)
            .Include(x => x.Socials)
            .OrderBy(x => x.Id).FirstOrDefaultAsync();
        if (f is null || !f.IsActive || f.Columns.Count == 0) return NotFound();

        string? ColorOf(string json) =>
            Localized.Parse(json).TryGetValue(l, out var c) && !string.IsNullOrWhiteSpace(c) ? c : null;
        // Site-relative links stay locale-neutral: the storefront's next-intl Link prefixes the active locale.
        // Prefixing it here as well produced /fa/fa/... addresses.
        string? Href(string? link) => string.IsNullOrWhiteSpace(link) ? null : link.Trim();

        var columns = new List<FooterColumnDto>();
        foreach (var c in f.Columns.OrderBy(c => c.SortOrder))
        {
            var elements = new List<object>();
            foreach (var e in c.Elements.OrderBy(x => x.SortOrder))
            {
                using var doc = JsonDocument.Parse(string.IsNullOrWhiteSpace(e.ConfigJson) ? "{}" : e.ConfigJson);
                var cfg = doc.RootElement;
                switch (e.Type)
                {
                    case FooterElementTypes.Heading:
                    case FooterElementTypes.Text:
                        // heading/text store { "text": {"fa": ".."} } (blocks use "title", hence Title() elsewhere)
                        elements.Add(new { type = e.Type, text = Localized.Pick(cfg.TryGetProperty("text", out var textNode) ? textNode.GetRawText() : null, l), size = Size(cfg), align = Str(cfg, "align") });
                        break;
                    case FooterElementTypes.Links:
                        elements.Add(new
                        {
                            type = e.Type,
                            items = ListOf(cfg, l).Select(i => new { text = i.text, href = Href(i.link) }).ToList(), size = Size(cfg), align = Str(cfg, "align"),
                        });
                        break;
                    case FooterElementTypes.Contact:
                        elements.Add(new
                        {
                            type = e.Type,
                            items = ListOf(cfg, l).Select(i => new { icon = i.icon ?? "phone", text = i.text, href = Href(i.link) }).ToList(), size = Size(cfg), align = Str(cfg, "align"),
                        });
                        break;
                    case FooterElementTypes.Logo:
                        elements.Add(new
                        {
                            type = e.Type,
                            logo = cfg.TryGetProperty("logo", out var lg) && lg.ValueKind == JsonValueKind.True,
                            text = cfg.TryGetProperty("text", out var tx) && tx.ValueKind == JsonValueKind.True, size = Size(cfg), align = Str(cfg, "align"),
                        });
                        break;
                    case FooterElementTypes.Image:
                        elements.Add(new { type = e.Type, imageUrl = Str(cfg, "imageUrl"), size = Size(cfg), align = Str(cfg, "align") });
                        break;
                    case FooterElementTypes.Html:
                        elements.Add(new { type = e.Type, html = Str(cfg, "html"), size = Size(cfg), align = Str(cfg, "align") });
                        break;
                    case FooterElementTypes.Newsletter:
                    case FooterElementTypes.Socials:
                        elements.Add(new { type = e.Type, size = Size(cfg), align = Str(cfg, "align") });
                        break;
                }
            }
            columns.Add(new FooterColumnDto(c.Width, elements));
        }

        return new PublicFooter(
            f.Theme, f.HeadingColor, f.LinkColor,
            ColorOf(f.BackgroundJson), ColorOf(f.TextColorJson), ColorOf(f.MutedColorJson),
            Localized.Pick(f.CopyrightJson, l),
            Href(Localized.Pick(f.PageSlugJson, l) is string slug ? $"/p/{Uri.EscapeDataString(slug)}" : null),
            columns,
            f.Socials.OrderBy(s => s.SortOrder).Select(s => new FooterSocialDto(s.Network, s.Url)).ToList());
    }

    /// <summary>Elements saved before size presets existed have none: md is the original look.</summary>
    private static string Size(JsonElement cfg) => Str(cfg, "size") is { } s && FooterElementTypes.Sizes.Contains(s) ? s : "md";

    private static List<(string? icon, string? text, string? link)> ListOf(JsonElement cfg, string lang)
    {
        var list = new List<(string?, string?, string?)>();
        if (!cfg.TryGetProperty("items", out var arr) || arr.ValueKind != JsonValueKind.Array) return list;
        foreach (var it in arr.EnumerateArray())
            list.Add((Str(it, "icon"), Localized.Pick(it.TryGetProperty("text", out var t) ? t.GetRawText() : null, lang), Str(it, "link")));
        return list;
    }

    [HttpGet("texts/{key}")]
    public async Task<ActionResult<PublicText>> Text(string key, [FromQuery] string? lang)
    {
        var t = await db.ContentTexts.AsNoTracking().FirstOrDefaultAsync(x => x.Key == key && x.IsActive);
        return t is null ? NotFound() : new PublicText(Localized.Pick(t.ContentJson, CatalogService.Lang(lang)));
    }

    // ------------------------------------------------------------------

    private async Task<PublicPage> Build(Page page, string lang)
    {
        var t = page.Translations.FirstOrDefault(x => x.Lang == lang)
                ?? page.Translations.FirstOrDefault(x => x.Lang == Languages.Default)
                ?? page.Translations.First();

        var blocks = new List<BlockDto>();
        foreach (var b in page.Blocks.Where(x => x.IsActive).OrderBy(x => x.SortOrder))
        {
            var data = await Resolve(b, lang);
            if (data is not null)
                blocks.Add(new BlockDto(b.Id, b.Type, DeviceOf(b.ConfigJson), data, BackgroundOf(b.ConfigJson),
                    BackgroundImageOf(b.ConfigJson), ForegroundOf(b.ConfigJson)));
        }

        return new PublicPage(page.Id, t.Title, t.Slug, t.SeoTitle, t.SeoDescription,
            page.Translations.ToDictionary(x => x.Lang, x => x.Slug), blocks);
    }

    /// <summary>The block's background panel: a preset name, or ready CSS for a custom gradient; null when unset.</summary>
    private static string? BackgroundOf(string? configJson)
    {
        try
        {
            using var doc = JsonDocument.Parse(string.IsNullOrWhiteSpace(configJson) ? "{}" : configJson);
            var cfg = doc.RootElement;
            var background = Str(cfg, "background");
            // "image" stays in the background field, so the storefront knows to paint backgroundImage and no panel.
            if (background == BlockBackgrounds.Image) return BlockBackgrounds.Image;
            return BlockBackgrounds.Css(background, Str(cfg, "backgroundFrom"), Str(cfg, "backgroundTo"), Int(cfg, "backgroundAngle"));
        }
        catch (JsonException) { return null; }
    }

    /// <summary>The uploaded picture behind a block, when its background is set to "image"; null otherwise.</summary>
    private static string? BackgroundImageOf(string? configJson)
    {
        try
        {
            using var doc = JsonDocument.Parse(string.IsNullOrWhiteSpace(configJson) ? "{}" : configJson);
            var cfg = doc.RootElement;
            return Str(cfg, "background") == BlockBackgrounds.Image ? Str(cfg, "backgroundImage") : null;
        }
        catch (JsonException) { return null; }
    }

    /// <summary>The text colour of a block picked in the admin ("#rrggbb"); null keeps the theme colours.</summary>
    private static string? ForegroundOf(string? configJson)
    {
        try
        {
            using var doc = JsonDocument.Parse(string.IsNullOrWhiteSpace(configJson) ? "{}" : configJson);
            var color = Str(doc.RootElement, "foreground");
            return BlockBackgrounds.IsColor(color) ? color : null;
        }
        catch (JsonException) { return null; }
    }

    /// <summary>The block's device setting; blocks saved before it existed (or with a bad value) show everywhere.</summary>
    private static string DeviceOf(string? configJson)
    {
        try
        {
            using var doc = JsonDocument.Parse(string.IsNullOrWhiteSpace(configJson) ? "{}" : configJson);
            var value = Str(doc.RootElement, "device");
            return Devices.IsValid(value) ? value! : Devices.All;
        }
        catch (JsonException) { return Devices.All; }
    }

    private static int? Int(JsonElement cfg, string name) =>
        cfg.ValueKind == JsonValueKind.Object && cfg.TryGetProperty(name, out var v)
        && v.ValueKind == JsonValueKind.Number && v.TryGetInt32(out var n) ? n : null;

    /// <summary>The time of day the block's countdown runs to ("23:59"); null means no timer.</summary>
    private static string? DealDailyAt(JsonElement cfg)
    {
        var raw = Str(cfg, "dealDailyAt");
        return TimeOnly.TryParseExact(raw, "HH:mm", CultureInfo.InvariantCulture, DateTimeStyles.None, out _) ? raw : null;
    }

    private static string? Str(JsonElement cfg, string name) =>
        cfg.ValueKind == JsonValueKind.Object && cfg.TryGetProperty(name, out var v) && v.ValueKind == JsonValueKind.String
            ? v.GetString() : null;

    private static string? Title(JsonElement cfg, string lang)
    {
        if (cfg.ValueKind != JsonValueKind.Object || !cfg.TryGetProperty("title", out var t) || t.ValueKind != JsonValueKind.Object)
            return null;
        return Localized.Pick(t.GetRawText(), lang);
    }

    /// <summary>Returns the data for the block, or null when it should not be shown (missing/inactive/empty).</summary>
    private async Task<object?> Resolve(PageBlock b, string lang)
    {
        JsonElement cfg;
        try { using var doc = JsonDocument.Parse(string.IsNullOrWhiteSpace(b.ConfigJson) ? "{}" : b.ConfigJson); cfg = doc.RootElement.Clone(); }
        catch (JsonException) { return null; }

        switch (b.Type)
        {
            case BlockTypes.Slider:
            {
                var id = Int(cfg, "sliderId");
                var slider = await db.Sliders.AsNoTracking().Include(s => s.Slides)
                    .FirstOrDefaultAsync(s => s.Id == id && s.IsActive);
                if (slider is null || slider.Slides.Count == 0) return null;
                return new SliderData(slider.Slides.OrderBy(s => s.SortOrder).Select(s => new SlideDto(
                    s.ImageUrl, s.LinkUrl,
                    Localized.Pick(s.TitleJson, lang), Localized.Pick(s.SubtitleJson, lang), Localized.Pick(s.ButtonTextJson, lang),
                    SlideStyles.Clean(SlideStyles.Parse(s.StyleJson)))).ToList());
            }
            case BlockTypes.Banner:
            {
                var id = Int(cfg, "bannerId");
                var banner = await db.Banners.AsNoTracking().FirstOrDefaultAsync(x => x.Id == id && x.IsActive);
                return banner is null ? null : new BannerData(banner.ImageUrl, banner.LinkUrl, Localized.Pick(banner.TitleJson, lang));
            }
            case BlockTypes.Text:
            {
                var id = Int(cfg, "textId");
                var text = await db.ContentTexts.AsNoTracking().FirstOrDefaultAsync(x => x.Id == id && x.IsActive);
                return text is null ? null : new TextData(Localized.Pick(text.ContentJson, lang));
            }
            case BlockTypes.Categories:
            {
                var items = await catalog.CategoriesAsync(lang, topLevelOnly: true);
                if (items.Count == 0) return null;
                // Square size and spacing chosen in the admin (Pages → categories block); missing = storefront defaults.
                int? In(string name, int min, int max)
                {
                    var n = Int(cfg, name);
                    return n is int v ? Math.Clamp(v, min, max) : null;
                }
                return new CategoriesData(Title(cfg, lang), items,
                    In("tileWidth", 48, 240), In("tileWidthMobile", 48, 200),
                    In("imageSize", 0, 240), In("imageSizeMobile", 0, 200),
                    In("cardPadding", 0, 32), In("gap", 0, 40), In("radius", 0, 64));
            }
            case BlockTypes.Products:
            {
                var limit = Math.Clamp(Int(cfg, "limit") ?? 8, 1, 24);
                var categoryId = Int(cfg, "categoryId");
                var filter = new ProductFilter(null, [], null, null, false, false);
                List<int>? ids = categoryId is int cid ? await catalog.DescendantIdsAsync(cid) : null;

                var query = catalog.Sort(catalog.Apply(catalog.Published(), filter, ids), Str(cfg, "sort"), null).Take(limit);
                var items = await catalog.ToListItems(query, lang).ToListAsync();
                if (items.Count == 0) return null;

                string? slug = null;
                if (categoryId is int c)
                    slug = await db.CategoryTranslations.AsNoTracking()
                        .Where(x => x.CategoryId == c && (x.Lang == lang || x.Lang == Languages.Default))
                        .OrderBy(x => x.Lang == lang ? 0 : 1).Select(x => x.Slug).FirstOrDefaultAsync();
                string? L10n(string name) =>
                    cfg.ValueKind == JsonValueKind.Object && cfg.TryGetProperty(name, out var node)
                        ? Localized.Pick(node.GetRawText(), lang) : null;
                string? Color(string name) => BlockBackgrounds.IsColor(Str(cfg, name)) ? Str(cfg, name) : null;
                return new ProductsData(Title(cfg, lang), slug, items, DealDailyAt(cfg),
                    Color("timerBackground"), Color("timerForeground"), L10n("timerTitle"), L10n("timerSub"));
            }
            default:
                return null;
        }
    }
}
