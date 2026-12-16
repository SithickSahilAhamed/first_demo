using System.ComponentModel.DataAnnotations;
using System.Security.Claims;
using System.Security.Cryptography;
using System.IdentityModel.Tokens.Jwt;
using System.Text;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;
using Microsoft.IdentityModel.Tokens;
using BCryptNet = BCrypt.Net.BCrypt;

public record LoginRequest(
 [Required(ErrorMessage = "Email is required"), EmailAddress(ErrorMessage = "Invalid email format")] string Email,
 [Required(ErrorMessage = "Password is required")] string Password);
public record RegisterRequest(
 [Required(ErrorMessage = "Full name is required")] string FullName,
 [Required(ErrorMessage = "Email is required"), EmailAddress(ErrorMessage = "Invalid email format")] string Email,
 [Required(ErrorMessage = "Password is required"), MinLength(8, ErrorMessage = "Password must be at least 8 characters long")] string Password,
 string? PhoneNumber, string? Role);
public record ChangeUser(string? Role, string? Status);

public sealed class IdentityService(InfraDb db, SymmetricSecurityKey key, IConfiguration config)
{
    readonly long access = long.Parse(config["JWT_ACCESS_TOKEN_EXPIRATION_MS"] ?? "900000");
    readonly long refresh = long.Parse(config["JWT_REFRESH_TOKEN_EXPIRATION_MS"] ?? "604800000");
    public static int Revision(UsersRow u) =>
        (int)(Convert.ToUInt32(Hash($"{u.Id}:{u.Role}:{u.Status}:{u.UpdatedAt?.UtcTicks}")[..8],16)%int.MaxValue)+1;
    public static object Dto(UsersRow u) => new { revision=Revision(u),u.Id, u.FullName, u.Email, u.PhoneNumber, u.Department, u.DutyStation, u.Role, u.Status, createdAt = u.CreatedAt?.UtcDateTime, lastLoginAt = u.LastLoginAt?.UtcDateTime };
    public static string Hash(string raw) => Convert.ToHexStringLower(SHA256.HashData(Encoding.UTF8.GetBytes(raw)));
    public void Audit(HttpRequest? req, string? id, string email, string action, string? meta = null, string result = "SUCCESS")
    {
        db.AuthenticationAudit.Add(new()
        {
            UserId = id,
            Email = email,
            EventType = action,
            EventTimestamp = DateTimeOffset.UtcNow,
            UserAgent = req?.Headers.UserAgent.ToString(),
            IpAddress = req?.HttpContext.Connection.RemoteIpAddress?.ToString(),
            Outcome = result,
            AdditionalMetadata = meta
        });
    }
    public async Task<UsersRow> Create(RegisterRequest input, HttpRequest? req, string? admin = null)
    {
        var email = input.Email.ToLowerInvariant().Trim();
        if (await db.Users.AnyAsync(u => u.Email == email))
            throw new ApiFailure(admin == null ? "An account with this email address already exists." : "User with email already exists: " + email);
        string role = admin == null ? "VENDOR" : input.Role ?? throw new ApiFailure("Role is required");
        if (!Permissions.ByRole.ContainsKey(role))
            throw new ApiFailure("Malformed JSON request payload or unreadable input");
        var now = DateTimeOffset.UtcNow;
        var u = new UsersRow { Id = Guid.NewGuid().ToString(), FullName = input.FullName.Trim(), Email = email, PhoneNumber = input.PhoneNumber, PasswordHash = BCryptNet.HashPassword(input.Password, 12), Role = role, Status = "ACTIVE", EmailVerified = false, CreatedAt = now, UpdatedAt = now };
        db.Users.Add(u);
        if (admin == null)
            Audit(req, u.Id, email, "USER_REGISTERED", "Role: VENDOR");
        else
            Audit(null, admin, email, "ADMIN_USER_CREATED", "Created user with role: " + role);
        await db.SaveChangesAsync();
        return u;
    }
    public static void Cookie(HttpResponse res, string value, int seconds) => res.Cookies.Append("refreshToken", value, new() { HttpOnly = true, Secure = res.HttpContext.Request.IsHttps, Path = "/api/auth", SameSite = SameSiteMode.Lax, MaxAge = TimeSpan.FromSeconds(seconds) });
    public static string? Read(HttpRequest req) => req.Cookies["refreshToken"] ?? req.Headers["X-Refresh-Token"].FirstOrDefault()?.Trim();
    public async Task<object> Issue(UsersRow u, HttpContext ctx, bool rotated)
    {
        var now = DateTime.UtcNow;
        var algorithm = key.KeySize >= 512 ? SecurityAlgorithms.HmacSha512 : key.KeySize >= 384 ? SecurityAlgorithms.HmacSha384 : SecurityAlgorithms.HmacSha256;
        var session = Guid.NewGuid().ToString();
        var jwt = new JwtSecurityToken("InfraPulse AI", null, [new("sid",session), new("sub", u.Id), new("email", u.Email), new("role", u.Role), new("fullName", u.FullName), new("iat", new DateTimeOffset(now).ToUnixTimeSeconds().ToString(), ClaimValueTypes.Integer64)], null, now.AddMilliseconds(access), new SigningCredentials(key, algorithm));
        var raw = Base64UrlEncoder.Encode(RandomNumberGenerator.GetBytes(32));
        db.RefreshTokens.Add(new()
        {
            Id = session,
            UserId = u.Id,
            TokenHash = Hash(raw),
            CreatedAt = now,
            ExpiresAt = now.AddMilliseconds(refresh),
            DeviceInformation = ctx.Request.Headers.UserAgent.ToString()
        });
        Audit(ctx.Request, u.Id, u.Email, rotated ? "REFRESH_SUCCESS" : "LOGIN_SUCCESS", rotated ? null : "Role: " + u.Role);
        await db.SaveChangesAsync();
        Cookie(ctx.Response, raw, (int)(refresh / 1000));
        return new
        {
            accessToken = new JwtSecurityTokenHandler().WriteToken(jwt),
            tokenType = "Bearer",
            expiresIn = access / 1000,
            user = Dto(u),
            permissions = await ScopePolicy.PermissionsFor(db,u)
        };
    }
}

[ApiController, Route("api/health")]
public class HealthController(InfraDb db) : ControllerBase
{
    [HttpGet("setup")]
    public async Task<IActionResult> Setup([FromServices] IWebHostEnvironment env,[FromServices] DemoSignIn demo)
    {
        using var limit = new CancellationTokenSource(TimeSpan.FromSeconds(4));
        try
        {
            var ct = limit.Token;
            if ((await db.Database.GetPendingMigrationsAsync(ct)).Any()) throw new InvalidOperationException();
            await db.Users.AsNoTracking().AnyAsync(ct);
            await db.RefreshTokens.AsNoTracking().AnyAsync(ct);
            await db.AuthenticationAudit.AsNoTracking().AnyAsync(ct);
            Response.Headers.CacheControl = "no-store";
            var demoAccounts = await demo.FieldDirectory(db,HttpContext,ct);
            return Ok(new { code = "READY", qa = env.IsEnvironment("QA"), demoRoles = demo.Choices(HttpContext), demoAccounts, next = "Sign in", reference = HttpContext.TraceIdentifier });
        }
        catch
        {
            return StatusCode(503, new { code = "SETUP_REQUIRED", next = "Ask your operator to verify database setup.", reference = HttpContext.TraceIdentifier });
        }
    }
    [HttpGet]
    public async Task<IActionResult> Health()
    {
        if (!await db.Database.CanConnectAsync()) return StatusCode(503, new { status = "DOWN" });
        await db.SystemMetadata.AsNoTracking().AnyAsync();
        return Ok(new { status = "UP", application = "InfraPulse AI", database = "SQL Server" });
    }
}
[ApiController, Route("api/auth")]
public class AuthController(InfraDb db, IdentityService accounts) : ControllerBase
{
    [HttpPost("register")]
    public async Task<IActionResult> Register(RegisterRequest input) => StatusCode(201, Envelope.Ok(IdentityService.Dto(await accounts.Create(input, Request)), "User registered successfully with default role"));
    [HttpPost("demo-credentials/{alias}")]
    public Task<Envelope> DemoCredentials(string alias,[FromServices] DemoSignIn demo) =>
        demo.Select(db,HttpContext,alias);

    [HttpPost("login")]
    public async Task<Envelope> Login(LoginRequest input,[FromServices] DemoSignIn demo)
    {
        string email = input.Email.Trim().ToLowerInvariant();
        var u = await db.Users.SingleOrDefaultAsync(x => x.Email == email);
        if (u == null || u.Status != "ACTIVE" || !DemoJourney.Allows(u.Id) ||
            (!await demo.Redeem(db,HttpContext,u,input.Password) && !BCryptNet.Verify(input.Password, u.PasswordHash)))
            throw new ApiFailure("Invalid email or password");
        u.LastLoginAt = DateTimeOffset.UtcNow;
        return Envelope.Ok(await accounts.Issue(u, HttpContext, false), "Authentication successful");
    }
    [HttpPost("refresh")]
    public async Task<Envelope> Refresh()
    {
        var raw = IdentityService.Read(Request);
        if (string.IsNullOrWhiteSpace(raw))
            throw new ApiFailure("Refresh token missing");
        string hash = IdentityService.Hash(raw);
        await using var tx = await db.Database.BeginTransactionAsync();
        var old = await db.RefreshTokens.FromSqlInterpolated($"SELECT * FROM refresh_tokens WITH (UPDLOCK,HOLDLOCK) WHERE token_hash={hash}").SingleOrDefaultAsync() ?? throw new ApiFailure("Invalid refresh token");
        var u = (await db.Users.FindAsync(old.UserId))!;
        var now = DateTimeOffset.UtcNow;
        if (old.RevokedAt != null)
            throw new ApiFailure("Session has ended", 401);
        old.RevokedAt = now;
        if (old.ExpiresAt <= now || u.Status != "ACTIVE")
        {
            await db.SaveChangesAsync();
            await tx.CommitAsync();
            IdentityService.Cookie(Response, "", 0);
            throw new ApiFailure(old.ExpiresAt <= now ? "Refresh token has expired" : "User account is not active");
        }
        var data = await accounts.Issue(u, HttpContext, true);
        await tx.CommitAsync();
        return Envelope.Ok(data, "Token refreshed successfully");
    }
    [HttpPost("logout")]
    public async Task<Envelope> Logout()
    {
        if (User.FindFirstValue("sid") is string sid)
            await db.RefreshTokens.Where(t=>t.Id==sid && t.RevokedAt==null).ExecuteUpdateAsync(x=>x.SetProperty(t=>t.RevokedAt,DateTimeOffset.UtcNow));
        if (IdentityService.Read(Request) is string raw)
        {
            var hash = IdentityService.Hash(raw);
            var token = await db.RefreshTokens.SingleOrDefaultAsync(t => t.TokenHash == hash);
            if (token != null)
            {
                token.RevokedAt = DateTimeOffset.UtcNow;
                var u = (await db.Users.FindAsync(token.UserId))!;
                accounts.Audit(Request, u.Id, u.Email, "LOGOUT");
                await db.SaveChangesAsync();
            }
        }
        IdentityService.Cookie(Response, "", 0);
        return Envelope.Ok(null, "Logged out successfully");
    }
    [Authorize, HttpGet("me")]
    public async Task<Envelope> Me()
    {
        var u = (await db.Users.FindAsync(User.FindFirstValue(ClaimTypes.NameIdentifier)))!;
        return Envelope.Ok(new
        {
            u.Id,
            u.FullName,
            u.Email,
            u.PhoneNumber, u.Department, u.DutyStation, u.CreatedAt, u.LastLoginAt,
            u.Role,
            u.Status,
            permissions = await ScopePolicy.PermissionsFor(db,u)
        });
    }
    public record EditProfile([Required, MaxLength(255)] string FullName, [EmailAddress, Required, MaxLength(255)] string Email,
        [MaxLength(50)] string? PhoneNumber, [MaxLength(255)] string? Department, [MaxLength(255)] string? DutyStation);

    [Authorize, HttpPatch("me")]
    public async Task<Envelope> Edit(EditProfile input, [FromServices] AuditService audit)
    {
        var u = await db.Users.FindAsync(User.FindFirstValue(ClaimTypes.NameIdentifier)) ?? throw new ApiFailure("Unknown user", 401);
        var email = input.Email.Trim().ToLowerInvariant();
        if (await db.Users.AnyAsync(x => x.Id != u.Id && x.Email == email))
            throw new ApiFailure("Email already in use", 409);
        await using var tx=await db.Database.BeginTransactionAsync();
        u.FullName = input.FullName.Trim();
        if (u.Email != email) u.EmailVerified = false;
        u.Email = email;
        u.PhoneNumber = input.PhoneNumber?.Trim();
        u.Department = input.Department?.Trim();
        u.DutyStation = input.DutyStation?.Trim();
        u.UpdatedAt = DateTimeOffset.UtcNow;
        await db.SaveChangesAsync();
        await audit.Record(u, new AuditEventsRow { EventType = "OPERATOR_PROFILE_UPDATED", EventCategory = "AUTHENTICATION",
            EntityType = "USER", EntityId = u.Id, Summary = "Operator profile updated" });
        await tx.CommitAsync();
        return Envelope.Ok(IdentityService.Dto(u));
    }

    [Authorize, HttpGet("me/activity")]
    public async Task<Envelope> Activity()
    {
        var id = User.FindFirstValue(ClaimTypes.NameIdentifier);
        return Envelope.Ok(await db.AuditEvents.AsNoTracking().Where(e => e.ActorId == id).OrderByDescending(e => e.SequenceNumber)
            .Take(3).Select(e => new { e.Id, e.EventCode, e.EventType, e.Summary, e.CreatedAt, e.EventHash }).ToListAsync());
    }
}
[ApiController, Authorize(Policy = "MANAGE_USERS"), Route("api/users")]
public class UserController(InfraDb db, IdentityService accounts) : ControllerBase
{
    string Actor => User.FindFirstValue(ClaimTypes.NameIdentifier)!;
    [HttpGet] public async Task<Envelope> List() => Envelope.Ok((await db.Users.OrderByDescending(u => u.CreatedAt).ToListAsync()).Select(IdentityService.Dto));
    [HttpGet("{id}")] public async Task<Envelope> Get(string id) => Envelope.Ok(IdentityService.Dto(await db.Users.FindAsync(id) ?? throw new ApiFailure("User not found with id: " + id)));
    [HttpPost] public async Task<IActionResult> Create(RegisterRequest input) => StatusCode(201, Envelope.Ok(IdentityService.Dto(await accounts.Create(input, null, Actor)), "User created successfully"));
    [HttpPatch("{id}/status")] public Task<Envelope> Status(string id, ChangeUser body) => Update(id, body.Status, false);
    [HttpPatch("{id}/role")] public Task<Envelope> Role(string id, ChangeUser body) => Update(id, body.Role, true);
    async Task<Envelope> Update(string id, string? value, bool role)
    {
        if (string.IsNullOrEmpty(value))
            throw new ApiFailure(role ? "Role is required" : "Status is required");
        if (role ? !Permissions.ByRole.ContainsKey(value) : value is not ("ACTIVE" or "INACTIVE" or "LOCKED"))
            throw new ApiFailure("Malformed JSON request payload or unreadable input");
        if (Actor==id) throw new ApiFailure("Independent administrator required",403);
        var u = await db.Users.FindAsync(id) ?? throw new ApiFailure("User not found: " + id);
        if(IdentityService.Revision(u)!=DecisionGuard.Revision(HttpContext))
            throw new ApiFailure("Account changed. Refresh user details.",409);
        if (u.Role == "PLATFORM_ADMIN" && value != (role ? "PLATFORM_ADMIN" : "ACTIVE") && await db.Users.CountAsync(x => x.Role == "PLATFORM_ADMIN" && x.Status == "ACTIVE") <= 1)
            throw new ApiFailure(role ? "Cannot demote the sole active Platform Administrator." : "Cannot deactivate or lock the sole active Platform Administrator.");
        var old = role ? u.Role : u.Status;
        if (role)
            u.Role = value;
        else
            u.Status = value;
        u.UpdatedAt = DateTimeOffset.UtcNow;
        accounts.Audit(null, Actor, u.Email, role ? "USER_ROLE_CHANGED" : "USER_STATUS_CHANGED", $"{(role ? "Role" : "Status")} changed from {old} to {value}");
        await db.SaveChangesAsync();
        await db.Entry(u).ReloadAsync();
        if(old!=value)
        {
            await db.RefreshTokens.Where(t=>t.UserId==id && t.RevokedAt==null).ExecuteUpdateAsync(x=>x.SetProperty(t=>t.RevokedAt,DateTimeOffset.UtcNow));
            await Reconciliation.Sweep(db,id,Actor);
        }
        return Envelope.Ok(IdentityService.Dto(u), role ? "User role updated successfully" : "User status updated successfully");
    }
}