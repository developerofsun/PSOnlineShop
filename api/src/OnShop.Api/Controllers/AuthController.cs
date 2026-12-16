using System.Security.Claims;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.RateLimiting;
using Microsoft.AspNetCore.Identity;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;
using OnShop.Api.Common;
using OnShop.Api.Contracts;
using OnShop.Api.Services;
using OnShop.Domain;
using OnShop.Infrastructure.Identity;

namespace OnShop.Api.Controllers;

[ApiController, Route("api/auth")]
public class AuthController(UserManager<AppUser> users, TokenService tokens, PermissionService permissions, OtpService otps) : ControllerBase
{
    /// <summary>Sends a 6-digit SMS code; works for both login and new registration.</summary>
    [HttpPost("otp/request"), AllowAnonymous, EnableRateLimiting("otp-request")]
    public async Task<IActionResult> RequestOtp(OtpRequest req, CancellationToken ct)
    {
        var phone = Text.NormalizePhone(req.Phone);
        if (!Text.IsMobile(phone)) return BadRequest(new { error = "شماره موبایل نامعتبر است. شماره را به شکل ۰۹۱۲۳۴۵۶۷۸۹ وارد کنید." });
        var error = await otps.SendAsync(phone, ct);
        if (error is not null) return BadRequest(new { error });
        return Ok(new { sent = true, expiresInSeconds = OtpService.ExpiryMinutes * 60 });
    }

    /// <summary>Verifies the SMS code. An unknown phone becomes a new customer account (full name needed).</summary>
    [HttpPost("otp/verify"), AllowAnonymous, EnableRateLimiting("otp-verify")]
    public async Task<ActionResult<AuthResponse>> VerifyOtp(OtpVerifyRequest req, CancellationToken ct)
    {
        var phone = Text.NormalizePhone(req.Phone);
        if (!Text.IsMobile(phone)) return BadRequest(new { error = "شماره موبایل نامعتبر است. شماره را به شکل ۰۹۱۲۳۴۵۶۷۸۹ وارد کنید." });
        var code = Text.Normalize(req.Code).Trim();
        if (code.Length == 0) return BadRequest(new { error = "کد تأیید را وارد کنید." });

        var user = await users.Users.FirstOrDefaultAsync(u => u.PhoneNumber == phone || u.UserName == phone, ct);
        var fullName = req.FullName?.Trim();
        if (fullName is { Length: > 100 })
            return BadRequest(new { error = "نام و نام خانوادگی حداکثر ۱۰۰ کاراکتر است." });
        if (user is null && (string.IsNullOrWhiteSpace(fullName) || fullName.Length < 2))
            return BadRequest(new { error = "برای ثبت‌نام، نام و نام خانوادگی را وارد کنید.", needFullName = true });

        if (!await otps.VerifyAsync(phone, code, ct))
            return BadRequest(new { error = "کد تأیید اشتباه یا منقضی شده است. لطفاً کد جدید بگیرید." });

        if (user is null)
        {
            user = new AppUser { UserName = phone, PhoneNumber = phone, FullName = fullName, LockoutEnabled = true };
            var created = await users.CreateAsync(user);
            if (!created.Succeeded)
                return BadRequest(new { error = string.Join(" ", created.Errors.Select(e => e.Description)) });
            await users.AddToRoleAsync(user, Roles.Customer);
        }

        if (await users.IsLockedOutAsync(user))
            return StatusCode(423, new { error = "حساب کاربری غیرفعال یا موقتاً قفل شده است." });

        return Ok(await BuildResponse(user));
    }
    [HttpPost("login"), AllowAnonymous, EnableRateLimiting("login")]
    public async Task<ActionResult<AuthResponse>> Login(LoginRequest req)
    {
        var login = Text.Normalize(req.Login).Trim();
        var user = await users.FindByNameAsync(login)
                   ?? await users.FindByEmailAsync(login)
                   ?? await users.Users.FirstOrDefaultAsync(u => u.PhoneNumber == Text.NormalizePhone(login));

        // Same message for unknown user / wrong password to avoid user enumeration.
        const string bad = "نام کاربری یا رمز عبور اشتباه است.";
        if (user is null) return Unauthorized(new { error = bad });
        if (await users.IsLockedOutAsync(user))
            return StatusCode(423, new { error = "حساب کاربری غیرفعال یا موقتاً قفل شده است." });

        if (!await users.CheckPasswordAsync(user, req.Password))
        {
            await users.AccessFailedAsync(user);
            return Unauthorized(new { error = bad });
        }

        await users.ResetAccessFailedCountAsync(user);
        return Ok(await BuildResponse(user));
    }

    [HttpPost("register"), AllowAnonymous, EnableRateLimiting("register")]
    public async Task<ActionResult<AuthResponse>> Register(RegisterRequest req)
    {
        var phone = Text.NormalizePhone(req.Phone);
        if (!Text.IsMobile(phone)) return BadRequest(new { error = "شماره موبایل نامعتبر است." });
        if (string.IsNullOrWhiteSpace(req.FullName)) return BadRequest(new { error = "نام را وارد کنید." });
        if (req.FullName.Trim().Length > 100) return BadRequest(new { error = "نام و نام خانوادگی حداکثر ۱۰۰ کاراکتر است." });

        var user = new AppUser { UserName = phone, PhoneNumber = phone, FullName = req.FullName.Trim(), LockoutEnabled = true };
        var result = await users.CreateAsync(user, req.Password);
        if (!result.Succeeded)
            return BadRequest(new { error = string.Join(" ", result.Errors.Select(e => e.Description)) });

        await users.AddToRoleAsync(user, Roles.Customer);
        return Ok(await BuildResponse(user));
    }

    [HttpGet("me"), Authorize]
    public async Task<ActionResult<UserInfo>> Me()
    {
        var id = User.FindFirstValue("sub");
        var user = id is null ? null : await users.FindByIdAsync(id);
        if (user is null) return Unauthorized();
        return Ok(await ToInfo(user));
    }

    private async Task<UserInfo> ToInfo(AppUser u)
    {
        var roles = (await users.GetRolesAsync(u)).ToArray();
        var perms = await permissions.ForRolesAsync(roles);
        return new UserInfo(u.Id, u.FullName, u.UserName, u.PhoneNumber, u.Email, roles, perms);
    }

    private async Task<AuthResponse> BuildResponse(AppUser user)
    {
        var roles = await users.GetRolesAsync(user);
        var (token, expires) = tokens.Create(user, roles);
        return new AuthResponse(token, expires, await ToInfo(user));
    }
}
