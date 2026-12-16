using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;
using System.Text.Json;

public sealed partial class ExecutionController
{
    async Task<bool> Current(DeliveryEntry e)=>await ScopePolicy.Live(Db,DateTimeOffset.UtcNow).AnyAsync(g=>g.Id==e.GrantId&&g.UserId==e.ActorId&&
        g.Revision==e.GrantRevision&&g.ProjectId==Project&&!g.AuditOnly);

    async Task<bool> GateClear(Job j,string predecessor,bool needReceipt=true){
        var prior=await (from i in Db.Set<DispatchItem>() join r in Db.Executions.IgnoreQueryFilters() on i.Id equals r.Id
            join b in Db.Bookings.IgnoreQueryFilters() on r.BookingId equals b.Id join w in Db.Orders.IgnoreQueryFilters() on b.OrderId equals w.Id
            where r.Id==predecessor&&r.ProjectId==Project&&b.ProjectId==Project&&w.ProjectId==Project&&w.Status=="ACCEPTED"&&w.Revision==b.OrderRevision&&
                i.Hold==null&&b.Status=="RELEASED"&&b.ClearedAt!=null&&r.Ended!=null
            select new{b.Id,i.AssignmentId,b.ExtentId,b.MapRevision,b.SegmentId,b.Marker,b.OrderId}).SingleOrDefaultAsync();
        if(prior==null||!await Db.Extents.IgnoreQueryFilters().AnyAsync(m=>m.Id==prior.ExtentId&&m.Status=="APPROVED"&&m.Revision==prior.MapRevision)
            ||await Db.CorrectiveActions.IgnoreQueryFilters().AnyAsync(c=>c.AssignmentId==prior.AssignmentId&&c.Status!="CLOSED"&&c.Status!="CANCELLED")
            ||await Db.SiteTasks.IgnoreQueryFilters().AnyAsync(t=>t.BookingId==prior.Id&&t.Status!="RESOLVED")
            ||await Db.TermHolds.IgnoreQueryFilters().AnyAsync(t=>t.OrderId==prior.OrderId&&t.ConfirmedBy==null))return false;
        var verification=await Db.Delivery.IgnoreQueryFilters().Where(e=>e.ItemId==predecessor&&(e.Kind=="VERIFY"||e.Kind=="REVOKE"||e.Kind=="LATER_DEFECT"||e.Kind=="REINSPECT"))
            .OrderByDescending(e=>e.Revision).FirstOrDefaultAsync();
        if(verification?.Kind is not ("VERIFY" or "REINSPECT")||!await Current(verification))return false;
        if(!needReceipt)return true;
        var received=await Db.Delivery.Where(e=>e.ItemId==j.Run.Id&&e.Reference==predecessor&&(e.Kind=="RECEIVE_SITE"||e.Kind=="OBJECT"||e.Kind=="WITHDRAW"))
            .OrderByDescending(e=>e.Revision).FirstOrDefaultAsync();
        return received?.Kind=="RECEIVE_SITE"&&received.PreviousId==verification.Id&&await Current(received);
    }
    async Task<bool> ReceiptsClear(Job j){
        var required=await Db.Set<StageGate>().Where(e=>e.ItemId==j.Run.Id).Select(e=>e.PriorId).ToArrayAsync();
        foreach(var prior in required)if(!await GateClear(j,prior))return false;
        return true;
    }
    async Task Safeguard(Job source,string trigger){
        var edges=(await Graph()).ToLookup(e=>e.PriorId,e=>e.ItemId);
        var ids=new HashSet<string>();var queue=new Queue<string>();queue.Enqueue(source.Run.Id);
        while(queue.TryDequeue(out var id)){
            if(!ids.Add(id))continue;
            var j=id==source.Run.Id?source:await FindJob(id);
            if(SpatialDecision.Active(j.Slot))await Space.TaskFor(j.Slot,"RELEASE_REVIEW","review/"+trigger);
            if(id!=source.Run.Id){
                j.Run.Revision++;j.Item.Version=j.Run.Revision;j.Item.Hold??="Release withdrawn. Request a site decision.";
                await Notice(j,"RELEASE_REVIEW",j.Item.Hold,true);
            }
            foreach(var child in edges[id])queue.Enqueue(child);
        }
    }
    [HttpPost("/api/v1/delivery/record")]
    public async Task<Envelope> Decide(Decision x){
        var j=await FindJob(x.Id);Version(j.Run.Revision);
        var rows=await Db.Delivery.Where(e=>e.ItemId==x.Id).OrderBy(e=>e.Revision).ToListAsync();
        var e=new DeliveryEntry{Kind=x.Kind,Reference=x.Reference,Reason=Text(x.Reason,"reason"),PreviousId=rows.LastOrDefault()?.Id};
        object body=x;
        var plans=await Db.Plans.Where(p=>p.OrderId==j.Slot.OrderId).ToArrayAsync();
        void Inspector(){
            Duty("ENGINEER");
            if(plans.Length==0||plans.Any(p=>p.EngineerId!=Actor)||j.Item.AcceptedBy==Actor)throw Error("engineer","Assigned independent engineer required.",403);
        }
        async Task Clear(){
            if(j.Work.Status!="SUBMITTED_FOR_REVIEW"||j.Run.Ended==null||j.Item.Hold!=null||
              await Db.SiteTasks.AnyAsync(t=>t.BookingId==j.Slot.Id&&t.Status!="RESOLVED")||
              await Db.Set<ScopeChange>().AnyAsync(v=>v.ItemId==j.Run.Id&&v.State!="Rejected"&&v.State!="Revalidated")||
              await Db.CorrectiveActions.AnyAsync(c=>c.AssignmentId==j.Work.Id&&c.Status!="CLOSED"&&c.Status!="CANCELLED"))
                throw Error("status","Submit confirmed shifts and resolve open site, scope and corrective actions.");
            var order=await Accepted(j.Slot.OrderId,j.Slot.OrderRevision);await Funding(order);
        }
        void OpenReview(){
            if(Latest(rows,"VERIFY","REVOKE","LATER_DEFECT","REINSPECT")?.Kind is "VERIFY" or "LATER_DEFECT" or "REINSPECT")
                throw Error("stage","This inspection is closed.",409);
        }
        var photos=rows.Where(r=>r.Kind=="PHOTO").GroupBy(r=>r.Reference).Select(g=>g.Last()).ToList();
        switch(x.Kind){
            case "CHALLENGE":
                Contractor(j);OpenReview();
                if(j.Work.Status is not ("ACCEPTED" or "IN_PROGRESS" or "SUBMITTED_FOR_REVIEW"))throw Error("task","Choose accepted work.");
                e.Reference=Guid.NewGuid().ToString();body=new{j.Slot.OrderRevision,j.Slot.MapRevision,j.Slot.SegmentId,expires=DateTimeOffset.UtcNow.AddHours(24)};
                break;
            case "RETURN":
                Inspector();OpenReview();Ref(x.Terms);
                if(x.Until==null||x.Until<=Now)throw Error("until","Specify a future correction deadline.");break;
            case "EXCEPTION":
                Duty("REVIEWER");OpenReview();Ref(x.Reference);
                if(Views(plans).Except(photos.Select(p=>p.Reference)).Any()||photos.Count==0||
                    photos.Any(p=>p.ActorId==Actor||Detail(p).GetProperty("needsRetake").GetBoolean()))
                    throw Error("photo","Recapture missing or unusable views. Exceptions require an independent site record.");
                if(x.Quantity is null or <0 or >100)throw Error("score","Record the unrounded independent visual score from 0 to 100.");
                Ref(x.Terms);
                if(photos.Any(p=>p.Reference!.StartsWith("LIVE_",StringComparison.Ordinal)&&
                    (!Detail(p).GetProperty("live").GetBoolean()||Value(p,"admissibility")!="Live review")))
                    throw Error("live","A prescribed live view requires a current in-area field capture.");
                var incident=Latest(rows,"DEFECT","RETURN","REVOKE","VISUAL_FAIL");
                if(incident!=null&&!photos.Any(p=>p.Revision>incident.Revision))
                    throw Error("correction","Supply corrected photographs first.",409);
                e.Quantity=x.Quantity;
                if(x.Quantity<85m)e.Kind="VISUAL_FAIL";
                body=new{x.Reference,x.Terms,manifest=photos.Select(p=>p.PhotoId),score=x.Quantity,threshold=85,
                    policy="Field review v1",source="Signed independent visual assessment",modelAdvisory=true};
                break;
            case "TEST":
                Inspector();OpenReview();
                var plan=plans.SingleOrDefault(p=>p.Check==x.Reference)??throw Error("test","Choose an approved test.");
                if(x.Unit!=plan.Unit||x.Quantity==null||x.Quantity<0||x.Quantity>=1000000000000||x.Party!=plan.Lab||x.Terms!=plan.Method||plan.Minimum==null||plan.Maximum==null||
                    !await CurrentReports(x.Id).AnyAsync(s=>s.State=="Confirmed"&&s.Batch==x.Batch)||string.IsNullOrWhiteSpace(x.Batch))
                    throw Error("test","Match the signed plan, issuing laboratory, confirmed batch and method.");
                e.Quantity=x.Quantity;Ref(x.Target);
                var previous=Latest(rows.Where(v=>v.Reference==x.Reference),"TEST","DEFECT");
                if(previous!=null){
                    if(Value(previous,"target")==x.Target)throw Error("sample","A retest requires a distinct signed sample.",409);
                    if(previous.Kind=="DEFECT"&&!photos.Any(v=>v.Revision>previous.Revision))throw Error("rework","Provide evidence of remedy before retesting.");
                    e.PreviousId=previous.Id;
                }
                if(x.Quantity<plan.Minimum||x.Quantity>plan.Maximum)e.Kind="DEFECT";
                body=new{x.Target,x.Batch,plan.Method,plan.Lab,plan.Minimum,plan.Maximum,plan.Unit,j.Slot.SegmentId,plan.MilestoneId,plan.Correction};
                break;
            case "APPEAL":
                Contractor(j);OpenReview();e.PreviousId=Need(rows,"DEFECT","APPEAL","REASSESS").Id;break;
            case "REASSESS":
                Duty("REVIEWER");OpenReview();
                if(Actor==Need(rows,"DEFECT").ActorId||Actor==Need(rows,"APPEAL","REASSESS").ActorId)
                    throw Error("authority","Independent appeal decision required.",403);
                e.PreviousId=Need(rows,"APPEAL","REASSESS").Id;Ref(x.Reference);break;
            case "VERIFY":
                Inspector();await Clear();OpenReview();Ref(x.Reference);
                var review=Need(rows,"EXCEPTION","PHOTO","RETURN","DEFECT","REVOKE","VISUAL_FAIL","CHALLENGE");
                if(review.Quantity is null or <85||review.ActorId==Actor||!await Current(review)||photos.Count==0||Views(plans).Except(photos.Select(p=>p.Reference)).Any())
                    throw Error("review","Independent review of the latest complete packet required.");
                var fault=Latest(rows,"DEFECT","RETURN","REVOKE","VISUAL_FAIL");
                if(fault!=null&&!photos.Any(p=>p.Revision>fault.Revision))throw Error("defect","Capture new evidence of correction before verification.");
                if(Latest(rows,"APPEAL","REASSESS")?.Kind=="APPEAL")throw Error("appeal","Independent review remains open.");
                foreach(var p in plans){
                    var test=Need(rows.Where(r=>r.Reference==p.Check),"TEST","DEFECT");
                    if(test.Revision<photos.Max(r=>r.Revision)||!await Current(test))throw Error("test","Retest the current packet.");
                }
                e.UniqueKey=Key("verify",x.Id,review.Id);body=new{x.Reference,photos=photos.Select(p=>p.PhotoId),checks=plans.Select(p=>p.Check),review=review.Id,technicalScore=review.Quantity,measurement="Evaluate separately",handover="Require receiver acceptance"};break;
            case "REVOKE":
                Inspector();e.PreviousId=Need(rows,"VERIFY","REVOKE").Id;
                j.Item.Hold="Verification withdrawn. Request reassessment.";await Safeguard(j,e.Id);break;
            case "RECEIVE_SITE":case "OBJECT":case "WITHDRAW":
                Duty("ROAD","UTILITY");
                if(j.Item.AcceptedBy==Actor)throw Error("receipt","Independent receiver required.",403);
                var prior=Ref(x.Reference);
                if(!await Db.Set<StageGate>().AnyAsync(g=>g.ItemId==x.Id&&g.PriorId==prior))throw Error("prior","Select a current predecessor.");
                var last=Latest(rows.Where(r=>r.Reference==prior),"RECEIVE_SITE","OBJECT","WITHDRAW");
                if(x.Kind=="WITHDRAW"){
                    if(last?.Kind!="RECEIVE_SITE"||last.ActorId!=Actor)throw Error("prior","Original receiver required.");
                    j.Item.Hold="Receiver withdrew acceptance.";await Safeguard(j,e.Id);
                }else{
                    var approval=await Db.Delivery.Where(v=>v.ItemId==prior&&(v.Kind=="VERIFY"||v.Kind=="REINSPECT")).OrderByDescending(v=>v.Revision).FirstOrDefaultAsync();
                    if(approval==null||last?.Kind==x.Kind&&last.PreviousId==approval.Id||!await GateClear(j,prior,false))throw Error("prior","A verified, cleared predecessor and new decision are required.");
                    if(x.Kind=="RECEIVE_SITE"){
                        var activeReview=Latest(rows.Where(r=>r.Reference==prior),"OBJECT","WITHDRAW","RECEIVE_SITE");
                        if(activeReview?.Kind=="OBJECT"&&string.IsNullOrWhiteSpace(x.Terms))throw Error("resolution","Document the joint inspection.");
                        await Accepted(j.Slot.OrderId,j.Slot.OrderRevision);
                        if(j.Slot.Status is not ("RESERVED" or "OCCUPIED")||Now>=j.Slot.End)throw Error("slot","Replan before receiving.");
                        if(last?.Kind is "OBJECT" or "WITHDRAW")Ref(x.Terms);
                    }
                    if(x.Kind=="OBJECT"){
                        if(x.Until==null||x.Until<=Now)throw Error("review","Schedule a joint review and record the affected location.");
                        Ref(x.Terms);
                        if(last?.Kind=="RECEIVE_SITE"){j.Item.Hold="Receiving objection requires review.";await Safeguard(j,e.Id);}
                    }
                    e.PreviousId=approval.Id;
                }
                var upstream=await FindJob(prior);
                await Notice(upstream,"HANDOVER_"+x.Kind,"Receiver decision on linked segment. Review current release.",true);
                body=new{x.Reference,x.Terms,x.Until,j.Slot.SegmentId,j.Slot.MapRevision};break;
            default:
                if(Billing.Contains(x.Kind)){
                    if(!Sandbox)throw Error("sandbox","Financial rehearsal is disabled outside the marked QA environment.",403);
                    await Clear();
                    if(!await Current(Latest(rows,"VERIFY","REVOKE","LATER_DEFECT","REINSPECT") is {Kind:"REINSPECT"} restored?restored:Need(rows,"VERIFY","REVOKE","LATER_DEFECT")) )throw Error("authority","Revalidate technical authority.");
                    if(j.Slot.Status!="RELEASED")throw Error("site","Record physical clearance first.");
                    body=await Bill(j,x,e,rows);
                }else body=await Operations(j,x,e,rows);
                break;
        }
        return await Append(j,e,body);
    }
}
