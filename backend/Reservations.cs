using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;
using System.Text.Json;

[Route("api/v1/reservations")]
public sealed class ReservationsController(InfraDb db,AuditService audit,SiteClock clock,SpatialDecision decision):SiteController(db,audit,clock,decision)
{
    public record Proposal(SiteWindow Window,string Reason,bool RequestOnly=false);
    public record Move(string Id,SiteWindow[] Windows,string Reason,string? Disposition=null);
    public record ActionInput(string Id,string Reason,string? Evidence=null);
    [HttpGet]public async Task<Envelope> Read(string projectId)=>Envelope.Ok(await Register(projectId,false));
    [HttpPost("check")]
    public async Task<Envelope> Check(SiteWindow x){
        Duty(Duties);Version(x.OrderRevision);
        var site=await Evaluate(x);
        var result=await Space.Check(site);
        return await Finish(site.Order,x.OrderRevision,"Advisory only",new{result.Ready,result.Code,result.Owner,result.Message,result.Next,result.Reference,reserved=false,segment=x.SegmentId},x);
    }
    SiteBooking Add(EvaluatedSite s,string reason,SiteBooking? parent=null,bool request=false){
        var x=s.Window;var m=s.Land.Map;
        var row=new SiteBooking{ProjectId=Project,OrderId=x.OrderId,OrderRevision=x.OrderRevision,Activity=x.Activity,
            VendorId=x.VendorId,SegmentId=x.SegmentId,ExtentId=m.Id,MapRevision=m.Revision,ZoneId=m.ZoneId,Policy=m.Mode,
            Region=m.CorridorId,Status=request?"REQUESTED":"RESERVED",TimeZone=x.TimeZone,Start=x.Start,End=x.End,Requester=parent?.Requester??Actor,
            Lead=s.Policy.Lead,ParentId=parent?.Id,Reason=Text(reason,"reason"),
            Features=JsonSerializer.Serialize(s.Land.Features.Select(f=>new{f.Kind,f.Name})),Marker=IdentityService.Hash(s.Land.Area.AsText())};
        Db.Bookings.Add(row);
        foreach(var resource in s.Land.Keys)Db.Cells.Add(new(){BookingId=row.Id,Resource=resource});
        Record(row,row.Status,reason);
        return row;
    }
    [HttpPost("reserve")]
    public async Task<Envelope> Reserve(Proposal x){
        Duty("PLANNER");Version(x.Window.OrderRevision);
        var site=(await Locked([x.Window]))[0];
        if(x.Window.End<=Now)throw Error("end","Select an unexpired interval.");
        if(!x.RequestOnly)await Free(site);
        var b=Add(site,x.Reason,null,x.RequestOnly);
        return await Finish(b,0,x.Reason,b);
    }
    [HttpPost("reschedule")]
    public async Task<Envelope> Reschedule(Move x){
        Duty("MANAGER");var b=await Booking(x.Id);
        if(await Db.Executions.AnyAsync(e=>e.BookingId==b.Id))throw Error("booking","Use execution replanning to retain predecessor links.",409);
        if(b.Requester==Actor)throw Error("actor","Independent manager required.",403);
        if(b.Status is not ("RESERVED" or "REQUESTED")||SpatialDecision.Active(b))throw Error("state","Obtain physical clearance before changing occupied work.",409);
        if(x.Windows.Length is <1 or >12||x.Windows.Any(w=>w==null||w.End<=Now))throw Error("windows","Provide valid replacement slots.");
        var old=SpatialDecision.Window(b);
        var locked=await Locked([old,..x.Windows],b);
        var parent=locked[0];var plans=locked.Skip(1).OrderBy(s=>s.Land.Segment.Start).ToArray();
        decimal edge=parent.Land.Segment.Start;bool gap=false;
        foreach(var s in plans){
            if(s.Land.Map.Id!=parent.Land.Map.Id||s.Window.Activity!=b.Activity||s.Land.Segment.Start<edge||s.Land.Segment.End>parent.Land.Segment.End||
                !await Space.Covers(parent.Land.Area,s.Land.Area)||plans.Length>1&&s.Land.Map.Mode!="SEGMENT")
                throw Error("windows","Use non-overlapping approved splits inside the original footprint.");
            if(s.Land.Segment.Start!=edge)gap=true;
            edge=s.Land.Segment.End;
            if(s.Window.VendorId!=b.VendorId||s.Window.OrderId!=b.OrderId)Text(x.Disposition,"disposition");
            await Free(s,b.Id);
            foreach(var before in plans.TakeWhile(z=>z!=s))
                if(SpatialDecision.Overlap(s.Window.Start,s.Window.End,before.Window.Start,before.Window.End)&&await Space.Clash(before.Land,s.Land)!=null)
                    throw Error("windows","Split windows share a controlled feature.",409);
        }
        if(gap||edge!=parent.Land.Segment.End)Text(x.Disposition,"disposition");
        if(await Db.SiteTasks.AnyAsync(t=>t.BookingId==b.Id&&t.Status!="RESOLVED"))throw Error("task","Resolve the outstanding hold first.");
        var replacements=plans.Select(s=>Add(s,x.Reason,b)).ToArray();
        b.Revision++;b.Status="REPLACED";Record(b,b.Status,x.Reason);
        return await Finish(b,b.Revision-1,x.Reason,new{b.Id,b.Status,b.Revision,replacements},new{original=old,replacements,x.Disposition});
    }
    [HttpPost("cancel")]
    public async Task<Envelope> Cancel(ActionInput x){
        Duty("MANAGER");var b=await Booking(x.Id);
        if(b.Status is not ("REQUESTED" or "RESERVED")||SpatialDecision.Active(b))throw Error("state","Cannot cancel occupied or closed work.",409);
        await Space.Lock(await Db.Cells.Where(c=>c.BookingId==b.Id).Select(c=>c.Resource).ToListAsync());
        b.Status="CANCELLED";b.Revision++;Record(b,b.Status,x.Reason);
        return await Finish(b,b.Revision-1,x.Reason,b);
    }
    [HttpPost("occupy"),HttpPost("resume")]
    public async Task<Envelope> Occupy(ActionInput x){
        Duty("LEAD");var b=await Booking(x.Id);
        if(b.Lead!=Actor)throw Error("lead","Assigned site lead required.",403);
        var resume=Request.Path.Value!.EndsWith("/resume",StringComparison.OrdinalIgnoreCase);
        if(b.Status!=(resume?"OCCUPIED":"RESERVED"))throw Error("state","Reload the current booking.",409);
        if(await Db.Executions.IgnoreQueryFilters().AnyAsync(x=>x.BookingId==b.Id))
            throw Error("booking","Use the assigned contractor execution controls.",409);
        var access=await StartGate(b,null);
        var now=Now;
        b.OccupiedAt??=now;b.Status="OCCUPIED";b.Revision++;
        Record(b,resume?"RESUMED":"OCCUPIED",x.Reason,access.Used);
        return await Finish(b,b.Revision-1,x.Reason,b);
    }
    [HttpPost("overrun")]
    public async Task<Envelope> Overrun(ActionInput x){
        Duty("LEAD","MANAGER");var b=await Booking(x.Id);
        if(G.Duty=="LEAD"&&Actor!=b.Lead)throw Error("lead","Assigned lead required.",403);
        if(b.Status!="OCCUPIED"||b.End>Now)throw Error("status","No overdue occupancy.");
        await Space.Overrun(b,Actor,Text(x.Reason,"reason"));
        return await Finish(b,b.Revision-1,x.Reason,b);
    }
    [HttpPost("release")]
    public async Task<Envelope> Release(ActionInput x){
        Duty("LEAD");var b=await Booking(x.Id);
        if(b.Lead!=Actor)throw Error("lead","Assigned lead required.",403);
        if(await Db.Executions.AnyAsync(e=>e.BookingId==b.Id&&e.Ended==null))throw Error("execution","Submit the work or record a site assessment before clearance.",409);
        if(!SpatialDecision.Active(b))throw Error("occupancy","No open physical occupancy.",409);
        await Space.Lock(await Db.Cells.Where(c=>c.BookingId==b.Id).Select(c=>c.Resource).ToListAsync());
        if(b.Status=="OCCUPIED"&&b.End<=Now)await Space.Overrun(b,Actor,"Overdue at clearance");
        b.Clearance=Text(x.Evidence,"evidence");b.ClearedBy=Actor;b.ClearedAt=Now;b.Status="RELEASED";b.Revision++;
        Record(b,"PHYSICAL_CLEARANCE",x.Reason);
        return await Finish(b,b.Revision-1,x.Reason,new{b.Id,b.Status,b.Revision,message="Physical clearance recorded. Separate handover remains pending."},b);
    }
}
