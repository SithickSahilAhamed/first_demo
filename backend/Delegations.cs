using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;
using System.ComponentModel.DataAnnotations;
using System.Security.Claims;
using System.Security.Cryptography;
using System.Text;

public record GrantCommand([Required] string UserId,[Required] string ProjectId,[Required] string PartyId,
    [Required] string Action,DateTimeOffset ValidFrom,DateTimeOffset ValidTo,string? AlternateId,
    [Required,MaxLength(128)] string ApprovalRef,[Required,MaxLength(400)] string Reason,string? Duty=null);
public record RevokeCommand([Required] string GrantId,[Required,MaxLength(400)] string Reason);
public record Challenge([Required]string GrantId,[Required]string OperationId,[Required]string Method,
    [Required]string Path,int Revision,[RegularExpression("^[0-9a-f]{64}$")]string Digest,[Required]string Factor);

public interface IVerificationFactor { bool Verify(string person,string supplied); }
public sealed class UnavailableFactor : IVerificationFactor
{
    public bool Verify(string person,string supplied) => throw new ApiFailure("Stronger verification unavailable. Contact your operator.",503);
}

// Test harness only. Each QA machine has its own key outside the checkout.
public sealed class SandboxFactor(IConfiguration configuration) : IVerificationFactor
{
    public bool Verify(string person,string supplied)
    {
        var key=configuration["INFRAPULSE_QA_FACTOR"];
        if(string.IsNullOrEmpty(key)) throw new ApiFailure("QA factor unavailable",503);
        var slot=DateTimeOffset.UtcNow.ToUnixTimeSeconds()/30;
        return new[]{slot,slot-1}.Any(t=>CryptographicOperations.FixedTimeEquals(Encoding.UTF8.GetBytes(supplied),
            Encoding.UTF8.GetBytes(Convert.ToHexStringLower(HMACSHA256.HashData(Encoding.UTF8.GetBytes(key),
                Encoding.UTF8.GetBytes($"{person}:{t}")))[..12])));
    }
}

[ApiController,Authorize,Route("api/v1/delegations")]
public class DelegationsController(InfraDb db,IVerificationFactor factor): ControllerBase
{
    string Actor=>User.FindFirstValue(ClaimTypes.NameIdentifier)!;
    IQueryable<AccessGrant> Visible()
    {
        var offices=ScopePolicy.Live(db,DateTimeOffset.UtcNow).Where(g=>g.UserId==Actor && g.Action=="MANAGE");
        return db.Grants.Where(g=>g.UserId==Actor || offices.Any(o=>o.ProjectId==g.ProjectId && o.PartyId==g.PartyId));
    }
    [HttpGet]
    public async Task<Envelope> List()
    {
        var grants=await Visible().AsNoTracking().ToListAsync();
        var ids=grants.Where(g=>g.UserId==Actor || g.Action!="ADMIN").Select(g=>g.Id).ToArray();
        var tasks=await db.Tasks.Where(t=>ids.Contains(t.GrantId)).ToListAsync();
        return Envelope.Ok(new{grants,tasks});
    }
    [HttpGet("history")]
    public async Task<Envelope> History()
    {
        var visible=Visible();
        return Envelope.Ok(await db.GrantEvents.Where(e=>visible.Any(g=>g.Id==e.GrantId))
        .OrderByDescending(e=>e.Id).Select(e=>new{e.Id,e.GrantId,e.Kind,e.At,e.Reason,e.ActorId,e.Revision,e.Reference}).Take(200).ToListAsync());
    }

    [HttpPost("step-up")]
    public async Task<Envelope> StepUp(Challenge x)
    {
        if(!Guid.TryParseExact(x.OperationId,"D",out _) || x.Revision<1 || !x.Path.StartsWith("/api/") ||
            x.Method is not ("POST" or "PUT" or "PATCH" or "DELETE")) throw new ApiFailure("Invalid decision reference");
        var grant=await ScopePolicy.Live(db,DateTimeOffset.UtcNow).SingleOrDefaultAsync(g=>g.Id==x.GrantId && g.UserId==Actor)
            ?? throw new ApiFailure(ScopePolicy.Lost,403);
        if(!factor.Verify(Actor,x.Factor)) throw new ApiFailure("Verification failed",403);
        string raw=Convert.ToHexStringLower(RandomNumberGenerator.GetBytes(32));
        var sid=User.FindFirstValue("sid")!;
        var proof=new DecisionProof{Id=IdentityService.Hash(raw),SessionId=sid,GrantId=grant.Id,
            Binding=DecisionGuard.Binding(grant,x.Method,x.Path,x.Revision,x.Digest,x.OperationId),ExpiresAt=DateTimeOffset.UtcNow.AddMinutes(2)};
        db.Proofs.Add(proof);
        await db.SaveChangesAsync();
        return Envelope.Ok(new{proof=raw,proof.ExpiresAt});
    }

    [HttpPost]
    public async Task<Envelope> Assign(GrantCommand x)
    {
        var office=DecisionGuard.Grant(HttpContext);
        if(office.Revision!=DecisionGuard.Revision(HttpContext)) throw new ApiFailure("Stale officer grant",409);
        if(office.ProjectId!=x.ProjectId || office.PartyId!=x.PartyId || x.UserId==Actor || x.AlternateId==Actor ||
            x.UserId==x.AlternateId) throw new ApiFailure("Officer scope required",403);
        if(x.ValidFrom>=x.ValidTo || x.ValidTo<=DateTimeOffset.UtcNow || x.ValidFrom<office.ValidFrom ||
            x.ValidTo>office.ValidTo || x.ValidFrom.Offset!=TimeSpan.Zero || x.ValidTo.Offset!=TimeSpan.Zero)
            throw new ApiFailure("Invalid UTC interval",422);
        var user=await db.Users.SingleOrDefaultAsync(u=>u.Id==x.UserId && u.Status=="ACTIVE") ?? throw new ApiFailure("Member unavailable",404);
        if(!await db.Grants.AnyAsync(g=>g.UserId==user.Id && g.PartyId==x.PartyId) ||
            !(x.Action switch{"MANAGE"=>user.Role=="PROJECT_MANAGER"&&x.Duty=="MANAGER","REVIEW"=>user.Role is "PROJECT_MANAGER" or "FIELD_ENGINEER",
                "SUBMIT"=>user.Role is "VENDOR" or "PROJECT_MANAGER","FINANCE"=>user.Role=="FINANCE_OFFICER",_=>false}))
            throw new ApiFailure("Ineligible member",403);
        if(x.AlternateId!=null && !await ScopePolicy.Live(db,DateTimeOffset.UtcNow).AnyAsync(g=>!g.AuditOnly && g.UserId==x.AlternateId &&
            g.PartyId==x.PartyId && g.ProjectId==x.ProjectId && g.Action==x.Action))
            throw new ApiFailure("Ineligible alternate",422);
        if(await db.Grants.AnyAsync(g=>g.UserId==x.UserId && g.PartyId==x.PartyId && g.ProjectId==x.ProjectId &&
            g.Status=="ACTIVE" && g.Action==x.Action && g.ValidFrom<x.ValidTo && x.ValidFrom<g.ValidTo))
            throw new ApiFailure("Overlapping grant",409);
        if(x.Duty!=null && !(x.Action=="FINANCE" && x.Duty=="SPONSOR" ||
            x.Action=="REVIEW" && x.Duty is "TENDER" or "PLANNER" or "ROAD" or "UTILITY" or "AUTHOR" or "REVIEWER" or "ENGINEER" or "ISSUER" or "COORDINATOR" or "VERIFIER" or "LEAD" or "EMERGENCY" ||
            x.Action=="MANAGE" && x.Duty=="MANAGER" && await db.Projects.IgnoreQueryFilters().AnyAsync(p=>p.Id==x.ProjectId&&p.ProjectManagerId==user.Id)))
            throw new ApiFailure("Duty and delegation do not match.",422);
        var grant=new AccessGrant{Duty=x.Duty,UserId=user.Id,PartyId=x.PartyId,ProjectId=x.ProjectId,Role=user.Role,Action=x.Action,
            ValidFrom=x.ValidFrom,ValidTo=x.ValidTo,AlternateId=x.AlternateId,IssuerId=Actor,ApprovalRef=x.ApprovalRef,Reason=x.Reason};
        db.Grants.Add(grant);
        DecisionGuard.Record(HttpContext,grant,"ISSUED",x.Reason);
        // A held task requires an explicit new mandate and an independent signer.
        if(grant.Action=="REVIEW" && grant.ValidFrom<=DateTimeOffset.UtcNow)
            foreach(var task in await db.Tasks.Where(t=>t.Status=="HOLD" && db.Grants.Any(g=>g.Id==t.GrantId &&
                g.ProjectId==grant.ProjectId && g.PartyId==grant.PartyId) && db.WorkEvidence.Any(e=>e.Id==t.EvidenceId &&
                e.UploadedBy!=grant.UserId && !e.IsDeleted)).ToListAsync())
            {
                task.GrantId=grant.Id; task.GrantRevision=1; task.Status="PENDING"; task.Revision++;
            }
        return Envelope.Ok(grant);
    }

    [HttpPost("revoke")]
    public async Task<Envelope> Revoke(RevokeCommand x)
    {
        var office=DecisionGuard.Grant(HttpContext);
        var g=await db.Grants.SingleOrDefaultAsync(g=>g.Id==x.GrantId && g.ProjectId==office.ProjectId &&
            g.PartyId==office.PartyId && g.UserId!=Actor && g.Action!="MANAGE") ?? throw new ApiFailure("Grant unavailable",404);
        if(g.Revision!=DecisionGuard.Revision(HttpContext) || g.Status!="ACTIVE") throw new ApiFailure("Stale grant",409);
        await Reconciliation.End(db,g,"REVOKED",Actor,x.Reason);
        DecisionGuard.Record(HttpContext,g,"REVOKED",x.Reason);
        return Envelope.Ok(g);
    }
}

public sealed class Reconciliation(IServiceScopeFactory factory, ILogger<Reconciliation> log):BackgroundService
{
    public static async Task Lock(InfraDb db) => await db.Database.ExecuteSqlRawAsync(
        "DECLARE @n int; EXEC @n=sys.sp_getapplock @Resource='InfraPulse.GrantDecision', @LockMode='Exclusive', @LockOwner='Transaction', @LockTimeout=10000; IF @n<0 THROW 51000,'Decision busy',1;");
    public static async Task End(InfraDb db,AccessGrant g,string status,string actor,string reason)
    {
        g.Status=status;g.RevokedAt=DateTimeOffset.UtcNow;g.RevokerId=actor;g.Reason=reason;g.Revision++;
        if(g.ProjectId!=null){
            var impacted=from r in db.Executions join b in db.Bookings on r.BookingId equals b.Id join w in db.Orders on b.OrderId equals w.Id
                where r.ProjectId==g.ProjectId&&b.OccupiedAt!=null&&b.ClearedAt==null&&
                (r.ManagerGrant==g.Id||b.Lead==g.UserId||w.GrantId==g.Id||
                 db.PlanApprovals.Any(p=>p.OrderId==w.Id&&p.GrantId==g.Id)||
                 db.Replies.Any(p=>p.OrderId==w.Id&&p.GrantId==g.Id)||
                 db.Signatures.Any(p=>p.ExtentId==w.ExtentId&&p.GrantId==g.Id)||
                 db.Terms.Any(t=>t.Id==w.SourceId&&t.ApprovalGrant==g.Id)||
                 db.PermitScopes.Any(c=>c.OrderId==w.Id&&db.SitePermits.Any(p=>p.Id==c.PermitId&&p.GrantId==g.Id)))
                select b;
            var at=DateTimeOffset.UtcNow;
            foreach(var row in await impacted.ToListAsync()){
                var trigger="grant/"+g.Id+"/"+g.Revision;
                if(!await db.SiteTasks.AnyAsync(t=>t.BookingId==row.Id&&t.Trigger==trigger)){
                    db.SiteTasks.Add(new(){BookingId=row.Id,Kind="AUTHORITY_REVIEW",Trigger=trigger,Owner=row.Lead,
                        Status="OPEN",Due=at.AddMinutes(15),EscalateAt=at.AddMinutes(30)});
                }
            }
        }
        await db.Proofs.Where(p=>p.GrantId==g.Id && !p.Used).ExecuteUpdateAsync(s=>s.SetProperty(x=>x.Used,true));
        if(g.Action=="REVIEW")
        foreach(var review in await db.HumanInspectionReviews.Where(r=>r.ReviewerId==g.UserId && r.CompletedAt==null &&
            db.WorkAssignments.Any(a=>a.Id==r.AssignmentId && a.ProjectId==g.ProjectId)).ToListAsync())
        {
            var eligible=await ScopePolicy.Live(db,DateTimeOffset.UtcNow).AnyAsync(a=>!a.AuditOnly && a.UserId==g.AlternateId &&
                a.UserId!=g.UserId && a.ProjectId==g.ProjectId && a.PartyId==g.PartyId && a.Action=="REVIEW" &&
                !db.WorkEvidence.Any(e=>e.AssignmentId==review.AssignmentId && e.UploadedBy==a.UserId));
            review.ReviewerId=eligible?g.AlternateId:null;
            review.ReviewStatus=eligible?"PENDING":"UNASSIGNED_HOLD";
            review.UpdatedAt=DateTimeOffset.UtcNow;
        }
        foreach(var t in await db.Tasks.Where(t=>t.GrantId==g.Id && t.Status=="PENDING").ToListAsync())
        {
            var alt=await ScopePolicy.Live(db,DateTimeOffset.UtcNow).FirstOrDefaultAsync(a=>!a.AuditOnly && a.UserId==g.AlternateId &&
                a.UserId!=g.UserId && a.ProjectId==g.ProjectId && a.PartyId==g.PartyId && a.Action=="REVIEW" &&
                db.WorkEvidence.Any(e=>e.Id==t.EvidenceId && e.UploadedBy!=a.UserId && !e.IsDeleted));
            t.Revision++;
            if(alt==null) t.Status="HOLD";
            else {t.GrantId=alt.Id;t.GrantRevision=alt.Revision;}
        }
    }
    public static async Task Sweep(InfraDb db,string? removed=null,string? actor=null)
    {
        var now=DateTimeOffset.UtcNow;
        foreach(var g in await db.Grants.Where(g=>g.Status=="ACTIVE" &&
            (g.ValidTo<=now || g.UserId==removed || !db.Users.Any(u=>u.Id==g.UserId && u.Status=="ACTIVE" && u.Role==g.Role))).ToListAsync())
        {
            var issuer=actor??g.IssuerId;
            await End(db,g,g.ValidTo<=now?"EXPIRED":"REVOKED",issuer,"Session or grant eligibility ended");
            db.GrantEvents.Add(new(){GrantId=g.Id,ActorId=issuer,OperationId="end-"+g.Id,Digest=IdentityService.Hash(g.Id),
                Revision=g.Revision,Kind=g.Status,Reason=g.Reason!,Reference=Guid.NewGuid().ToString()});
            db.AuthenticationAudit.Add(new(){UserId=g.UserId,EventType=g.Status,EventTimestamp=now,Outcome="SUCCESS",AdditionalMetadata=g.Id});
        }
        await db.SaveChangesAsync();
    }
    protected override async Task ExecuteAsync(CancellationToken ct)
    {
        using var timer=new PeriodicTimer(TimeSpan.FromSeconds(15));
        while(await timer.WaitForNextTickAsync(ct))
        try
        {
            using var scope=factory.CreateScope();
            var db=scope.ServiceProvider.GetRequiredService<InfraDb>();
            await using var tx=await db.Database.BeginTransactionAsync(ct);
            await Lock(db);
            await PartyEligibility.Expire(db,DateTimeOffset.UtcNow);
            await Sweep(db);
            var siteClock=scope.ServiceProvider.GetRequiredService<SiteClock>();
            if(!siteClock.Test||Environment.GetEnvironmentVariable("S05_MANUAL_SWEEP")!="1")
                await scope.ServiceProvider.GetRequiredService<SpatialDecision>().Sweep();
            await tx.CommitAsync(ct);
        }
        catch(Exception e) when(!ct.IsCancellationRequested){log.LogWarning("Grant reconciliation deferred {Reason}",e.GetType().Name);}
    }
}
