using System.Net.Http.Headers;
using System.Text.Json;
using Microsoft.EntityFrameworkCore;
using OnShop.Infrastructure.Persistence;
using SixLabors.ImageSharp;
using SixLabors.ImageSharp.Formats.Png;
using SixLabors.ImageSharp.Processing;

namespace OnShop.Api.Services;

/// <summary>
/// Setting keys for the AI image tools. Like payment.* they live in SiteSetting but the generic
/// settings endpoints skip them, because every one of these services needs a secret API key.
/// </summary>
public static class ImageAiKeys
{
    public const string Enabled = "ai.enabled";
    public const string RemoveBgKey = "ai.removebg.key";
    public const string OpenAiKey = "ai.openai.key";
    public const string OpenAiBaseUrl = "ai.openai.base_url";
    public const string OpenAiModel = "ai.openai.model";

    public static bool IsReserved(string? key) =>
        key is not null && key.StartsWith("ai.", StringComparison.OrdinalIgnoreCase);
}

/// <summary>
/// The image-AI configuration in effect for one request: the database wins, configuration is the
/// fallback so a deployment can keep keys in user-secrets / environment variables instead.
/// </summary>
public sealed class ImageAiSettings
{
    public bool Enabled { get; init; } = true;
    public string RemoveBgKey { get; init; } = "";
    public string OpenAiKey { get; init; } = "";
    public string OpenAiBaseUrl { get; init; } = "https://api.openai.com/v1";
    public string OpenAiModel { get; init; } = "gpt-image-1";

    /// <summary>Background cut-out through remove.bg.</summary>
    public bool RemoveBgReady => Enabled && RemoveBgKey.Length > 0;

    /// <summary>Generative editing through an OpenAI-compatible /images/edits endpoint.</summary>
    public bool GenerateReady => Enabled && OpenAiKey.Length > 0;
}

public sealed class ImageAiSettingsStore(AppDbContext db, IConfiguration config)
{
    public async Task<ImageAiSettings> GetAsync(CancellationToken ct)
    {
        var rows = await db.Settings.AsNoTracking()
            .Where(s => s.Key.StartsWith("ai."))
            .ToDictionaryAsync(s => s.Key, s => s.Value, ct);

        string? Stored(string key) =>
            rows.TryGetValue(key, out var v) && !string.IsNullOrWhiteSpace(v) ? v.Trim() : null;

        string Pick(string settingKey, string configKey, string fallback) =>
            Stored(settingKey) ?? (config[configKey] is { Length: > 0 } c ? c.Trim() : fallback);

        var enabled = Stored(ImageAiKeys.Enabled) is not { } flag
            || !flag.Equals("false", StringComparison.OrdinalIgnoreCase);

        return new ImageAiSettings
        {
            Enabled = enabled,
            RemoveBgKey = Pick(ImageAiKeys.RemoveBgKey, "Ai:RemoveBg:ApiKey", ""),
            OpenAiKey = Pick(ImageAiKeys.OpenAiKey, "Ai:OpenAi:ApiKey", ""),
            OpenAiBaseUrl = Pick(ImageAiKeys.OpenAiBaseUrl, "Ai:OpenAi:BaseUrl", "https://api.openai.com/v1")
                .TrimEnd('/'),
            OpenAiModel = Pick(ImageAiKeys.OpenAiModel, "Ai:OpenAi:Model", "gpt-image-1")
        };
    }
}

/// <summary>What the admin panel reports about the AI tools (never the keys themselves).</summary>
public sealed record ImageAiStatus(
    bool Enabled,
    bool RemoveBgReady,
    bool OpenAiReady,
    bool HasRemoveBgKey,
    bool HasOpenAiKey,
    string BaseUrl,
    string Model);

/// <summary>An AI request that failed for a reason worth showing to the admin.</summary>
public sealed class ImageAiException(string message, int statusCode = 400) : Exception(message)
{
    public int StatusCode { get; } = statusCode;
}

/// <summary>
/// Server-side image AI. The browser used to run a large background-removal model locally, which is
/// slow on the first image and cannot retouch; this service calls the configured provider instead.
/// Results are always PNG so transparency survives the trip back to the editor.
/// </summary>
public sealed class ImageAiService(HttpClient http, ImageAiSettingsStore store, ILogger<ImageAiService> log)
{
    private const int MaxInputPixels = 40_000_000;
    private static readonly string[] Sizes = ["auto", "1024x1024", "1024x1536", "1536x1024"];

    public async Task<byte[]> RemoveBackgroundAsync(byte[] input, string? size, CancellationToken ct)
    {
        var settings = await store.GetAsync(ct);
        if (!settings.RemoveBgReady)
            throw new ImageAiException("کلید حذف پس‌زمینه تنظیم نشده است. در تنظیمات → هوش مصنوعی تصویر آن را وارد کنید.");

        var (png, _, _) = await NormalizeAsync(input, 2400, ct);

        using var content = new MultipartFormDataContent();
        content.Add(Bytes(png), "image_file", "image.png");
        content.Add(new StringContent(size == "preview" ? "preview" : "auto"), "size");
        content.Add(new StringContent("png"), "format");

        using var request = new HttpRequestMessage(HttpMethod.Post, "https://api.remove.bg/v1.0/removebg")
        {
            Content = content
        };
        request.Headers.TryAddWithoutValidation("X-Api-Key", settings.RemoveBgKey);

        using var response = await SendAsync(request, ct, "remove.bg");
        if (!response.IsSuccessStatusCode)
            throw await UpstreamErrorAsync(response, "remove.bg", ct);

        var result = await response.Content.ReadAsByteArrayAsync(ct);
        return await ToPngAsync(result, ct);
    }

    public async Task<byte[]> EditAsync(byte[] input, string prompt, string? size, CancellationToken ct)
    {
        var settings = await store.GetAsync(ct);
        if (!settings.GenerateReady)
            throw new ImageAiException("کلید ویرایش با هوش مصنوعی تنظیم نشده است. در تنظیمات → هوش مصنوعی تصویر آن را وارد کنید.");

        prompt = (prompt ?? "").Trim();
        if (prompt.Length is < 3 or > 1000)
            throw new ImageAiException("توضیح ویرایش باید بین ۳ تا ۱۰۰۰ کاراکتر باشد.");

        var (png, _, _) = await NormalizeAsync(input, 1600, ct);
        var chosen = Sizes.Contains(size) ? size! : "auto";

        using var content = new MultipartFormDataContent();
        content.Add(Bytes(png), "image", "image.png");
        content.Add(new StringContent(prompt), "prompt");
        content.Add(new StringContent(settings.OpenAiModel), "model");
        content.Add(new StringContent("1"), "n");
        if (chosen != "auto") content.Add(new StringContent(chosen), "size");
        // gpt-image-1 always answers with base64; the older DALL·E style endpoints need to be asked.
        if (!settings.OpenAiModel.StartsWith("gpt-image", StringComparison.OrdinalIgnoreCase))
            content.Add(new StringContent("b64_json"), "response_format");

        using var request = new HttpRequestMessage(HttpMethod.Post, $"{settings.OpenAiBaseUrl}/images/edits")
        {
            Content = content
        };
        request.Headers.Authorization = new AuthenticationHeaderValue("Bearer", settings.OpenAiKey);

        using var response = await SendAsync(request, ct, "ویرایش تصویر");
        if (!response.IsSuccessStatusCode)
            throw await UpstreamErrorAsync(response, "ویرایش تصویر", ct);

        var body = await response.Content.ReadAsStringAsync(ct);
        var bytes = await ReadImagePayloadAsync(body, settings, ct);
        return await ToPngAsync(bytes, ct);
    }

    // ---------- helpers ----------

    private static ByteArrayContent Bytes(byte[] data)
    {
        var content = new ByteArrayContent(data);
        content.Headers.ContentType = new MediaTypeHeaderValue("image/png");
        return content;
    }

    private static async Task<HttpResponseMessage> SendAsync(
        HttpClient http, HttpRequestMessage request, CancellationToken ct, string provider)
    {
        try
        {
            return await http.SendAsync(request, HttpCompletionOption.ResponseHeadersRead, ct);
        }
        catch (TaskCanceledException) when (!ct.IsCancellationRequested)
        {
            throw new ImageAiException($"سرویس {provider} در زمان مجاز پاسخ نداد؛ دوباره تلاش کنید.", 504);
        }
        catch (HttpRequestException e)
        {
            throw new ImageAiException($"ارتباط با سرویس {provider} برقرار نشد: {e.Message}", 502);
        }
    }

    private async Task<HttpResponseMessage> SendAsync(HttpRequestMessage request, CancellationToken ct, string provider)
        => await SendAsync(http, request, ct, provider);

    private async Task<byte[]> ReadImagePayloadAsync(string body, ImageAiSettings settings, CancellationToken ct)
    {
        try
        {
            using var doc = JsonDocument.Parse(body);
            if (doc.RootElement.TryGetProperty("data", out var data)
                && data.ValueKind == JsonValueKind.Array && data.GetArrayLength() > 0)
            {
                var first = data[0];
                if (first.TryGetProperty("b64_json", out var b64) && b64.GetString() is { Length: > 0 } encoded)
                    return Convert.FromBase64String(encoded);

                if (first.TryGetProperty("url", out var urlElement)
                    && urlElement.GetString() is { Length: > 0 } url)
                    return await DownloadAsync(url, settings.OpenAiBaseUrl, ct);
            }
        }
        catch (JsonException)
        {
            // fall through to the friendly error
        }

        throw new ImageAiException("پاسخ سرویس هوش مصنوعی تصویری نداشت. مدل تنظیم‌شده ممکن است از ویرایش تصویر پشتیبانی نکند.");
    }

    /// <summary>
    /// Some compatible servers answer with a link instead of base64. Only the configured provider's own
    /// host is fetched, so a crafted response cannot make the API request an internal address.
    /// </summary>
    private async Task<byte[]> DownloadAsync(string url, string baseUrl, CancellationToken ct)
    {
        if (!Uri.TryCreate(url, UriKind.Absolute, out var target) || target.Scheme != Uri.UriSchemeHttps)
            throw new ImageAiException("آدرس تصویر بازگشتی از سرویس هوش مصنوعی معتبر نیست.");
        if (!Uri.TryCreate(baseUrl, UriKind.Absolute, out var baseUri)
            || !string.Equals(target.Host, baseUri.Host, StringComparison.OrdinalIgnoreCase))
            throw new ImageAiException(
                "سرویس هوش مصنوعی تصویر را با لینک خارجی برگرداند. مدل یا سرور سازگار باید خروجی base64 بدهد.");

        using var response = await SendAsync(new HttpRequestMessage(HttpMethod.Get, target), ct, "ویرایش تصویر");
        if (!response.IsSuccessStatusCode)
            throw await UpstreamErrorAsync(response, "ویرایش تصویر", ct);
        return await response.Content.ReadAsByteArrayAsync(ct);
    }

    private static async Task<ImageAiException> UpstreamErrorAsync(
        HttpResponseMessage response, string provider, CancellationToken ct)
    {
        var status = (int)response.StatusCode;
        string? detail = null;
        try
        {
            var text = await response.Content.ReadAsStringAsync(ct);
            using var doc = JsonDocument.Parse(text);
            var root = doc.RootElement;
            if (root.TryGetProperty("error", out var error))
            {
                if (error.ValueKind == JsonValueKind.String) detail = error.GetString();
                else if (error.TryGetProperty("message", out var message)) detail = message.GetString();
            }
            else if (root.TryGetProperty("errors", out var errors)
                     && errors.ValueKind == JsonValueKind.Array && errors.GetArrayLength() > 0
                     && errors[0].TryGetProperty("title", out var title))
            {
                detail = title.GetString();
            }
        }
        catch (JsonException)
        {
            // The body was not JSON (HTML error page from a proxy, for example).
        }

        var friendly = status switch
        {
            401 or 403 => "کلید API پذیرفته نشد؛ آن را در تنظیمات → هوش مصنوعی تصویر بررسی کنید.",
            402 => "اعتبار سرویس هوش مصنوعی تمام شده است.",
            429 => "سهمیه یا محدودیت تعداد درخواست سرویس هوش مصنوعی پر شده است؛ کمی بعد دوباره تلاش کنید.",
            _ when detail is { Length: > 0 } => $"سرویس {provider}: {detail}",
            _ => $"سرویس {provider} خطا داد ({status})."
        };
        return new ImageAiException(friendly, 502);
    }

    /// <summary>Loads any accepted image, applies EXIF orientation, caps its size and returns PNG.</summary>
    private static async Task<(byte[] Png, int Width, int Height)> NormalizeAsync(
        byte[] input, int maxSide, CancellationToken ct)
    {
        Image image;
        try
        {
            await using var source = new MemoryStream(input);
            image = await Image.LoadAsync(source, ct);
        }
        catch (Exception e) when (e is UnknownImageFormatException or InvalidImageContentException)
        {
            throw new ImageAiException("فایل ارسالی یک تصویر معتبر نیست.");
        }

        using (image)
        {
            if ((long)image.Width * image.Height > MaxInputPixels)
                throw new ImageAiException("ابعاد تصویر بیش از حد بزرگ است.");

            image.Mutate(x => x.AutoOrient());
            if (Math.Max(image.Width, image.Height) > maxSide)
                image.Mutate(x => x.Resize(new ResizeOptions
                {
                    Size = new Size(maxSide, maxSide),
                    Mode = ResizeMode.Max
                }));

            await using var stream = new MemoryStream();
            await image.SaveAsPngAsync(stream, new PngEncoder(), ct);
            return (stream.ToArray(), image.Width, image.Height);
        }
    }

    /// <summary>Validates the provider's bytes really are an image and re-encodes them as PNG.</summary>
    private async Task<byte[]> ToPngAsync(byte[] data, CancellationToken ct)
    {
        try
        {
            await using var source = new MemoryStream(data);
            using var image = await Image.LoadAsync(source, ct);
            if ((long)image.Width * image.Height > MaxInputPixels)
                throw new ImageAiException("تصویر بازگشتی از سرویس هوش مصنوعی بیش از حد بزرگ است.");
            await using var stream = new MemoryStream();
            await image.SaveAsPngAsync(stream, new PngEncoder(), ct);
            return stream.ToArray();
        }
        catch (Exception e) when (e is UnknownImageFormatException or InvalidImageContentException)
        {
            log.LogWarning(e, "AI image provider returned bytes that are not an image");
            throw new ImageAiException("سرویس هوش مصنوعی پاسخ معتبری برنگرداند.", 502);
        }
    }
}
