using System.Text.Json;
using System.Text.RegularExpressions;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;

[ApiController,Authorize]
public abstract class ControlledController(InfraDb context,AuditService writer):ControllerBase
{
    protected readonly InfraDb Db=context;
    protected AccessGrant G=>DecisionGuard.Grant(HttpContext);
    protected string Project=>G.ProjectId!;
    protected string Actor=>Db.Actor!;
    protected static readonly JsonSerializerOptions JsonWeb=new(JsonSerializerDefaults.Web){DefaultIgnoreCondition=System.Text.Json.Serialization.JsonIgnoreCondition.WhenWritingNull};
    protected static ApiFailure Error(string field,string message,int code=422)=>new(message,code,new Dictionary<string,string>{{field,message}});
    protected static string Text(string? s,string field,int max=300)=>!string.IsNullOrWhiteSpace(s)&&s.Trim().Length<=max?s.Trim():throw Error(field,"Check "+field+" and try again.");
    protected static string Pin(string? s)=>Regex.IsMatch(s?.Trim()??"","^[1-9][0-9]{5}$")?s!.Trim():throw Error("pin","Enter six digits starting with 1–9.");
    protected static decimal Money(decimal a)=>a>0 && a<1000000000000000m && decimal.Round(a,4)==a?a:throw Error("amount","Enter a positive amount with up to four decimal places.");
    protected void Version(int value){
        if(DecisionGuard.Revision(HttpContext)!=Math.Max(1,value)) throw Error("revision","Record changed. Reload before retrying.",409);
    }
    protected void Duty(params string[] allowed){
        if(G.AuditOnly||G.Duty==null||!allowed.Contains(G.Duty)||G.PartyId!=Db.PartyKey)
            throw Error("grant","Select the authorised project delegation.",403);
    }
    protected IQueryable<AccessGrant> Mine()=>ScopePolicy.Live(Db,DateTimeOffset.UtcNow)
        .Where(g=>g.UserId==Actor && !g.AuditOnly && g.PartyId==Db.PartyKey && g.ProjectId!=null && Db.ProjectKeys.Contains(g.ProjectId));
    protected async Task ReadAccess(string project,params string[] duties){
        if(!await Mine().AnyAsync(g=>g.ProjectId==project && duties.Contains(g.Duty!)))
            throw Error("projectId","Project unavailable.",404);
    }
    protected async Task<Programme> Active(){
        var p=await Db.Programmes.SingleOrDefaultAsync(p=>p.ProjectId==Project && p.Status=="ACTIVE");
        if(p==null) throw Error("projectId","Activate an approved programme first.");
        return p;
    }
    protected async Task<Envelope> Finish(CapitalRow row,int before,string reason,object result,object? snapshot=null){
        var kind=GetType().Name.Replace("Controller","")+"."+ControllerContext.ActionDescriptor.ActionName;
        var op=Request.Headers["X-Operation-Id"].ToString();
        var log=new CommandReceipt{ActorId=Actor,GrantId=G.Id,GrantVersion=G.Revision,ProjectId=Project,Target=row.Id,
            Kind=kind,Prior=before,Revision=row.Revision,Reason=Text(reason,"reason",500),Operation=op,
            Result=JsonSerializer.Serialize(result,JsonWeb),Snapshot=JsonSerializer.Serialize(snapshot??row,JsonWeb)};
        Db.Receipts.Add(log);
        DecisionGuard.Record(HttpContext,G,kind,log.Reason);
        await writer.Record((await Db.Users.FindAsync(Actor))!,new(){EventType=kind,EntityType=row.GetType().Name,EntityId=row.Id,
            ProjectId=Project,VendorId=Db.VendorKey,Summary=kind,EventCategory="SYSTEM",Outcome=(HttpContext.Items.ContainsKey("processingFailure")||HttpContext.Items.ContainsKey("executionDenied"))?"FAILURE":"SUCCESS",Reason=log.Reason,
            BeforeState=before.ToString(),AfterState=row.Revision.ToString(),SourceModule="ASSURANCE"});
        return Envelope.Ok(result);
    }
    protected async Task Validate(TenderRevision n,AwardRecord a,string project){
        var p=await Db.Programmes.IgnoreQueryFilters().SingleOrDefaultAsync(p=>p.ProjectId==project&&p.Status=="ACTIVE");
        var package=await Db.Packages.IgnoreQueryFilters().SingleOrDefaultAsync(k=>k.Id==n.PackageId&&k.ProjectId==project);
        var now=DateTimeOffset.UtcNow;
        if(p==null||package==null||n.PackageVersion!=package.Revision||n.Status!="PUBLISHED"||n.Outage||now>=n.Due||
            n.Close>now||a.Decision<n.Close||a.Decision>now||a.PackageId!=package.Id||a.Scope!=package.Measure||a.Currency!=p.Currency||
            a.IssuerId!=p.AuthorityId||Money(a.Amount)>package.Limit||await Db.Notices.AnyAsync(r=>r.Root==n.Root&&r.Revision>n.Revision))
            throw Error("id","Check the current verified notice, closed bidding period, scope, issuer, currency, decision date and package.");
        if(!await Db.ProjectVendors.AnyAsync(v=>v.ProjectId==project&&v.VendorId==a.VendorId&&v.AssociationStatus=="ACTIVE")||
           !await Db.Vendors.AnyAsync(v=>v.Id==a.VendorId&&v.Status=="ACTIVE"))throw Error("vendorId","Check contractor association.");
        foreach(var pin in await Db.TenderPins.Where(t=>t.TenderId==n.Id).Select(t=>t.Pin).ToListAsync())
            await PartyEligibility.Allocation(Db,project,a.VendorId,pin,n.Category);
        var live=ScopePolicy.Live(Db,now).Where(g=>g.ProjectId==project&&g.PartyId==p.AuthorityId&&!g.AuditOnly);
        if(p.ManagerId!=a.SignerId||!await live.AnyAsync(g=>g.Id==a.GrantId&&g.Revision==a.GrantVersion&&g.Duty=="MANAGER"&&g.UserId==a.SignerId)||
          a.OfficerId!=null&&!await live.AnyAsync(g=>g.Id==a.ApprovalId&&g.Revision==a.ApprovalVersion&&g.Duty=="TENDER"&&g.UserId==a.OfficerId))
            throw Error("grant","Signature authority no longer current.",403);
    }
    protected async Task<AwardRecord> Award(string id){
        var a=await Db.Awards.SingleOrDefaultAsync(a=>a.Id==id&&a.Status=="CONFIRMED"&&a.OfficerId!=null&&
            (Db.VendorKey==null?a.IssuerId==G.PartyId:a.VendorId==Db.VendorKey)&&Db.Notices.Any(n=>n.Id==a.TenderId&&n.ProjectId==Project))
            ??throw Error("awardId","Select a current independently confirmed award.",422);
        await Validate(await Db.Notices.SingleAsync(n=>n.Id==a.TenderId),a,Project);
        return a;
    }
    protected async Task CheckSigner(string? grant,int version,string duty,string? actor){
        if(!await ScopePolicy.Live(Db,DateTimeOffset.UtcNow).AnyAsync(g=>g.Id==grant&&g.Revision==version&&g.Duty==duty&&g.UserId==actor&&g.ProjectId==Project&&!g.AuditOnly))
            throw Error("grant","Earlier signing authority is no longer current. Request renewed review.",403);
    }
}
