using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;

public sealed partial class ExecutionController
{
    async Task<StageGate[]> Graph()=>await Db.Set<StageGate>()
        .Where(edge=>Db.Executions.Any(e=>e.ProjectId==Project&&e.Id==edge.ItemId)).ToArrayAsync();

    [HttpPost("link"),HttpPost("revise-link"),HttpPost("unlink")]
    public async Task<Envelope> LinkActivity(Input x){
        Duty("MANAGER","PLANNER");
        if(G.Duty=="MANAGER")await Manager();
        var j=await FindJob(x.Id);Version(j.Run.Revision);
        var op=Request.Path.Value!.TrimEnd('/').Split('/').Last().ToLowerInvariant();
        if(j.Item.Started!=null||j.Slot.Status!="RESERVED"||j.Work.Status=="REJECTED")
            throw Error("plan","Only a reserved unstarted activity can be replanned.",409);
        var prior=await FindJob(Text(x.Prior,"prior",64));
        var edges=await Graph();
        if(op=="revise-link"&&x.ReplaceId==x.Prior)throw Error("prior","Select a different predecessor.");
        if(op!="link"){
            var old=edges.SingleOrDefault(a=>a.ItemId==x.Id&&a.PriorId==(op=="unlink"?x.Prior:x.ReplaceId))
                ??throw Error("prior","Reload the current link.",409);
            // A planner cannot waive a recorded prerequisite. Corrections require the responsible manager
            // before acceptance. Package and work-type obligations remain in force independently.
            await Manager();
            if(j.Work.Status!="ASSIGNED"||j.Item.Hold!=null)throw Error("link","Accepted or frozen links cannot be removed.",409);
            old.Withdrawn=true;edges=edges.Where(e=>e!=old).ToArray();
        }
        if(op!="unlink"){
            if(prior.Run.Id==x.Id)throw Error("prior","An activity cannot depend on itself.");
            if(edges.Any(e=>e.ItemId==x.Id&&e.PriorId==x.Prior))throw Error("prior","Dependency already exists.",409);
            if(WorkDependencyController.Reachable(x.Id,prior.Run.Id,edges.ToLookup(a=>a.PriorId,a=>a.ItemId)))
                throw Error("prior","Cycle between "+j.Work.AssignmentCode+" and "+prior.Work.AssignmentCode+".");
            if(prior.Slot.End>j.Slot.Start||prior.Slot.Status is "CANCELLED" or "REPLACED"||prior.Work.Status=="REJECTED")
                throw Error("window","Reserve a valid predecessor ending before this activity.");
            var archived=await Db.Set<StageGate>().IgnoreQueryFilters().SingleOrDefaultAsync(a=>a.ItemId==x.Id&&a.PriorId==prior.Run.Id);
            if(archived==null)Db.Add(new StageGate{ItemId=x.Id,PriorId=prior.Run.Id});else archived.Withdrawn=false;
        }
        return await Write(j,op.ToUpperInvariant(),x.Reason, new{x.Prior,x.ReplaceId});
    }
    [HttpPost("replan")]
    public async Task<Envelope> Replan(Input x){
        await Manager();var j=await FindJob(x.Id);Version(j.Run.Revision);
        var old=j.Slot;var b=await Booking(Text(x.BookingId,"booking"),false);
        if(j.Item.Started!=null||old.Status is not ("RESERVED" or "CANCELLED")||j.Work.Status=="REJECTED"||
            b.Status!="RESERVED"||b.End<=Now||b.OrderId!=old.OrderId||b.OrderRevision!=old.OrderRevision||b.VendorId!=old.VendorId||
            b.SegmentId!=old.SegmentId||await Db.Executions.AnyAsync(e=>e.BookingId==b.Id)||
            await Db.SiteTasks.AnyAsync(t=>(t.BookingId==old.Id||t.BookingId==b.Id)&&t.Status!="RESOLVED"))
            throw Error("booking","Use a free reservation on the same approved segment. Resolve pending site tasks.",409);
        foreach(var edge in (await Graph()).Where(e=>e.ItemId==x.Id||e.PriorId==x.Id)){
            if(edge.ItemId==x.Id?(await FindJob(edge.PriorId)).Slot.End>b.Start:(await FindJob(edge.ItemId)).Slot.Start<b.End)
                throw Error("plan","The new window breaks a mandatory sequence.");
        }
        var site=(await Locked([SpatialDecision.Window(b)],old))[0];
        await Free(site,b.Id);await Funding(site.Order);
        if(old.Status=="RESERVED"){old.Status="REPLACED";old.Revision++;Record(old,old.Status,x.Reason);}
        j.Run.BookingId=j.Item.Booking=b.Id;j.Item.From=b.Start;j.Item.Until=b.End;j.Item.MapDigest=b.Marker;
        j.Item.AcceptedBy=null;j.Work.Status="ASSIGNED";j.Work.PlannedStartDate=Day(b.Start);j.Work.TargetEndDate=Day(b.End.AddTicks(-1));
        j.Run.ManagerGrant=G.Id;j.Run.GrantRevision=G.Revision;
        return await Write(j with{Slot=b},"REPLANNED",x.Reason,new{previous=old.Id,current=b.Id});
    }
    [HttpPost("freeze"),HttpPost("clear")]
    public async Task<Envelope> Hold(Input x){
        await Manager();var j=await FindJob(x.Id);Version(j.Run.Revision);
        var clear=Request.Path.Value!.TrimEnd('/').EndsWith("/clear",StringComparison.OrdinalIgnoreCase);
        if(clear){
            if(j.Item.Hold==null||await Db.SiteTasks.AnyAsync(t=>t.BookingId==j.Slot.Id&&t.Status!="RESOLVED"))
                throw Error("hold","Resolve the site assessment before clearing a hold.",409);
            j.Item.Hold=null;return await Write(j,"HOLD_CLEARED",x.Reason);
        }
        if(j.Item.Hold!=null)throw Error("hold","Already held.",409);
        var edges=(await Graph()).ToLookup(a=>a.PriorId,a=>a.ItemId);
        var affected=new HashSet<string>();var todo=new Queue<string>();todo.Enqueue(x.Id);
        while(todo.TryDequeue(out var id)){
            if(!affected.Add(id))continue;
            foreach(var next in edges[id])todo.Enqueue(next);
            var target=id==x.Id?j:await FindJob(id);
            if(id==x.Id)target.Item.Hold=Text(x.Reason,"reason");
            else{
                target.Item.Hold??="Prerequisite reopened. Request a manager review.";
                target.Run.Revision++;target.Item.Version=target.Run.Revision;
                await Notice(target,"DEPENDENCY_HOLD",target.Item.Hold,true);
            }
            if(SpatialDecision.Active(target.Slot))await Space.TaskFor(target.Slot,"DISPATCH_HOLD","hold/"+x.Id+"/"+j.Run.Revision);
        }
        return await Write(j,"FROZEN",x.Reason,affected);
    }

    [HttpPost("quote"),HttpPost("authorise"),HttpPost("decline")]
    public async Task<Envelope> Variation(Input x){
        var j=await FindJob(x.Id);Version(j.Run.Revision);
        var op=Request.Path.Value!.TrimEnd('/').Split('/').Last().ToLowerInvariant();
        var change=await Db.Set<ScopeChange>().Where(c=>c.ItemId==x.Id).OrderByDescending(c=>c.Revision).FirstOrDefaultAsync();
        if(op=="quote"){
            Contractor(j);
            if(change!=null&&change.State!="Rejected"||j.Run.Ended!=null||j.Work.Status=="REJECTED")
                throw Error("change","An outstanding instruction or closed shift prevents another proposal.",409);
            if(x.Unit!=j.Line.Unit||x.Quantity is null or <=0 or >9999999999||decimal.Round(x.Quantity.Value,2)!=x.Quantity)
                throw Error("quantity","Specify the positive additional quantity in the signed unit.");
            change=new(){AuthorId=Actor,ItemId=j.Run.Id,Revision=(change?.Revision??0)+1,Extra=x.Quantity.Value,Reason=Text(x.Reason,"reason")};
            Db.Add(change);
            if(SpatialDecision.Active(j.Slot))await Space.TaskFor(j.Slot,"VARIATION","change/"+x.Id+"/"+change.Revision);
        }else{
            Duty("ISSUER");
            if(change==null||x.Quote!=change.Revision||change.State is not ("Pending" or "SignedHeld"))
                throw Error("quote","Select the current undecided revision.",409);
            if(change.AuthorId==Actor||!await Db.Orders.AnyAsync(o=>o.Id==j.Slot.OrderId&&o.BuyerId==G.PartyId))
                throw Error("actor","Independent buyer instruction required.",403);
            var reference=Text(x.Instruction,"instruction",150);
            if(!System.Text.RegularExpressions.Regex.IsMatch(reference,@"^WR-[A-Za-z0-9_-]{4,100}$"))
                throw Error("instruction","Record a written register reference beginning WR-.");
            if(change.State=="SignedHeld"&&(change.Instruction!=reference||change.OfficerId!=Actor||op!="authorise"))
                throw Error("instruction","The written decision is immutable.",409);
            change.Instruction=reference;change.OfficerId=Actor;
            change.State=op=="decline"?"Rejected":"SignedHeld";
            // A written decision cannot increase a signed order. Only a separately accepted,
            // funded successor can carry the delta. Never add the extra again to its BOQ.
            if(op=="authorise"&&x.BookingId!=null){
                var replacement=await Booking(x.BookingId,false);
                var site=(await Locked([SpatialDecision.Window(replacement)],replacement))[0];
                var w=site.Order;
                if(w.PreviousId!=j.Item.OrderId||w.VendorId!=j.Run.VendorId||w.SourceId==(await Db.Orders.SingleAsync(o=>o.Id==j.Item.OrderId)).SourceId||
                   replacement.Status!="RESERVED"||j.Item.Hold!=null||await Db.Set<StageGate>().AnyAsync(e=>e.ItemId==x.Id)||
                   !await Db.Boq.AnyAsync(l=>l.OrderId==w.Id&&l.Ref==j.Line.Ref&&l.Rate==j.Line.Rate&&l.Unit==j.Line.Unit&&l.Currency==j.Line.Currency&&l.Quantity==j.Line.Quantity+change.Extra))
                    throw Error("booking","A revised accepted order, drawing, exact BOQ delta and complete releases are required.");
                await StartGate(replacement,null);
                change.State="Revalidated";
            }
        }
        return await Write(j,change.State,x.Reason,new{change,j.Line.Ref,j.Line.Rate,j.Line.Unit,j.Line.Currency,additional=change.Extra*j.Line.Rate,x.BookingId});
    }
}
