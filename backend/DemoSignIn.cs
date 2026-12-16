using System.Net;
using System.Security.Cryptography;
using Microsoft.EntityFrameworkCore;

// Guest access is restricted to the local rehearsal or the explicitly selected QA field fixture.
// No database password, seed key or long-lived credential is sent to the browser.
public sealed class DemoSignIn(IWebHostEnvironment env)
{
    record Persona(string Alias, string Title, string Role, string Duty);
    static readonly Persona[] People = [
        new("nila", "Platform administrator", "PLATFORM_ADMIN", "Registry"),
        new("arun", "Project manager", "PROJECT_MANAGER", "Planner"),
        new("ravi", "Vendor A · Excavation", "VENDOR", "Contractor"),
        new("banu", "Vendor B · Paving", "VENDOR", "Contractor"),
        new("vijay", "Vendor · Municipal works", "VENDOR", "Contractor"),
        new("meera", "Field engineer", "FIELD_ENGINEER", "Inspector"),
        new("iqbal", "Finance officer", "FINANCE_OFFICER", "Accounts"),
        new("farah", "Site supervisor", "FIELD_ENGINEER", "Supervisor"),
        new("sana", "Contract officer", "PROJECT_MANAGER", "Contract officer"),
        new("neel", "Finance approver", "FINANCE_OFFICER", "Approver")
    ];
    static IEnumerable<Persona> VisiblePeople => DemoJourney.Enabled
        ? DemoJourney.Presenters.Select(alias=>People.Single(p=>p.Alias==alias)) : People;
    const string Cookie = "ip-demo-selection";
    record Ticket(string UserId, string Browser, DateTimeOffset Until);
    readonly Dictionary<string, Ticket> tickets = new();

    bool Available(HttpContext ctx) => env.IsEnvironment("QA") && Bootstrap.Demo
        && ctx.Connection.RemoteIpAddress is { } ip && IPAddress.IsLoopback(ip)
        && ctx.Request.Host.Host is "127.0.0.1" or "localhost";

    public object? Choices(HttpContext ctx) => Available(ctx)
        ? VisiblePeople.Select(p=>new {p.Alias,p.Title}).ToArray() : null;

    public sealed record FieldAccount(string Alias,string Title,string Email);
    static readonly (string Alias,string Title)[] FieldRoles = [
        ("managera","Project manager"), ("vendora","Vendor A · Trenching"),
        ("vendorb","Vendor B · Cable"), ("vendorc","Vendor C · Restoration"),
        ("leada","Site supervisor"), ("engineera","Field engineer"),
        ("reviewera","Quality reviewer"), ("sponsora","Finance officer"),
        ("issuera","Contract officer"), ("plannera","Work planner"),
        ("roada","Road authority"), ("utilitya","Utility authority"),
        ("coordinatora","Permit coordinator"), ("verifiera","Permit verifier")
    ];

    // The single-project demo starts with one assignment ready for the contractor.
    // Use the same list for the directory, ticket issuance and redemption.
    static readonly (string Alias,string Title)[] MvpRoles = [
        ("managera","Project manager"), ("vendora","Contractor"),
        ("leada","Site supervisor"), ("engineera","Field engineer")
    ];

    public async Task<FieldAccount[]?> FieldDirectory(InfraDb db,HttpContext ctx,CancellationToken ct)
    {
        var run=Environment.GetEnvironmentVariable("INFRAPULSE_FIELD_DIRECTORY");
        if(!env.IsEnvironment("QA") || Bootstrap.Demo || string.IsNullOrEmpty(run) ||
           !System.Text.RegularExpressions.Regex.IsMatch(run,@"\Aq[0-9a-f]{8}\z") ||
           db.Database.GetDbConnection().Database is not (Bootstrap.SiteSandbox or Bootstrap.OneDemo) ||
           ctx.Connection.RemoteIpAddress is not { } ip || !IPAddress.IsLoopback(ip) ||
           ctx.Request.Host.Host is not ("127.0.0.1" or "localhost")) return null;

        var roles=Bootstrap.SingleExample && Environment.GetEnvironmentVariable("INFRAPULSE_ONE_ALL_ROLES")!="1"
            ? MvpRoles : FieldRoles;
        var ids=roles.Select(p=>"s01-"+run+p.Alias).ToArray();
        var grants=ScopePolicy.Live(db,DateTimeOffset.UtcNow);
        var accounts=await db.Users.AsNoTracking()
            .Where(u=>ids.Contains(u.Id) && u.Status=="ACTIVE" &&
                grants.Any(g=>g.UserId==u.Id && g.ProjectId==run+"a" && !g.AuditOnly))
            .Select(u=>new{u.Id,u.Email}).ToDictionaryAsync(u=>u.Id,u=>u.Email,ct);
        return roles.Where(p=>accounts.GetValueOrDefault("s01-"+run+p.Alias)==run+p.Alias+"@example.invalid")
            .Select(p=>new FieldAccount(p.Alias,Bootstrap.SingleExample && p.Alias=="vendora" ? "Contractor" : p.Title,accounts["s01-"+run+p.Alias])).ToArray();
    }

    static async Task<bool> Eligible(InfraDb db, UsersRow user, Persona p) =>
        user.Id == p.Alias && user.Email == p.Alias+"@demo.invalid" && user.Status == "ACTIVE" &&
        user.Role == p.Role && await ScopePolicy.Live(db,DateTimeOffset.UtcNow)
            .AnyAsync(g=>g.UserId==user.Id && g.Duty==p.Duty && !g.AuditOnly) &&
        (p.Role!="VENDOR" || await db.Vendors.AnyAsync(v=>v.UserId==user.Id && v.Status=="ACTIVE"));

    public async Task<Envelope> Select(InfraDb db,HttpContext ctx,string alias)
    {
        ctx.Response.Headers.CacheControl="no-store";
        var origin=ctx.Request.Headers.Origin.ToString();
        if(ctx.Request.Headers["X-InfraPulse-Demo"]!="select")
            throw new ApiFailure("Demo sign-in unavailable",404);
        UsersRow? user;
        if(Available(ctx) && origin=="http://127.0.0.1:4266"){
            var person=VisiblePeople.SingleOrDefault(x=>x.Alias==alias) ?? throw new ApiFailure("Unknown demo role",400);
            user=await db.Users.FindAsync(alias);
            if(user==null || !await Eligible(db,user,person))throw new ApiFailure("Demo account unavailable",403);
        }else{
            if(!FieldOrigin(ctx))throw new ApiFailure("Demo sign-in unavailable",404);
            var accounts=await FieldDirectory(db,ctx,ctx.RequestAborted);
            var account=accounts?.SingleOrDefault(a=>a.Alias==alias)
                ??throw new ApiFailure("Demo account unavailable",404);
            user=await db.Users.SingleOrDefaultAsync(u=>u.Email==account.Email&&u.Status=="ACTIVE",ctx.RequestAborted);
            if(user==null||user.Id!="s01-"+account.Email.Split('@')[0])throw new ApiFailure("Demo account unavailable",403);
        }
        var password=Convert.ToHexString(RandomNumberGenerator.GetBytes(16));
        var browser=Convert.ToHexString(RandomNumberGenerator.GetBytes(24));
        var now=DateTimeOffset.UtcNow;
        lock(tickets){
            foreach(var key in tickets.Where(t=>t.Value.Until<=now).Select(t=>t.Key).ToArray())
                tickets.Remove(key);
            if(tickets.Count>=512)throw new ApiFailure("Try again shortly",429);
            tickets[IdentityService.Hash(password)]=new(user.Id,browser,now.AddMinutes(5));
        }
        ctx.Response.Cookies.Append(Cookie,browser,new CookieOptions{
            Path="/api/auth",HttpOnly=true,SameSite=SameSiteMode.Strict,MaxAge=TimeSpan.FromMinutes(5)
        });
        return Envelope.Ok(new{user.Email,user.FullName,password});
    }

    static bool FieldOrigin(HttpContext ctx)
    {
        var origin=ctx.Request.Headers.Origin.ToString();
        return Bootstrap.SingleExample
            ? origin is "http://127.0.0.1:4282" or "http://localhost:4282"
            : origin is "http://127.0.0.1:4281" or "http://localhost:4281";
    }

    public async Task<bool> Redeem(InfraDb db,HttpContext ctx,UsersRow user,string password)
    {
        if(password.Length!=32 || ctx.Request.Cookies[Cookie] is not string browser)
            return false;
        var key=IdentityService.Hash(password);
        lock(tickets){
            if(!tickets.TryGetValue(key,out var entry) || entry.Browser!=browser ||
                entry.UserId!=user.Id || entry.Until<=DateTimeOffset.UtcNow)return false;
            tickets.Remove(key);
        }
        ctx.Response.Cookies.Delete(Cookie,new CookieOptions{Path="/api/auth"});
        if(Available(ctx)){
            var person=People.SingleOrDefault(p=>p.Alias==user.Id);
            return person!=null && await Eligible(db,user,person);
        }
        if(!FieldOrigin(ctx))return false;
        var accounts=await FieldDirectory(db,ctx,ctx.RequestAborted);
        return accounts?.Any(a=>a.Email==user.Email)==true;
    }
}
