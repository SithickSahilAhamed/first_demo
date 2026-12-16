using Microsoft.EntityFrameworkCore;
using System.Text.Json;

public abstract class OrderBoundController(InfraDb context,AuditService writer):ControlledController(context,writer)
{
    protected const string Missing="The quality plan is incomplete. Define the missing test before mobilisation.";
    protected async Task<(AwardRecord award,ProjectPackage package,ExtentSegment segment,TermSource terms)> ValidateOrder(WorkOrder w){
        var a=await Award(w.AwardId);
        var t=await Db.Terms.SingleOrDefaultAsync(t=>t.Id==w.SourceId&&t.AwardId==a.Id&&t.Status=="APPROVED"&&t.ProjectId==Project)
            ??throw Error("sourceId","Select the current approved agreement.");
        await CheckSigner(t.ApprovalGrant,t.ApprovalVersion,"REVIEWER",t.ReviewerId);
        var p=await Db.Packages.IgnoreQueryFilters().SingleAsync(p=>p.Id==a.PackageId&&p.ProjectId==Project);
        var today=DateOnly.FromDateTime(DateTime.UtcNow);
        if(w.AuthorId==t.ReviewerId)throw Error("actor","The reviewer cannot author the order.",403);
        if(w.VendorId!=a.VendorId||w.PackageId!=a.PackageId||w.Scope!=a.Scope||w.BuyerId!=a.IssuerId||w.Currency!=a.Currency||
            w.Activity!=p.Category||w.Pricing is not ("MEASURED" or "TIME" or "LUMP_SUM")||w.Total>a.Amount||
            w.Start<t.Start||w.End>t.End||w.Start>w.End||w.End<today)
            throw Error("order","Check winner, owner, package, scope, currency, pricing, amount and dates.");
        var map=await Db.Extents.SingleOrDefaultAsync(m=>m.Id==w.ExtentId&&m.ProjectId==Project&&m.AuthorityId==a.IssuerId&&
            m.CorridorId==p.CorridorId&&m.Status=="APPROVED"&&m.Revision==w.MapRevision)??throw Error("mapRevision","Select an approved current boundary.");
        var pins=map.Pins.Split(',');
        var published=await Db.TenderPins.Where(x=>x.TenderId==a.TenderId).Select(x=>x.Pin).ToArrayAsync();
        if(pins.Except(published).Any())throw Error("segmentId","Check tender PIN.");
        var signatures=await Db.Signatures.Where(s=>s.ExtentId==map.Id&&s.Decision=="APPROVE").ToListAsync();
        if(!signatures.Any(s=>s.Duty=="UTILITY")||!signatures.Any(s=>s.Duty=="ROAD"))throw Error("mapRevision","Renew both map signatures.");
        foreach(var sign in signatures)
            await CheckSigner(sign.GrantId,sign.GrantVersion,sign.Duty,sign.ActorId);
        var segment=await Db.Segments.SingleAsync(s=>s.Id==w.SegmentId&&s.ExtentId==map.Id);
        if(await Db.OrderLinks.AnyAsync(l=>l.OrderId==w.Id&&!Db.WorkAssignments.Any(x=>x.Id==l.AssignmentId&&x.ProjectId==Project&&x.VendorId==w.VendorId&&
            x.WorkZoneId==map.ZoneId&&x.WorkType==w.Activity&&x.Status=="ACCEPTED")))throw Error("assignmentId","Revalidate linked assignments.");
        return(a,p,segment,t);
    }
    protected async Task<string> Digest(WorkOrder w){
        var lines=await Db.Boq.Where(l=>l.OrderId==w.Id).OrderBy(l=>l.Ref).ToArrayAsync();
        var plans=await Db.Plans.Where(p=>p.OrderId==w.Id).OrderBy(p=>p.Sequence).ToArrayAsync();
        if(lines.Length==0||plans.Length==0||lines.Sum(l=>l.Amount)!=w.Total)throw Error("stages",Missing);
        return IdentityService.Hash(JsonSerializer.Serialize(new{w.Id,w.Code,w.Edition,w.PreviousId,w.ProjectId,w.VendorId,w.BuyerId,w.PackageId,w.SegmentId,
            w.MapRevision,w.AwardId,w.SourceId,w.Scope,w.Activity,w.Start,w.End,w.Pricing,w.Currency,w.Total,lines,plans}));
    }
    protected async Task<PlanApproval> Signed(WorkOrder w){
        var sign=await Db.PlanApprovals.SingleOrDefaultAsync(s=>s.OrderId==w.Id&&s.Decision=="APPROVE");
        if(sign==null||sign.Digest!=await Digest(w))throw Error("plan",Missing);
        await CheckSigner(sign.GrantId,sign.GrantVersion,"ENGINEER",sign.EngineerId);
        return sign;
    }
}
