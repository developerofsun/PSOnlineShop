using System.Text;
using System.Text.Json.Serialization;
using System.Threading.RateLimiting;
using Microsoft.AspNetCore.Authentication;
using Microsoft.AspNetCore.Diagnostics;
using Microsoft.AspNetCore.HttpOverrides;
using Microsoft.AspNetCore.RateLimiting;
using Microsoft.AspNetCore.Authentication.JwtBearer;
using OnShop.Domain;
using Microsoft.Extensions.FileProviders;
using Microsoft.IdentityModel.Tokens;
using OnShop.Api.Controllers;
using OnShop.Api.Services;
using OnShop.Api.Services.ProductSync;
using OnShop.Infrastructure;
using OnShop.Infrastructure.Persistence;

var builder = WebApplication.CreateBuilder(args);
var config = builder.Configuration;

// ---------- Services ----------
builder.Services.AddInfrastructure(config);

builder.Services.Configure<JwtOptions>(config.GetSection("Jwt"));
var jwt = config.GetSection("Jwt").Get<JwtOptions>() ?? new JwtOptions();
if (jwt.Key.Length < 32)
    throw new InvalidOperationException("Jwt:Key must be at least 32 characters. Set it via user-secrets or the Jwt__Key environment variable.");
builder.Services.AddScoped<TokenService>();

builder.Services
    .AddAuthentication(JwtBearerDefaults.AuthenticationScheme)
    .AddJwtBearer(o =>
    {
        o.MapInboundClaims = false; // keep "sub", "role", "name" as issued
        o.TokenValidationParameters = new TokenValidationParameters
        {
            ValidateIssuer = true, ValidIssuer = jwt.Issuer,
            ValidateAudience = true, ValidAudience = jwt.Audience,
            ValidateLifetime = true,
            ValidateIssuerSigningKey = true,
            IssuerSigningKey = new SymmetricSecurityKey(Encoding.UTF8.GetBytes(jwt.Key)),
            NameClaimType = "name",
            RoleClaimType = "role",
            ClockSkew = TimeSpan.FromMinutes(1)
        };
    });
builder.Services.AddMemoryCache();
builder.Services.AddScoped<PermissionService>();
builder.Services.AddScoped<IClaimsTransformation, PermissionClaimsTransformation>();
// SMS (Asanak) settings live in the admin panel (Admin → Settings → SMS); appsettings is only the fallback.
builder.Services.AddScoped<SmsSettingsStore>();
builder.Services.AddHttpClient<ISmsSender, AsanakSmsSender>(c => c.Timeout = TimeSpan.FromSeconds(20));
builder.Services.AddScoped<OtpService>();
// Mail (phase 1: SMTP send with a database queue). Settings live in Admin → Settings → Mail; appsettings is the fallback.
builder.Services.AddScoped<MailSettingsStore>();
builder.Services.AddScoped<IMailSender, SmtpMailSender>();
builder.Services.AddScoped<MailQueueService>();
builder.Services.AddHostedService<MailQueueBackgroundService>();
builder.Services.AddScoped<CatalogService>();
builder.Services.AddScoped<RecommendationService>();
builder.Services.AddScoped<IAssistantBrain, RuleBasedAssistant>(); // swap for a local-LLM implementation later

// Product sync from the accounting system (Kyan), on a schedule and on demand from the admin panel.
builder.Services.AddHttpClient<KyanClient>(c => c.Timeout = TimeSpan.FromMinutes(2));
builder.Services.AddScoped<ProductSyncService>();

// Image AI for the admin media editor (remove.bg cut-out + an OpenAI-compatible image edit model).
// Keys live in the database (Admin → Settings → Image AI), configuration is the fallback.
builder.Services.AddScoped<ImageAiSettingsStore>();
builder.Services.AddHttpClient<ImageAiService>(c => c.Timeout = TimeSpan.FromMinutes(3));
builder.Services.AddSingleton<ProductSyncRunner>();
builder.Services.AddHostedService<ProductSyncBackgroundService>();

// One policy per permission: [Authorize(Policy = Permissions.ProductsManage)].
// Permission claims are added per request by PermissionClaimsTransformation.
builder.Services.AddAuthorization(o =>
{
    foreach (var key in Permissions.Keys)
        o.AddPolicy(key, p => p.RequireClaim(Permissions.ClaimType, key));

    o.AddPolicy(MediaPolicy.Name, p => p.RequireAssertion(ctx =>
        MediaPolicy.AnyOf.Any(k => ctx.User.HasClaim(Permissions.ClaimType, k))));

    // The image AI status is readable by whoever edits media, and by whoever manages the site settings
    // (that is where its keys live). Writing the keys still needs Permissions.SettingsManage.
    o.AddPolicy(ImageAiPolicy.Name, p => p.RequireAssertion(ctx =>
        MediaPolicy.AnyOf.Append(Permissions.SettingsManage)
            .Any(k => ctx.User.HasClaim(Permissions.ClaimType, k))));
});

// Payment gateways. All of them are registered; the active one is chosen per request by
// PaymentGatewayResolver from Admin → Settings → Payments (database), falling back to Payment:Gateway
// in configuration. That is what lets an admin switch provider without restarting the API.
// Supported: BehpardakhtMellat (aliases Mellat / Behpardakht), Zarinpal, Zibal, Offline, Fake.
builder.Services.AddHttpClient<MellatPaymentGateway>(c => c.Timeout = TimeSpan.FromSeconds(30));
builder.Services.AddHttpClient<ZarinpalPaymentGateway>(c => c.Timeout = TimeSpan.FromSeconds(30));
builder.Services.AddHttpClient<ZibalPaymentGateway>(c => c.Timeout = TimeSpan.FromSeconds(30));
builder.Services.AddSingleton<OfflinePaymentGateway>();
builder.Services.AddSingleton<FakePaymentGateway>();
builder.Services.AddScoped<PaymentSettingsStore>();
builder.Services.AddScoped<PaymentGatewayResolver>();

// The configuration value is only the initial fallback, but an unknown name there is still a mistake
// worth failing fast on. Missing credentials are reported when a payment is attempted, because they
// may live in the database instead.
var configuredGateway = PaymentGateways.Canonical(config["Payment:Gateway"] ?? PaymentGateways.Fake)
    ?? throw new InvalidOperationException(
        $"Unknown payment gateway '{config["Payment:Gateway"]}'. Use Zarinpal, Zibal, BehpardakhtMellat, Offline or Fake.");
if (configuredGateway == PaymentGateways.Fake && builder.Environment.IsProduction())
    throw new InvalidOperationException("The Fake payment gateway must not be used in Production. Set Payment:Gateway.");

// Uploaded files live on local disk.
var uploadsPath = config["Storage:UploadsPath"] ?? "uploads";
if (!Path.IsPathRooted(uploadsPath)) uploadsPath = Path.Combine(builder.Environment.ContentRootPath, uploadsPath);
Directory.CreateDirectory(uploadsPath);
builder.Services.AddSingleton(new UploadsOptions(uploadsPath));

builder.Services.AddCors(o => o.AddDefaultPolicy(p => p
    .WithOrigins(config.GetSection("Cors:Origins").Get<string[]>() ?? [])
    .AllowAnyHeader().AllowAnyMethod()));

// Real client IP through the storefront proxy: the rate limiter partitions by IP, and without this
// every request would look like it came from the proxy's own address.
builder.Services.Configure<ForwardedHeadersOptions>(o =>
{
    o.ForwardedHeaders = ForwardedHeaders.XForwardedFor | ForwardedHeaders.XForwardedProto;
    o.KnownNetworks.Clear();
    o.KnownProxies.Clear();
});

// Anti-spam: every form endpoint has a fixed-window limit per IP, plus a general cap on /api.
builder.Services.AddRateLimiter(o =>
{
    o.RejectionStatusCode = StatusCodes.Status429TooManyRequests;
    o.OnRejected = async (ctx, ct) =>
    {
        ctx.HttpContext.Response.ContentType = "application/json; charset=utf-8";
        await ctx.HttpContext.Response.WriteAsJsonAsync(new
        {
            error = "درخواست‌ها زیاد است. لطفاً کمی بعد دوباره تلاش کنید."
        }, ct);
    };

    static string Ip(HttpContext ctx) => ctx.Connection.RemoteIpAddress?.ToString() ?? "unknown";
    static RateLimitPartition<string> Fixed(string name, HttpContext ctx, int permit, TimeSpan window) =>
        RateLimitPartition.GetFixedWindowLimiter($"{name}:{Ip(ctx)}", _ => new FixedWindowRateLimiterOptions
        {
            PermitLimit = permit,
            Window = window,
            QueueLimit = 0,
            AutoReplenishment = true,
        });

    o.GlobalLimiter = PartitionedRateLimiter.Create<HttpContext, string>(ctx =>
        ctx.Request.Path.StartsWithSegments("/api")
            ? Fixed("api", ctx, 300, TimeSpan.FromMinutes(1))
            : RateLimitPartition.GetNoLimiter("none"));

    o.AddPolicy("otp-request", ctx => Fixed("otp-request", ctx, 5, TimeSpan.FromMinutes(10)));
    o.AddPolicy("otp-verify", ctx => Fixed("otp-verify", ctx, 15, TimeSpan.FromMinutes(5)));
    o.AddPolicy("login", ctx => Fixed("login", ctx, 15, TimeSpan.FromMinutes(5)));
    o.AddPolicy("register", ctx => Fixed("register", ctx, 5, TimeSpan.FromHours(1)));
    o.AddPolicy("orders", ctx => Fixed("orders", ctx, 10, TimeSpan.FromMinutes(5)));
    o.AddPolicy("reviews", ctx => Fixed("reviews", ctx, 5, TimeSpan.FromMinutes(10)));
    o.AddPolicy("assistant", ctx => Fixed("assistant", ctx, 30, TimeSpan.FromMinutes(1)));
    o.AddPolicy("signup", ctx => Fixed("signup", ctx, 5, TimeSpan.FromMinutes(10)));
});

builder.Services.AddControllers().AddJsonOptions(o =>
    o.JsonSerializerOptions.Converters.Add(new JsonStringEnumConverter()));
// Validation failures come back as {error} with a readable message instead of ASP.NET's technical ProblemDetails.
builder.Services.Configure<Microsoft.AspNetCore.Mvc.ApiBehaviorOptions>(o =>
{
    o.InvalidModelStateResponseFactory = ctx =>
    {
        var first = ctx.ModelState.Values.SelectMany(v => v.Errors)
            .Select(e => e.ErrorMessage).FirstOrDefault(m => !string.IsNullOrWhiteSpace(m));
        return new Microsoft.AspNetCore.Mvc.BadRequestObjectResult(new
        {
            error = string.IsNullOrWhiteSpace(first) || first.Contains("request body", StringComparison.OrdinalIgnoreCase)
                ? "اطلاعات ارسال‌شده نامعتبر است. لطفاً ورودی‌ها را بررسی کنید."
                : first
        });
    };
});

var app = builder.Build();

// ---------- Pipeline ----------
// Surface unexpected failures as JSON with a reason, so the admin sees why an
// upload failed instead of a bare 500 with no body. Details only in Development.
app.UseExceptionHandler(err => err.Run(async ctx =>
{
    var feature = ctx.Features.Get<IExceptionHandlerFeature>();
    var e = feature?.Error;
    var isDev = app.Environment.IsDevelopment();
    app.Logger.LogError(e, "Unhandled exception on {Method} {Path}", ctx.Request.Method, ctx.Request.Path);

    ctx.Response.StatusCode = StatusCodes.Status500InternalServerError;
    ctx.Response.ContentType = "application/json";
    await ctx.Response.WriteAsJsonAsync(new
    {
        error = isDev
            ? e?.Message ?? "خطای داخلی سرور."
            : "خطای داخلی سرور. لطفاً با پشتیبانی تماس بگیرید.",
        detail = isDev ? e?.ToString() : null
    });
}));

// Empty error responses (401, 403, 404, 405, 429...) get a friendly JSON message instead of a bare status code.
app.UseStatusCodePages(async context =>
{
    var res = context.HttpContext.Response;
    if (!context.HttpContext.Request.Path.StartsWithSegments("/api") || res.HasStarted) return;
    res.ContentType = "application/json; charset=utf-8";
    await res.WriteAsJsonAsync(new { error = FriendlyStatusMessage(res.StatusCode) });
});

app.Use(async (ctx, next) =>
{
    ctx.Response.Headers["X-Content-Type-Options"] = "nosniff";
    ctx.Response.Headers["Referrer-Policy"] = "same-origin";
    await next();
});


app.UseStaticFiles(new StaticFileOptions
{
    FileProvider = new PhysicalFileProvider(uploadsPath),
    RequestPath = "/uploads",
    OnPrepareResponse = ctx => ctx.Context.Response.Headers.CacheControl = "public,max-age=31536000,immutable"
});

app.UseForwardedHeaders();
app.UseRateLimiter();
app.UseCors();
app.UseAuthentication();
app.UseAuthorization();
app.MapControllers();

app.MapGet("/health", () => Results.Ok(new { status = "ok" }));

// Sample data (demo catalog, content, stories) is seeded in Development, or anywhere when
// Seed:SampleData is set. It only fills empty tables, so it never overwrites real data.
var seedSampleData = app.Environment.IsDevelopment() || config.GetValue<bool>("Seed:SampleData");
await DbSeeder.InitializeAsync(app.Services, seedSampleData, allowDestructiveReset: app.Environment.IsDevelopment());

app.Run();

static string FriendlyStatusMessage(int status) => status switch
{
    400 => "اطلاعات ارسال‌شده نامعتبر است. لطفاً ورودی‌ها را بررسی کنید.",
    401 => "برای ادامه باید دوباره وارد حساب کاربری شوید.",
    403 => "شما اجازه‌ی انجام این کار را ندارید.",
    404 => "موردی که دنبال آن بودید پیدا نشد.",
    405 => "این عملیات پشتیبانی نمی‌شود.",
    408 => "زمان درخواست به پایان رسید. لطفاً دوباره تلاش کنید.",
    409 => "این عملیات با وضعیت فعلی سازگار نیست.",
    413 => "حجم اطلاعات ارسال‌شده بیش از حد مجاز است.",
    415 => "فرمت فایل یا اطلاعات ارسالی پشتیبانی نمی‌شود.",
    422 => "اطلاعات ارسال‌شده نامعتبر است.",
    423 => "حساب کاربری غیرفعال یا موقتاً قفل شده است. لطفاً کمی بعد دوباره تلاش کنید.",
    429 => "درخواست‌ها زیاد است. لطفاً کمی بعد دوباره تلاش کنید.",
    >= 500 => "خطای داخلی سرور. لطفاً کمی بعد دوباره تلاش کنید یا با پشتیبانی تماس بگیرید.",
    _ => "درخواست انجام نشد. لطفاً دوباره تلاش کنید.",
};
