using Microsoft.EntityFrameworkCore;

public record SpecialistScope(string Parent,string Child,string Buyer,string Work,string Extent,
    DateTimeOffset Start, DateTimeOffset End, decimal Amount,string? OrderId=null);
public record ApprovedOrder(string Party,string Buyer,string[] Work,string[] Extents,DateTimeOffset Start,DateTimeOffset End,decimal Limit);

public static class PartyEligibility
{
    // The caller must read the approved order and committed allocations under the command lock.
    public static string? Refusal(SpecialistScope x, ApprovedOrder? order,decimal committed)
    {
        if(x.Parent==x.Child) return "Circular delegation";
        if(order==null) return "Pending approved BR-06 order";
        if(order.Party!=x.Parent || order.Buyer!=x.Buyer) return "Parent or buyer outside order";
        if(!order.Work.Contains(x.Work) || !order.Extents.Contains(x.Extent)) return "Work or extent outside order";
        if(x.Start<x.End && x.Start>=order.Start && x.End<=order.End)
            return x.Amount>0 && decimal.Round(x.Amount,2)==x.Amount && committed>=0 && x.Amount<=order.Limit-committed ? null : "Cumulative order limit exceeded";
        return "Dates outside order";
    }
    public static async Task Allocation(InfraDb db,string project,string vendor,string pin,string work)
    {
        var now=DateTimeOffset.UtcNow;
        var q=await (from a in db.Qualifications join p in db.Parties on a.PartyId equals p.Id
            where p.Active && p.Kind=="PRIME" && p.VendorId==vendor && a.ProjectId==project &&
                a.Status=="VERIFIED" && a.ValidFrom<=now && now<a.ValidTo && a.RepresentationProof!=null &&
                a.VerifierId!=null && a.VerifierId!=a.RepresentativeId &&
                db.Users.Any(u=>u.Id==a.RepresentativeId && u.Status=="ACTIVE") &&
                db.Memberships.Any(m=>m.QualificationId==a.Id && m.UserId==a.RepresentativeId && m.AcceptedAt!=null && !m.Invalidated) &&
                !db.Cases.Any(c=>c.QualificationId==a.Id && c.ClosedAt==null)
            select a).SingleOrDefaultAsync();
        if(q==null || !q.Pins.Split(',').Contains(pin) || !q.Categories.Split(',').Contains(work))
            throw new ApiFailure("Check qualification, PIN, representative and work scope before allocating.",422,new{vendorId="Not eligible for this assignment"});
    }
    public static void Log(InfraDb db,Qualification q,string actor,string action,string reason,string? proposal=null)
    {
        q.Revision++;
        db.Decisions.Add(new(){QualificationId=q.Id,ActorId=actor,Action=action,Reason=reason,Revision=q.Revision,Proposal=proposal});
    }
    public static async Task Stop(InfraDb db,Qualification q,string actor,string status,string reason)
    {
        q.Status=status;
        var vendor=await db.Parties.Where(p=>p.Id==q.PartyId).Select(p=>p.VendorId).SingleAsync();
        foreach(var id in await db.WorkAssignments.Where(w=>w.ProjectId==q.ProjectId && w.VendorId==vendor &&
            w.Status!="CANCELLED" && w.Status!="COMPLETED" && !db.Cases.Any(c=>c.AssignmentId==w.Id && c.ClosedAt==null))
            .Select(w=>w.Id).ToListAsync())
            db.Cases.Add(new(){QualificationId=q.Id,AssignmentId=id,OwnerId=q.OfficerId});
        foreach(var m in await db.Memberships.Where(m=>m.QualificationId==q.Id && !m.Invalidated).ToListAsync()) m.Invalidated=true;
        Log(db,q,actor,status,reason);
    }
    public static async Task Expire(InfraDb db,DateTimeOffset now)
    {
        foreach(var q in await db.Qualifications.Where(q=>q.ValidTo<=now && q.Status!="SUSPENDED" && q.Status!="EXPIRED").ToListAsync())
            await Stop(db,q,q.OfficerId,"EXPIRED","Automatic expiry at qualification deadline");
    }
}
