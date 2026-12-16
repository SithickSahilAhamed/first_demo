using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;
using System.Globalization;
using System.Text.Json;

[Route("api/v1/orders")]
public sealed class OrdersController(InfraDb db,AuditService audit):OrderBoundController(db,audit)
{
    public record DraftInput(string SourceId,string VendorId,string PackageId,string AwardId,string SegmentId,int MapRevision,
        string Scope,string Code,DateOnly Start,DateOnly End,string Pricing,string Currency,string Reason,string? PreviousId=null,string? AssignmentId=null);
    public record Line(string Ref,string Description,string Unit,decimal Quantity,decimal Rate,string Currency,string Method,decimal? Tolerance,string ClauseId,string MilestoneId);
    public record PricingInput(string Id,Line[] Lines,string Reason);
    public record Stage(int Sequence,string Activity,string Views,string Check,string EngineerId,bool Conceal,string Correction,string MilestoneId,
        int? Predecessor=null,string? Method=null,decimal? Minimum=null,decimal? Maximum=null,string? Unit=null,string? Sampling=null,string? Lab=null,string? Witness=null,string? NotApplicable=null);
    public record QualityInput(string Id,Stage[] Stages,string Reason);
    public record OrderDecision(string Id,string Decision,string Reason,string[]? HoldIds=null);
    static readonly string[] Staff=["MANAGER","AUTHOR","ENGINEER","ISSUER","REVIEWER"];
    static decimal? Number(string? x)=>decimal.TryParse(x,NumberStyles.AllowDecimalPoint,CultureInfo.InvariantCulture,out var v)?v:null;
    static bool Precision(decimal n)=>n>=0&&n<10000000000000m&&decimal.Round(n,6)==n;
    IQueryable<AccessGrant> Engineers(string project,string party)=>ScopePolicy.Live(Db,DateTimeOffset.UtcNow)
        .Where(g=>g.ProjectId==project&&g.PartyId==party&&!g.AuditOnly&&g.Action=="REVIEW"&&g.Duty=="ENGINEER");
    [HttpGet]
    public async Task<Envelope> Read(string projectId){
        var vendor=Db.VendorKey!=null;
        if(!vendor)await ReadAccess(projectId,Staff);
        else if(!await Mine().AnyAsync(g=>g.ProjectId==projectId&&g.Action=="SUBMIT"))throw Error("projectId","Order unavailable.",404);
        var orders=Db.Orders.Where(w=>w.ProjectId==projectId&&(!vendor||w.IssuerId!=null));
        var ids=orders.Select(w=>w.Id);
        var terms=Db.Terms.Where(t=>t.ProjectId==projectId&&t.Status=="APPROVED"&&!vendor);
        var maps=Db.Extents.Where(m=>m.ProjectId==projectId&&m.AuthorityId==Db.PartyKey&&m.Status=="APPROVED"&&!vendor);
        var segments=Db.Segments.Where(s=>maps.Any(m=>m.Id==s.ExtentId)||orders.Any(w=>w.SegmentId==s.Id));
        return Envelope.Ok(new{
            changes=await (from i in Db.Set<DispatchItem>() join c in Db.Set<ScopeChange>() on i.Id equals c.ItemId
                where ids.Contains(i.OrderId!)&&Db.Executions.Any(e=>e.Id==i.Id) select new{i.OrderId,c.State,c.Revision,c.Extra}).ToListAsync(),
            orders=await orders.OrderByDescending(w=>w.CreatedAt).ToListAsync(),
            sources=await (from t in terms join a in Db.Awards on t.AwardId equals a.Id join p in Db.Packages on a.PackageId equals p.Id
                where a.Status=="CONFIRMED" select new{t.Id,t.Start,t.End,t.AwardId,t.VendorId,t.Edition,t.Digest,a.PackageId,a.Scope,a.Currency,a.Reference,a.Amount,p.Category}).ToListAsync(),
            clauses=await Db.Clauses.Where(c=>terms.Any(t=>t.Id==c.SourceId)).Select(c=>new{c.Id,c.SourceId,c.Title,c.Kind,c.Unit,c.Proposed,c.Method,c.Rate,c.Tolerance}).ToListAsync(),
            segments=await (from s in segments join m in Db.Extents on s.ExtentId equals m.Id select new{s.Id,s.Name,s.Start,s.End,m.ZoneId,m.Revision,m.Status}).ToListAsync(),
            stages=await Db.Stages.Where(s=>Db.Packages.Any(p=>p.ProjectId==projectId&&p.Id==s.PackageId&&p.Revision==s.Edition)).ToListAsync(),
            assignments=await Db.WorkAssignments.Where(a=>!vendor&&a.ProjectId==projectId&&a.Status=="ACCEPTED").Select(a=>new{a.Id,a.VendorId,a.WorkZoneId,a.AssignmentCode}).ToListAsync(),
            engineers=await Engineers(projectId,Db.PartyKey!).Select(g=>new{g.UserId,name=Db.Users.Where(u=>u.Id==g.UserId).Select(u=>u.FullName).First()}).ToListAsync(),
            lines=await Db.Boq.Where(l=>ids.Contains(l.OrderId)).ToListAsync(),
            plans=await Db.Plans.Where(l=>ids.Contains(l.OrderId)).OrderBy(l=>l.Sequence).ToListAsync(),
            links=await Db.OrderLinks.Where(l=>ids.Contains(l.OrderId)).ToListAsync(),
            approvals=await Db.PlanApprovals.Where(l=>ids.Contains(l.OrderId)).ToListAsync(),
            milestones=await Db.OrderMilestones.Where(l=>ids.Contains(l.OrderId)).ToListAsync(),
            replies=await Db.Replies.Where(l=>ids.Contains(l.OrderId)).OrderBy(l=>l.Edition).ToListAsync(),
            holds=await Db.TermHolds.Where(l=>ids.Contains(l.OrderId)).ToListAsync(),
            blocked="Officer must verify spatial release and permits. Engineer must verify pre-cover photographs and witness decisions. No start or payment authority."
        });
    }

    async Task<WorkOrder> Current(string id,params string[] states){
        var w=await Db.Orders.SingleOrDefaultAsync(o=>o.Id==id&&o.ProjectId==Project)??throw Error("id","Order unavailable.",404);
        Version(w.Revision);
        if(!states.Contains(w.Status))throw Error("revision","Reload the current order and decision.",409);
        return w;
    }
    async Task<Envelope> Save(WorkOrder w,string status,string reason){
        w.Status=status;w.Revision++;
        return await Finish(w,w.Revision-1,reason,w);
    }
    [HttpPost("draft")]
    public async Task<Envelope> Draft(DraftInput x){
        Duty("AUTHOR");
        var code=Text(x.Code,"code",64).ToUpperInvariant();
        var prior=await Db.Orders.Where(o=>o.ProjectId==Project&&o.Code==code).OrderByDescending(o=>o.Edition).FirstOrDefaultAsync();
        Version(prior?.Revision??0);
        if(prior?.Id!=x.PreviousId||prior!=null&&prior.AwardId!=x.AwardId||
            await Db.Orders.AnyAsync(o=>o.AwardId==x.AwardId&&o.Code!=code))throw Error("previousId","Use the latest order revision for this award.",409);
        var a=await Award(x.AwardId);
        var p=await Db.Packages.SingleAsync(p=>p.Id==a.PackageId);
        var seg=await Db.Segments.SingleOrDefaultAsync(s=>s.Id==x.SegmentId&&Db.Extents.Any(m=>m.Id==s.ExtentId&&m.ProjectId==Project))
            ??throw Error("segmentId","Segment unavailable.",404);
        var w=new WorkOrder{SourceId=x.SourceId,ProjectId=Project,AwardId=a.Id,BuyerId=G.PartyId,VendorId=x.VendorId,PackageId=x.PackageId,
            SegmentId=seg.Id,ExtentId=seg.ExtentId,MapRevision=x.MapRevision,Scope=x.Scope,Activity=p.Category,Code=code,AuthorId=Actor,
            Edition=(prior?.Edition??0)+1,PreviousId=prior?.Id,Start=x.Start,End=x.End,Pricing=x.Pricing,Currency=x.Currency,Status="DRAFT"};
        await ValidateOrder(w);
        if(prior!=null&&prior.IssuerId==null){prior.Status="REPLACED";prior.Revision++;}
        Db.Orders.Add(w);
        var linked=await Db.OrderLinks.Where(l=>l.OrderId==x.PreviousId).Select(l=>l.AssignmentId).ToListAsync();
        if(x.AssignmentId!=null&&!linked.Contains(x.AssignmentId))linked.Add(x.AssignmentId);
        foreach(var id in linked){
            if(!await Db.WorkAssignments.AnyAsync(z=>z.Id==id&&z.ProjectId==Project&&z.VendorId==x.VendorId&&z.WorkType==p.Category&&
                z.Status=="ACCEPTED"&&Db.Extents.Any(m=>m.Id==w.ExtentId&&m.ZoneId==z.WorkZoneId))||
                await Db.OrderLinks.AnyAsync(l=>l.AssignmentId==id&&Db.Orders.Any(o=>o.Id==l.OrderId&&o.Code!=code)))
                throw Error("assignmentId","Select an available matching vendor assignment.");
            Db.OrderLinks.Add(new(){OrderId=w.Id,AssignmentId=id});
        }
        return await Finish(w,0,x.Reason,w);
    }
    [HttpPost("boq")]
    public async Task<Envelope> Price(PricingInput x){
        Duty("AUTHOR");var w=await Current(x.Id,"DRAFT");
        if(w.AuthorId!=Actor)throw Error("actor","Only the author may price this draft.",403);
        var (a,p,s,t)=await ValidateOrder(w);
        var lines=new List<BoqLine>();
        var stages=await Db.Stages.Where(m=>m.PackageId==p.Id&&m.Edition==p.Revision).ToListAsync();
        var clauses=await Db.Clauses.Where(c=>c.SourceId==w.SourceId&&c.Kind=="BOQ"&&c.Status=="ACCEPTED").ToListAsync();
        if(x.Lines.Length is 0 or >200)throw Error("lines","Enter 1 to 200 priced lines.");
        foreach(var l in x.Lines){
            if(l==null)throw Error("lines","Provide each line.");
            var reference=Text(l.Ref,"ref",64).ToUpperInvariant();
            if(lines.Any(z=>z.Ref==reference))throw Error("ref","Use a unique line reference.");
            var c=clauses.SingleOrDefault(z=>z.Id==l.ClauseId);
            var method=(w.Pricing,l.Unit) switch{("MEASURED","m")=>"LENGTH",("MEASURED","m2")=>"AREA",("MEASURED","m3")=>"VOLUME",
                ("TIME","hour")=>"HOURS",("LUMP_SUM","lot") when l.Quantity==1=>"FIXED",_=>null};
            if(c==null||l.Description.Trim()!=c.Title||l.Unit!=c.Unit||method==null||method!=l.Method||w.Currency!="INR"||l.Currency!=w.Currency||
                !Precision(l.Quantity)||l.Quantity==0||l.Rate<0||l.Rate!=Number(c.Rate)||l.Tolerance==null||!Precision(l.Tolerance.Value)||
                l.Tolerance!=Number(c.Tolerance)||Number(c.Proposed) is not decimal limit||l.Quantity+lines.Where(z=>z.ClauseId==c.Id).Sum(z=>z.Quantity)>limit)
                throw Error("lines","Check sourced description, unit, pricing method, quantity, rate, currency and tolerance.");
            var amount=decimal.Round(l.Quantity*l.Rate,4,MidpointRounding.AwayFromZero);
            var stage=stages.SingleOrDefault(m=>m.Id==l.MilestoneId);
            if(stage==null||amount+lines.Where(z=>z.MilestoneId==l.MilestoneId).Sum(z=>z.Amount)>stage.Amount)
                throw Error("milestoneId","Select a funded stage with sufficient value.");
            lines.Add(new(){OrderId=w.Id,Ref=reference,Description=c.Title,Unit=l.Unit,Quantity=l.Quantity,Rate=l.Rate,Currency=l.Currency,
                Method=l.Method,Tolerance=l.Tolerance.Value,ClauseId=c.Id,MilestoneId=l.MilestoneId,Amount=amount});
        }
        w.Total=lines.Sum(l=>l.Amount);
        var length=lines.Where(z=>z.Unit=="m").Sum(z=>z.Quantity);
        if(w.Total>a.Amount||w.Total<=0||length>s.End-s.Start||length>0&&(!p.Measure.EndsWith(" m")||Number(p.Measure[..^2]) is not decimal permitted||length>permitted))
            throw Error("total","Check segment length, package quantity and award ceiling.");
        Db.Boq.AddRange(lines);
        return await Save(w,"PRICED",x.Reason);
    }

    [HttpPost("plan")]
    public async Task<Envelope> Plan(QualityInput x){
        Duty("AUTHOR");var w=await Current(x.Id,"PRICED");
        if(w.AuthorId!=Actor)throw Error("actor","Only the author may prepare this draft.",403);
        var (_,_,_,t)=await ValidateOrder(w);
        var density=await Db.Clauses.SingleOrDefaultAsync(c=>c.SourceId==t.Id&&c.Kind=="DENSITY"&&c.Status=="ACCEPTED");
        var milestones=await Db.Boq.Where(l=>l.OrderId==w.Id).Select(l=>l.MilestoneId).Distinct().ToArrayAsync();
        if(x.Stages.Length is 0 or >100||x.Stages.Any(s=>s==null)||x.Stages.Select(s=>s.EngineerId).Distinct().Count()!=1||
            milestones.Except(x.Stages.Select(s=>s.MilestoneId)).Any())throw Error("stages",Missing);
        int i=0;
        foreach(var s in x.Stages){
            var views=s.Views.Split(',',StringSplitOptions.TrimEntries);
            if(s.Sequence!=++i||s.Predecessor!=(i==1?(int?)null:i-1)||!milestones.Contains(s.MilestoneId)||
                !new[]{"BEFORE","DURING","AFTER"}.All(views.Contains)||s.Conceal&&!views.Contains("OPEN_TRENCH")||
                w.Activity=="TRENCHING"&&i==1&&!s.Conceal)
                throw Error("stages","Order stages, link predecessor and milestone, and include mandatory views before concealment.");
            if(s.EngineerId==Actor||s.EngineerId==t.AuthorId||s.EngineerId==t.ReviewerId||!await Engineers(Project,w.BuyerId).AnyAsync(g=>g.UserId==s.EngineerId))
                throw Error("engineerId",Missing);
            if(s.Check=="NA"&&density==null)Text(s.NotApplicable,"notApplicable");
            else if(density==null||s.Check!="DENSITY"||string.IsNullOrWhiteSpace(s.Method)||s.Method!=density.Method||
                s.Minimum is not decimal min||s.Maximum is not decimal max||!Precision(min)||!Precision(max)||max>100||min<=0||min>max||
                min!=Number(density.Proposed)||s.Unit!="%"||new[]{s.Sampling,s.Lab,s.Witness}.Any(string.IsNullOrWhiteSpace))
                throw Error("test",Missing);
            Db.Plans.Add(new(){OrderId=w.Id,Sequence=i,Activity=Text(s.Activity,"activity"),Views=s.Views,Check=s.Check,Method=s.Method,
                Minimum=s.Minimum,Maximum=s.Maximum,Unit=s.Unit,Sampling=s.Sampling,Lab=s.Lab,Witness=s.Witness,EngineerId=s.EngineerId,
                Predecessor=s.Predecessor,Conceal=s.Conceal,Correction=Text(s.Correction,"correction"),MilestoneId=s.MilestoneId,NotApplicable=s.NotApplicable});
        }
        return await Save(w,"REVIEW",x.Reason);
    }
    async Task Reconfirm(WorkOrder w,OrderDecision x,string owner){
        var items=await Db.TermHolds.Where(h=>h.Owner==owner&&h.ConfirmedBy==null&&Db.Orders.Any(o=>o.Id==h.OrderId&&o.AwardId==w.AwardId&&o.Edition<w.Edition)).ToListAsync();
        if(!items.Select(h=>h.Id).ToHashSet().SetEquals(x.HoldIds??[]))throw Error("holdIds","Review and explicitly reconfirm each affected item.",409);
        foreach(var h in items){h.ConfirmedBy=Actor;h.Reason=Text(x.Reason,"reason");h.Revision++;}
    }
    [HttpPost("approve")]
    public async Task<Envelope> Approve(OrderDecision x){
        Duty("ENGINEER");var w=await Current(x.Id,"REVIEW");
        var (_,_,_,t)=await ValidateOrder(w);
        if(w.AuthorId==Actor||t.AuthorId==Actor||t.ReviewerId==Actor||await Db.Plans.AnyAsync(p=>p.OrderId==w.Id&&p.EngineerId!=Actor))
            throw Error("actor","The designated independent engineer must sign.",403);
        if(x.Decision is not ("APPROVE" or "RETURN" or "REJECT"))throw Error("decision","Select a plan decision.");
        var approval=new PlanApproval{OrderId=w.Id,EngineerId=Actor,GrantId=G.Id,GrantVersion=G.Revision,Digest=await Digest(w),
            Reason=Text(x.Reason,"reason"),Decision=x.Decision};
        Db.PlanApprovals.Add(approval);
        if(x.Decision=="APPROVE"){
            await Reconfirm(w,x,"ENGINEER");
            foreach(var id in await Db.Plans.Where(s=>s.OrderId==w.Id).Select(s=>s.MilestoneId).Distinct().ToListAsync())
                Db.OrderMilestones.Add(new(){OrderId=w.Id,MilestoneId=id,ApprovalId=approval.Id});
        }
        return await Save(w,x.Decision=="APPROVE"?"APPROVED":"REJECTED",x.Reason);
    }
    [HttpPost("issue")]
    public async Task<Envelope> Issue(OrderDecision x){
        Duty("ISSUER");var w=await Current(x.Id,"APPROVED");
        var (_,p,_,t)=await ValidateOrder(w);
        var sign=await Signed(w);
        if(new[]{sign.EngineerId,w.AuthorId,t.AuthorId,t.ReviewerId}.Contains(Actor))throw Error("actor","Independent issuing officer required.",403);
        if(x.Decision!="ISSUE")throw Error("decision","Confirm issue.");
        await Reconfirm(w,x,"ISSUER");
        var old=await Db.Orders.SingleOrDefaultAsync(o=>o.AwardId==w.AwardId&&o.IssuerId!=null&&o.Status!="REPLACED");
        var delta=w.Total-(old?.Total??0);
        if(old!=null){old.Status="REPLACED";old.Revision++;w.CommitmentId=old.CommitmentId;}
        if(delta!=0){
            var funding=await Active();
            var posted=Db.Journal.Where(j=>j.ProjectId==Project&&j.Status=="POSTED");
            if(delta+await posted.SumAsync(j=>j.Amount)>funding.Approved||delta+await posted.Where(j=>j.PackageId==p.Id).SumAsync(j=>j.Amount)>p.Limit)
                throw Error("total","Insufficient remaining sanction.");
            var j=new BudgetEntry{ProjectId=Project,PackageId=p.Id,ActorId=Actor,Source="WO/"+w.Id,AdjustmentOf=delta<0?old!.CommitmentId:null,
                Status="POSTED",Reason=Text(x.Reason,"reason"),Amount=delta,FundingRevision=funding.Revision};
            Db.Journal.Add(j);w.CommitmentId=j.Id;
        }
        w.GrantId=G.Id;w.GrantVersion=G.Revision;w.IssuerId=Actor;
        w.Snapshot=JsonSerializer.Serialize(new{sign.Digest,source=t.Digest,t.DrawingDigest,sign.EngineerId,w.IssuerId,w.GrantVersion,issued=DateTimeOffset.UtcNow});
        return await Save(w,"ISSUED",x.Reason);
    }
    async Task CanReply(WorkOrder w,bool vendor){
        var (_,_,_,t)=await ValidateOrder(w);
        var sign=await Signed(w);
        await CheckSigner(w.GrantId,w.GrantVersion,"ISSUER",w.IssuerId);
        if(!vendor)return;
        var now=DateTimeOffset.UtcNow;
        if(G.Action!="SUBMIT"||w.VendorId!=Db.VendorKey||new[]{sign.EngineerId,t.ReviewerId,w.AuthorId,t.AuthorId,w.IssuerId}.Contains(Actor)||
            !await Db.Qualifications.AnyAsync(q=>q.ProjectId==Project&&q.PartyId==G.PartyId&&q.Status=="VERIFIED"&&q.ValidFrom<=now&&q.ValidTo>now&&
                q.RepresentativeId==Actor&&q.RepresentationProof!=null&&Db.Memberships.Any(m=>m.QualificationId==q.Id&&m.UserId==Actor&&m.AcceptedAt!=null&&!m.Invalidated)))
            throw Error("actor","Active assigned representative required.",403);
    }
    Task<Envelope> Reply(WorkOrder w,OrderDecision x,string state){
        Db.Replies.Add(new(){OrderId=w.Id,GrantId=G.Id,GrantVersion=G.Revision,ActorId=Actor,Decision=x.Decision,Reason=Text(x.Reason,"reason"),Edition=w.Revision+1});
        return Save(w,state,x.Reason);
    }
    [HttpPost("respond")]
    public async Task<Envelope> Respond(OrderDecision x){
        if(Db.VendorKey==null)throw Error("actor","Assigned representative required.",403);
        var w=await Current(x.Id,"ISSUED");await CanReply(w,true);
        if(x.Decision is not ("CLARIFY" or "ACCEPT"))throw Error("decision","Accept or request clarification.");
        if(x.Decision=="ACCEPT")await Reconfirm(w,x,"VENDOR");
        return await Reply(w,x,x.Decision=="ACCEPT"?"ACCEPTED":"CLARIFICATION");
    }
    [HttpPost("answer")]
    public async Task<Envelope> Answer(OrderDecision x){
        Duty("ISSUER");var w=await Current(x.Id,"CLARIFICATION");await CanReply(w,false);
        if(x.Decision!="ANSWER"||Actor!=w.IssuerId)throw Error("decision","Original issuer must answer. Changes require a new revision.");
        return await Reply(w,x,"ISSUED");
    }
    [HttpPost("field")]
    public async Task<Envelope> Field(OrderDecision x){
        var w=await Current(x.Id,"ACCEPTED");
        if(Db.VendorKey==null)Duty("ENGINEER");
        await CanReply(w,Db.VendorKey!=null);
        if(x.Decision=="CONCEAL")throw Error("proof","Engineer must verify the open-trench photograph and witness decision before concealment. Spatial release and permits remain pending.");
        var last=await Db.Replies.Where(r=>r.OrderId==w.Id).OrderByDescending(r=>r.Edition).FirstAsync();
        if(x.Decision=="CORRECT"&&Actor==(await Signed(w)).EngineerId||x.Decision=="RESUBMIT"&&Db.VendorKey!=null&&last.Decision=="CORRECT")
            return await Reply(w,x,w.Status);
        throw Error("decision","Engineer must record a correction before vendor resubmission.");
    }
}
