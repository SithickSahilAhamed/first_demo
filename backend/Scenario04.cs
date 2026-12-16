using Microsoft.EntityFrameworkCore;
using System.Text.Json;

internal static partial class QaFixture
{
    // Bootstrap.Target has already verified instance, database and fixture marker.
    public static async Task OrderEvidence(InfraDb db){
        var key=Environment.GetEnvironmentVariable("S03_RUN")??"";
        if(!System.Text.RegularExpressions.Regex.IsMatch(key,"^q[0-9a-f]{8}$")||
            !await db.SystemMetadata.AnyAsync(a=>a.Key=="S01-v1"&&a.Value=="QA"))throw new InvalidOperationException();
        var project=key+"a";
        var sources=await db.Terms.Where(t=>t.ProjectId==project).OrderBy(t=>t.Id).ToArrayAsync();
        var sourceIds=sources.Select(s=>s.Id).ToArray();
        var reviews=await db.ClauseReviews.Where(r=>sourceIds.Contains(r.SourceId)).OrderBy(r=>r.Id).ToArrayAsync();
        var orders=await db.Orders.Where(w=>w.ProjectId==project).OrderBy(w=>w.Id).ToArrayAsync();
        var ids=orders.Select(w=>w.Id).ToArray();
        var lines=await db.Boq.Where(l=>ids.Contains(l.OrderId)).OrderBy(l=>l.Id).ToArrayAsync();
        var holds=await db.TermHolds.Where(h=>ids.Contains(h.OrderId)).OrderBy(h=>h.Id).ToArrayAsync();
        var plans=await db.Plans.Where(h=>ids.Contains(h.OrderId)).OrderBy(h=>h.Id).ToArrayAsync();
        var signatures=await db.PlanApprovals.Where(h=>ids.Contains(h.OrderId)).OrderBy(h=>h.Id).ToArrayAsync();
        var replies=await db.Replies.Where(r=>ids.Contains(r.OrderId)).OrderBy(r=>r.Id).ToArrayAsync();
        var journal=await db.Journal.Where(j=>j.ProjectId==project&&j.Source.StartsWith("WO/")).OrderBy(j=>j.Id).ToArrayAsync();
        var receipts=await db.Receipts.Where(r=>r.ProjectId==project&&(r.Kind.StartsWith("Terms.")||r.Kind.StartsWith("Orders."))).OrderBy(r=>r.Id).ToArrayAsync();
        var events=await db.AuditEvents.Where(e=>e.ProjectId==project&&(e.EventType.StartsWith("Terms.")||e.EventType.StartsWith("Orders."))).OrderBy(e=>e.Id).ToArrayAsync();
        foreach(var t in sources){
            var original=await db.ContractDocuments.SingleAsync(o=>o.Id==t.DocumentId);
            if(t.Digest!=ParsedTerms.Hash(original.DocumentContent!))throw new InvalidOperationException();
        }
        if(!orders.Any(w=>w.Code=="WO-01"&&w.Status=="ACCEPTED"&&w.Total==240000m)||holds.Length<7||holds.Any(h=>h.ConfirmedBy==null)||
            receipts.Length!=events.Length||receipts.Any(r=>events.Count(e=>e.ActorId==r.ActorId&&e.EntityId==r.Target&&e.EventType==r.Kind&&
                e.CorrelationId!=null&&e.EventPayload!.Contains(r.Operation))!=1)||
            orders.Where(w=>w.Status=="ACCEPTED").Sum(w=>w.Total)!=journal.Sum(j=>j.Amount))
            throw new InvalidOperationException("Order or audit mismatch");
        string hash=IdentityService.Hash(JsonSerializer.Serialize(new{sources,reviews,orders,holds,lines,plans,signatures,replies,journal,events,receipts}));
        Console.WriteLine($"PASS SQL {sources.Length} sources {reviews.Length} reviews {orders.Length} orders {lines.Length} lines {plans.Length} plans {signatures.Length} signatures {holds.Length} reconfirmed {replies.Length} replies {events.Length} paired audit receipts {journal.Length} commitments {hash}");
    }
}
