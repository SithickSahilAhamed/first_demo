using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;
using System.Globalization;

[Route("api/v1/packages")]
public sealed class PackagesController(InfraDb db,AuditService audit):ControlledController(db,audit)
{
    static readonly HashSet<string> Currencies=CultureInfo.GetCultures(CultureTypes.SpecificCultures)
        .Select(c=>{try{return new RegionInfo(c.Name).ISOCurrencySymbol;}catch{return "";}}).Where(x=>x.Length==3&&x!="XXX").ToHashSet();
    [HttpGet("access")]
    public async Task<Envelope> Access()=>Envelope.Ok(await (from g in Mine() join p in Db.Projects on g.ProjectId equals p.Id
        select new{grantId=g.Id,g.ProjectId,g.Duty,g.PartyId,p.ProjectName,p.ProjectType,p.PrimaryPincode,p.ProjectManagerId,
        reviewRequired=!Db.Programmes.Any(a=>a.ProjectId==p.Id && a.Status=="ACTIVE")}).ToListAsync());
    static string Stamp(WorkAssignmentsRow w)=>IdentityService.Hash($"{w.Id}|{w.Status}|{w.UpdatedAt?.UtcTicks}|{w.VendorId}");
    IQueryable<WorkAssignmentsRow> Open(string project)=>Db.WorkAssignments.Where(a=>a.ProjectId==project&&a.Status!="CANCELLED"&&a.Status!="COMPLETED");
    [HttpGet]
    public async Task<Envelope> Read(string projectId){
        await ReadAccess(projectId,"MANAGER","SPONSOR");
        var p=await Db.Programmes.SingleOrDefaultAsync(a=>a.ProjectId==projectId);
        var corridor=p==null?null:await Db.Corridors.SingleAsync(c=>c.Id==p.CorridorId);
        var journal=await Db.Journal.Where(j=>j.ProjectId==projectId).OrderByDescending(j=>j.CreatedAt).ToListAsync();
        var committed=journal.Where(j=>j.Status=="POSTED").Sum(j=>j.Amount);
        var packages=await Db.Packages.Where(a=>a.ProjectId==projectId).Select(a=>new{package=a,
            stages=Db.Stages.Where(s=>s.PackageId==a.Id&&s.Edition==a.Revision).ToArray(),
            dependencies=Db.Links.Where(s=>s.PackageId==a.Id&&s.Edition==a.Revision).Select(s=>s.PredecessorId).ToArray()}).ToListAsync();
        var work=await Open(projectId).ToListAsync();
        return Envelope.Ok(new{programme=p,corridor,packages,journal,reviewRequired=p==null,
            approved=p?.Approved,committed,available=p?.Approved-committed,certified="Unavailable",paid="Unavailable",retained="Unavailable",
            obligations=work.Select(w=>new{w.Id,w.AssignmentCode,w.Status,version=Stamp(w)}),
            transfers=await Db.Transfers.Where(x=>Db.WorkAssignments.Any(w=>w.Id==x.AssignmentId&&w.ProjectId==projectId)).ToListAsync(),
            history=await Db.Receipts.Where(r=>r.ProjectId==projectId&&r.Kind.StartsWith("Packages.")).OrderByDescending(r=>r.CreatedAt).ToListAsync()});
    }
    public record Funding(string? Corridor,string? PartnerId,string? Objective,string? Sanction,string? Currency,decimal Amount,DateOnly Start,DateOnly End,bool Submit=false);
    [HttpPost("sanction")]
    public async Task<Envelope> Sanction(Funding x){
        Duty("MANAGER");
        var project=await Db.Projects.SingleAsync(a=>a.Id==Project);
        if(project.ProjectManagerId!=Actor) throw Error("manager","Responsible manager required.",403);
        var p=await Db.Programmes.SingleOrDefaultAsync(a=>a.ProjectId==Project);
        int before=p?.Revision??0;Version(before);
        if(p!=null&&p.Status is not ("DRAFT" or "RETURNED" or "REJECTED"))throw Error("status","Only drafts or returned submissions can be edited.",409);
        var code=string.IsNullOrWhiteSpace(x.Corridor)?"DRAFT-"+Project:Text(x.Corridor,"corridor",90).ToUpperInvariant();
        var corridor=await Db.Corridors.SingleOrDefaultAsync(c=>c.Code==code);
        if(x.Submit){
            Pin(project.PrimaryPincode);Text(x.Objective,"objective");Text(x.Sanction,"sanction");Text(x.Corridor,"corridor");
            if(code.StartsWith("DRAFT-") || x.Start==default || x.End<=x.Start || x.Start<project.StartDate || x.End>project.TargetEndDate) throw Error("dates","Use ordered dates inside the project period.");
            if(!Currencies.Contains(x.Currency??"") || x.Currency!="INR") throw Error("currency","This funding ledger accepts INR only.");
            Money(x.Amount);
        }
        if(x.Amount<0||x.Amount>0&&Money(x.Amount)!=x.Amount)throw Error("amount","Review proposed funding.");
        if(corridor==null){
            if(x.PartnerId!=null && !await Db.Parties.AnyAsync(a=>a.Id==x.PartnerId&&a.Active&&a.VendorId==null&&a.Id!=G.PartyId))
                throw Error("partnerId","Check the participating authority.");
            corridor=new(){Code=code,AuthorityId=G.PartyId,PartnerId=x.PartnerId,Start=x.Start,End=x.End};
            Db.Corridors.Add(corridor);
        }else{
            if(corridor.AuthorityId!=G.PartyId && (corridor.PartnerId!=G.PartyId ||
                !await Db.Programmes.IgnoreQueryFilters().AnyAsync(a=>a.CorridorId==corridor.Id && a.AuthorityId==corridor.AuthorityId && (a.Status=="ACTIVE"||a.Status=="SANCTIONED"))))
                throw Error("corridor","Coordination reference unavailable.",404);
            if(corridor.AuthorityId==G.PartyId && p?.CorridorId==corridor.Id && p.Approved==0){
                corridor.Start=x.Start;corridor.End=x.End;corridor.Revision++;
            }else if(x.Start<corridor.Start || x.End>corridor.End)throw Error("dates","Outside approved corridor dates.");
        }
        if(p==null){p=new(){AuthorityId=G.PartyId,ManagerId=Actor,ProjectId=Project};Db.Programmes.Add(p);}
        else p.Revision++;
        p.CorridorId=corridor.Id;p.Objective=x.Objective?.Trim()??"";p.Sanction=x.Sanction?.Trim()??"";p.Currency=x.Currency??"";
        p.Proposed=x.Amount;p.Start=x.Start;p.End=x.End;p.Status=x.Submit?"SUBMITTED":"DRAFT";
        return await Finish(p,before,"Programme "+p.Status,p);
    }
    public record Decision(string DecisionType,string Reason,string? Currency=null,decimal Amount=0,string? Sanction=null);
    async Task<Programme> Current(){
        var p=await Db.Programmes.SingleOrDefaultAsync(a=>a.ProjectId==Project)??throw Error("project","Submit a programme first.",404);
        Version(p.Revision);return p;
    }
    [HttpPost("approve")]
    public async Task<Envelope> Approve(Decision x){
        var p=await Current();
        if(x.DecisionType=="ACTIVATE"){
            Duty("MANAGER");if(p.Status!="SANCTIONED"||Actor!=p.ManagerId)throw Error("status","Sanction required.");p.Status="ACTIVE";(await Db.Projects.SingleAsync(z=>z.Id==Project)).Status="ACTIVE";
        }else{
            Duty("SPONSOR");
            if(p.ManagerId==Actor)throw Error("actor","Independent funding owner required.",403);
            if(x.DecisionType=="INCREASE" && p.Status=="ACTIVE"){
                if(Money(x.Amount)<=p.Approved||x.Currency!=p.Currency||Text(x.Sanction,"sanction")==p.Sanction)throw Error("amount","Provide a higher ceiling and a new sanction in the same currency.");
                p.Approved=x.Amount;p.Sanction=x.Sanction!.Trim();p.SponsorId=Actor;
            }else if(p.Status=="SUBMITTED" && x.DecisionType is "RETURN" or "REJECT")p.Status=x.DecisionType=="RETURN"?"RETURNED":"REJECTED";
            else if(p.Status=="SUBMITTED"&&x.DecisionType=="APPROVE"&&x.Currency==p.Currency&&x.Sanction==p.Sanction&&x.Amount==p.Proposed){
                p.SponsorId=Actor;p.Approved=p.Proposed;p.Status="SANCTIONED";
            }else throw Error("sanction","Review the submitted reference, amount, currency and state.");
            if(p.Approved>0){
                var project=await Db.Projects.SingleAsync(a=>a.Id==Project);
                if(p.Approved>=10000000000000m||decimal.Round(p.Approved,2)!=p.Approved)
                    throw Error("amount","The project budget requires a positive amount below 10 trillion with up to two decimal places.");
                project.Budget=p.Approved;
            }
        }
        p.Revision++;return await Finish(p,p.Revision-1,x.Reason,p);
    }
    public record Stage(string Activity,string Measure,DateOnly Due,decimal Amount);
    public record SplitInput(string Code,string OwnerId,string Category,string Measure,DateOnly Start,DateOnly End,decimal Amount,Stage[] Stages,string[] Dependencies,string? Id=null);
    [HttpPost("split")]
    public async Task<Envelope> Split(SplitInput x){
        Duty("MANAGER");var p=await Active();
        if(x.OwnerId!=p.ManagerId||Actor!=p.ManagerId) throw Error("ownerId","Assign the authorised programme manager.");
        var code=Text(x.Code,"code",80).ToUpperInvariant();
        if(await Db.Packages.AnyAsync(a=>a.ProjectId==Project&&a.Code==code&&a.Id!=x.Id))throw Error("code","Package reference already used.",409);
        var a=x.Id==null?new ProjectPackage{ProjectId=Project,CorridorId=p.CorridorId}:await Package(x.Id);
        int before=x.Id==null?0:a.Revision;Version(before);
        if(x.Start<p.Start||x.End<x.Start||x.End>p.End)throw Error("dates","Keep package dates inside the programme.");
        if(Money(x.Amount)>p.Approved || x.Amount<await Db.Journal.Where(j=>j.PackageId==a.Id&&j.Status=="POSTED").SumAsync(j=>j.Amount))
            throw Error("amount","Package ceiling must cover posted commitments within sanctioned funding.");
        if(x.Stages.Length==0 || x.Stages.Sum(s=>s.Amount)!=x.Amount ||
            x.Stages.Select(s=>Text(s.Activity,"activity",100).ToUpperInvariant()).Distinct().Count()!=x.Stages.Length)
            throw Error("stages","Use unique activities with amounts totalling the package.");
        if(x.Dependencies.Distinct().Count()!=x.Dependencies.Length || x.Dependencies.Contains(a.Id) ||
            await Db.Packages.CountAsync(z=>z.ProjectId==Project&&x.Dependencies.Contains(z.Id)&&z.End<x.Start)!=x.Dependencies.Length ||
            await Db.Links.AnyAsync(l=>l.PredecessorId==a.Id&&Db.Packages.Any(z=>z.Id==l.PackageId&&z.Revision==l.Edition&&z.Start<=x.End)))
            throw Error("dependencies","Use distinct earlier packages in the same project.");
        if(x.Id==null)Db.Packages.Add(a);else a.Revision++;
        a.Code=code;a.OwnerId=x.OwnerId;a.Start=x.Start;a.End=x.End;a.Measure=Text(x.Measure,"measure");a.Limit=x.Amount;a.Category=Text(x.Category,"category").ToUpperInvariant();
        foreach(var s in x.Stages){
            if(s.Due<x.Start||s.Due>x.End)throw Error("due","Milestone must fall inside the package.");
            Db.Stages.Add(new(){PackageId=a.Id,Edition=a.Revision,Activity=s.Activity.Trim(),Measure=Text(s.Measure,"measure"),Due=s.Due,Amount=Money(s.Amount)});
        }
        foreach(var id in x.Dependencies)Db.Links.Add(new(){PackageId=a.Id,Edition=a.Revision,PredecessorId=id});
        return await Finish(a,before,"Package schedule saved",a,new{package=a,schedule=x});
    }
    async Task<ProjectPackage> Package(string id)=>await Db.Packages.SingleOrDefaultAsync(a=>a.Id==id&&a.ProjectId==Project)??throw Error("packageId","Package unavailable.",404);

    public record Movement(string PackageId,string Source,decimal Amount,string Reason,string? AdjustmentOf=null);
    async Task<decimal> Excess(Programme p,ProjectPackage a,decimal amount){
        var posted=Db.Journal.Where(j=>j.ProjectId==Project&&j.Status=="POSTED");
        return Math.Max(0,amount-Math.Min(p.Approved-await posted.SumAsync(j=>j.Amount),
            a.Limit-await posted.Where(j=>j.PackageId==a.Id).SumAsync(j=>j.Amount)));
    }
    [HttpPost("commit")]
    public async Task<Envelope> Commit(Movement x){
        Duty("MANAGER");var p=await Active();var a=await Package(x.PackageId);Version(a.Revision);
        var source=Text(x.Source,"source",96);
        if(await Db.Journal.AnyAsync(j=>j.ProjectId==Project&&j.Source==source))throw Error("source","Source already recorded.",409);
        var amount=Money(x.Amount);
        if(x.AdjustmentOf!=null){
            var original=await Db.Journal.SingleOrDefaultAsync(j=>j.PackageId==a.Id&&j.Id==x.AdjustmentOf&&j.Status=="POSTED"&&j.Amount>0);
            if(original==null || original.Source.StartsWith("WO/") || amount>original.Amount+await Db.Journal.Where(j=>j.AdjustmentOf==x.AdjustmentOf).SumAsync(j=>j.Amount))
                throw Error("adjustmentOf","Choose a posted source with enough outstanding commitment.");
            amount=-amount;
        }
        var excess=await Excess(p,a,amount);
        var j=new BudgetEntry{ProjectId=Project,PackageId=a.Id,ActorId=Actor,Source=source,AdjustmentOf=x.AdjustmentOf,
            Status=excess==0?"POSTED":"HELD",Reason=Text(x.Reason,"reason"),Amount=amount,Excess=excess,FundingRevision=p.Revision};
        Db.Journal.Add(j);
        return await Finish(j,0,x.Reason,new{entry=j,p.SponsorId,message=excess==0?"Posted":"This commitment exceeds the available sanction. Send it to the budget owner."});
    }
    public record ReviewInput(string Id,string DecisionType,string Reason);
    [HttpPost("review")]
    public async Task<Envelope> Review(ReviewInput x){
        Duty("SPONSOR");var p=await Active();
        var j=await Db.Journal.SingleOrDefaultAsync(j=>j.ProjectId==Project&&j.Id==x.Id)??throw Error("id","Entry unavailable.",404);
        Version(j.Revision);
        if(Actor!=p.SponsorId || Actor==j.ActorId)throw Error("actor","Independent budget owner required.",403);
        if(j.Status!="HELD")throw Error("id","Only held entries can be decided.",409);
        if(x.DecisionType=="POST"){
            if(p.Revision<=j.FundingRevision||await Excess(p,await Package(j.PackageId),j.Amount)>0)
                throw Error("amount","Increase the approved funding and check the package ceiling first.");
            j.Status="POSTED";
        }else if(x.DecisionType=="REJECT")j.Status="REJECTED";
        else throw Error("decisionType","Select POST or REJECT.");
        j.Revision++;return await Finish(j,j.Revision-1,x.Reason,j);
    }
    public record TransferInput(string AssignmentId,string ReceiverId,string Scope,string SourceVersion,DateTimeOffset EffectiveAt,string Reason);
    async Task<bool> Receiver(Programme p,string id)=>id!=p.AuthorityId&&await Db.Parties.AnyAsync(a=>a.Id==id&&a.Active&&a.VendorId==null&&
        Db.Corridors.Any(c=>c.Id==p.CorridorId&&(c.PartnerId==id||c.AuthorityId==id))&&
        Db.Programmes.IgnoreQueryFilters().Any(f=>f.CorridorId==p.CorridorId&&f.AuthorityId==id&&f.Status=="ACTIVE"));
    [HttpPost("transfer")]
    public async Task<Envelope> Transfer(TransferInput x){
        Duty("SPONSOR");var p=await Current();
        var w=await Open(Project).SingleOrDefaultAsync(w=>w.Id==x.AssignmentId)??throw Error("assignmentId","Obligation unavailable.",404);
        if(p.SponsorId!=Actor||p.Status is not ("ACTIVE" or "CANCELLATION_PENDING") || !await Receiver(p,x.ReceiverId) ||
           Stamp(w)!=x.SourceVersion||x.Scope!=w.AssignmentCode||x.EffectiveAt>DateTimeOffset.UtcNow||x.EffectiveAt<w.CreatedAt||x.EffectiveAt<p.CreatedAt)
            throw Error("scope","Check partner, exact work code, current source version and effective time.");
        var transfer=new ObligationTransfer{AssignmentId=w.Id,SignerId=Actor,ReceiverId=x.ReceiverId,Scope=x.Scope,EffectiveAt=x.EffectiveAt,SourceVersion=x.SourceVersion};
        Db.Transfers.Add(transfer);
        return await Finish(transfer,0,x.Reason,transfer);
    }
    [HttpPost("archive")]
    public async Task<Envelope> Archive(Decision x){
        Duty("SPONSOR");var p=await Current();
        if(Actor!=p.SponsorId||p.Status is not ("ACTIVE" or "CANCELLATION_PENDING" or "CLOSED"))throw Error("status","Current funding owner and live programme required.");
        if(x.DecisionType=="CANCEL"&&p.Status=="ACTIVE"){p.Cancellation=Text(x.Reason,"reason");p.Status="CANCELLATION_PENDING";}
        else if(x.DecisionType is "CLOSE" or "ARCHIVE"){
            foreach(var w in await Open(Project).ToListAsync()){
                var stamp=Stamp(w);
                var signed=await Db.Transfers.SingleOrDefaultAsync(t=>t.AssignmentId==w.Id&&t.SourceVersion==stamp&&t.Scope==w.AssignmentCode&&t.EffectiveAt<=DateTimeOffset.UtcNow);
                if(signed==null||!await Receiver(p,signed.ReceiverId))throw Error("assignmentId","Close or sign a transfer for every open obligation.");
            }
            p.Status=x.DecisionType=="ARCHIVE"?"ARCHIVED":"CLOSED";
            (await Db.Projects.SingleAsync(z=>z.Id==Project)).Status=p.Cancellation!=null?"CANCELLED":"COMPLETED";
        }else throw Error("decisionType","Select a valid closure decision.");
        p.Revision++;return await Finish(p,p.Revision-1,x.Reason,p);
    }
}
