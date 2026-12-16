using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;

public sealed partial class ExecutionController
{
    sealed record Block(string Owner,string Next,string Code,int Status);
    async Task<(Block? Block,SpatialDecision.Access? Access)> Ready(Job j,bool resume){
        var (e,i,a,b,l)=j;
        Block Stop(string owner,string next,string code="HOLD",int status=422)=>new(owner,next,code,status);
        if(i.Hold!=null)return(Stop("Manager","Resolve the site hold. "+i.Hold),null);
        if(await Db.Set<ScopeChange>().AnyAsync(x=>x.ItemId==i.Id&&(x.State=="Pending"||x.State=="SignedHeld")))
            return(Stop("Contract officer","Obtain a buyer decision and revalidate the revised scope.","VARIATION"),null);
        if(a.Status!=(resume?"IN_PROGRESS":"ACCEPTED")||i.AcceptedBy==null||i.Paused!=resume||!resume&&i.Started!=null||
            resume&&i.Started==null||e.Ended!=null)return(Stop("Contractor","Check acceptance and the current shift status.","STATE",409),null);
        if(b.Status!=(resume?"OCCUPIED":"RESERVED")||b.Start!=i.From||b.End!=i.Until||b.Marker!=i.MapDigest)
            return(Stop("Planner","Restore a current reserved slot and replan.","RESERVATION",409),null);
        if(!await Db.Plans.AnyAsync(p=>p.OrderId==b.OrderId))
            return(Stop("Engineer","Approve a current inspection plan before starting.","PLAN"),null);
        if(!await ReceiptsClear(j))
            return(Stop("Site lead","Obtain every predecessor release and receiving-party acceptance before starting.","RECEIVER"),null);
        if(await Db.CorrectiveActions.AnyAsync(x=>x.AssignmentId==a.Id&&x.Status!="CLOSED"&&x.Status!="CANCELLED")||
            await Db.Cases.AnyAsync(c=>c.AssignmentId==a.Id&&c.ClosedAt==null))return(Stop("Supervisor","Resolve open rework or qualification review."),null);
        var currentDay=Day(Now);
        if(await Db.Set<CrewShift>().AnyAsync(s=>s.ItemId==i.Id&&s.WorkDay==currentDay&&s.State!="Draft"))
            return(Stop("Supervisor","Review today’s closed shift before the next work day.","CLOSED_DAY",409),null);
        var w=await Db.Orders.SingleAsync(w=>w.Id==i.OrderId);
        var package=await Db.Packages.IgnoreQueryFilters().SingleAsync(p=>p.Id==w.PackageId);
        if(await Db.Links.AnyAsync(p=>p.PackageId==package.Id&&p.Edition==package.Revision))
            return(Stop("Manager","Package predecessor release is outstanding.","PREDECESSOR"),null);
        if(!await Db.Projects.AnyAsync(p=>p.Id==Project&&p.ProjectManagerId==a.CreatedBy)||
           !await Db.Vendors.AnyAsync(v=>v.Id==a.VendorId&&v.UserId==i.AcceptedBy))
            return(Stop("Manager","Recheck the assigned manager and contractor."),null);
        try{
            await CheckSigner(e.ManagerGrant,e.GrantRevision,"MANAGER",a.CreatedBy);
            var access=await StartGate(b,a.Id);
            return(null,access);
        }catch(ApiFailure ex){
            var owner=ex.Message.Contains("permit",StringComparison.OrdinalIgnoreCase)?"Permit coordinator":
                ex.Message.Contains("clearance")||ex.Message.Contains("response")?"Site lead":"Manager";
            return(Stop(owner,ex.Message,"SITE",ex.Status==409?409:422),null);
        }
    }
    [HttpPost("check"),HttpPost("start"),HttpPost("resume")]
    public async Task<Envelope> Dispatch(Input x){
        var j=await FindJob(x.Id);var (e,i,a,b,_)=j;Version(e.Revision);
        var op=Request.Path.Value!.TrimEnd('/').Split('/').Last().ToLowerInvariant();
        if(op=="check"&&Db.VendorKey==null)Duty("MANAGER","PLANNER","LEAD","ENGINEER");else Contractor(j);
        var resume=op=="resume"||op=="check"&&i.Paused;
        var (block,access)=await Ready(j,resume);
        if(block!=null||op=="check"){
            var payload=new{e.Id,e.Revision,at=Now,b.OrderRevision,b.MapRevision,bookingRevision=b.Revision,ready=block==null,code=block?.Code??"READY",owner=block?.Owner??"Contractor",
                message=block==null?"Ready for a fresh start check.":"Start blocked. "+block.Next,next=block?.Next??"Start using the assigned contractor.",
                reference=a.AssignmentCode,correlationId=HttpContext.TraceIdentifier,deniedStatus=op=="check"?0:block?.Status??0};
            if(payload.deniedStatus>0)HttpContext.Items["executionDenied"]=payload.deniedStatus;
            return await Finish(e,e.Revision,payload.message,payload,payload);
        }
        if(i.AcceptedBy!=Actor)throw Error("actor","Reconfirm the contractor assignment.",403);
        var now=Now;
        if(now<b.Start||now>=b.End||access!.Used.Any(p=>now>=p.End||!SpatialDecision.Hours(TimeOnly.FromDateTime(SiteClock.Local(now)),p.Opens,p.Closes)))
            throw Error("window","Permit or reservation ended.");
        if(await Db.Intervals.AnyAsync(h=>h.ItemId==i.Id&&(h.StopAt==null||h.StopAt>now)))throw Error("interval","Work intervals overlap.",409);
        var day=Day(now);
        if(await Db.Set<CrewShift>().AnyAsync(s=>s.ItemId==i.Id&&s.WorkDay==day&&s.State!="Draft"))throw Error("day","Daily entry already submitted. Correct it or carry forward tomorrow.",409);
        i.Started??=now;i.Paused=false;a.Status="IN_PROGRESS";a.ActualStartDate??=day;
        Db.Intervals.Add(new(){ItemId=e.Id,BeginAt=now,ActorId=Actor,StartReason=Text(x.Reason,"reason")});
        b.OccupiedAt??=now;b.Status="OCCUPIED";b.Revision++;
        Record(b,resume?"RESUMED":"OCCUPIED",x.Reason,access.Used);
        return await Write(j,resume?"RESUMED":"STARTED",x.Reason);
    }
    [HttpPost("accept"),HttpPost("reject"),HttpPost("pause"),HttpPost("submit")]
    public async Task<Envelope> Transition(Input x){
        var j=await FindJob(x.Id);var (e,i,a,b,_)=j;
        Version(e.Revision);Contractor(j);
        var op=Request.Path.Value!.TrimEnd('/').Split('/').Last().ToLowerInvariant();
        if(op is "accept" or "reject"){
            if(a.Status!="ASSIGNED"||b.Status!="RESERVED")throw Error("assignment","Reload this assignment.",409);
            if(op=="accept"){
                var site=await Evaluate(SpatialDecision.Window(b));await Funding(site.Order);
                if(Now>=b.End)throw Error("window","Request a new slot.");
                i.AcceptedBy=Actor;a.Status="ACCEPTED";
            }else{a.Status="REJECTED";a.RejectionReason=Text(x.Reason,"reason");}
        }else{
            if(a.Status!="IN_PROGRESS"||i.AcceptedBy!=Actor)throw Error("state","Start this work first.",409);
            if(op=="pause")await StopInterval(j,x.Reason);
            else{
                var latest=CurrentReports(e.Id);
                if(!i.Paused||!await latest.AnyAsync()||await latest.AnyAsync(s=>s.State!="Confirmed")||
                  i.Hold!=null||await Db.SiteTasks.AnyAsync(t=>t.BookingId==b.Id&&t.Status!="RESOLVED")||
                  await Db.Set<ScopeChange>().AnyAsync(c=>c.ItemId==i.Id&&(c.State=="Pending"||c.State=="SignedHeld")))
                    throw Error("shift","Close and confirm daily progress and resolve outstanding holds first.");
                e.Ended=await Db.Intervals.Where(h=>h.ItemId==i.Id).MaxAsync(h=>h.StopAt);
                a.ActualEndDate=Day(e.Ended!.Value);a.Status="SUBMITTED_FOR_REVIEW";
            }
        }
        return await Write(j,op.ToUpperInvariant(),x.Reason);
    }
    async Task StopInterval(Job j,string reason){
        var h=await Db.Intervals.SingleOrDefaultAsync(h=>h.ItemId==j.Run.Id&&h.StopAt==null)??throw Error("state","No open interval.",409);
        var now=Now;
        if(now<h.BeginAt)throw Error("time","The clock precedes the start.");
        h.StopAt=now;h.StopReason=Text(reason,"reason");h.Revision++;j.Item.Paused=true;
    }
    IQueryable<CrewShift> CurrentReports(string item)=>Db.Set<CrewShift>().Where(s=>s.ItemId==item&&!Db.Set<CrewShift>().Any(c=>c.CorrectsId==s.Id));
    [HttpPost("report"),HttpPost("correct"),HttpPost("draft")]
    public async Task<Envelope> Report(Input x){
        var j=await FindJob(x.Id);var (e,i,a,b,l)=j;
        Version(e.Revision);Contractor(j);
        if(i.AcceptedBy!=Actor||a.Status!="IN_PROGRESS")throw Error("state","Current started work required.",409);
        var correction=Request.Path.Value!.TrimEnd('/').EndsWith("/correct",StringComparison.OrdinalIgnoreCase);
        var draft=Request.Path.Value!.TrimEnd('/').EndsWith("/draft",StringComparison.OrdinalIgnoreCase);
        var latest=await CurrentReports(i.Id).OrderByDescending(s=>s.WorkDay).ToListAsync();
        var old=latest.SingleOrDefault(s=>s.Id==x.ShiftId);
        if(correction&&(old==null||old.AuthorId!=Actor||old.State is not ("Confirmed" or "Returned")))throw Error("report","Select a returned or confirmed current report.",409);
        if(!correction)old=latest.SingleOrDefault(s=>s.State=="Draft"&&s.WorkDay==Day(Now));
        if(!correction&&x.ShiftId!=null)throw Error("report","Use the correction action.");
        var now=Now;var day=old?.WorkDay??Day(now);
        if(!correction&&latest.Any(s=>s.WorkDay==day&&s.State!="Draft"))throw Error("day","Duplicate daily entry.",409);
        if(!draft&&!correction&&!i.Paused)await StopInterval(j,x.Reason);
        var hours=(await Db.Intervals.Where(h=>h.ItemId==i.Id).OrderBy(h=>h.BeginAt).ToArrayAsync()).Where(h=>Day(h.BeginAt)==day).ToArray();
        if(hours.Length==0||hours.Any(h=>!draft&&h.StopAt==null||h.StopAt>now||(h.StopAt??now)>b.End||Day((h.StopAt??now).AddTicks(-1))!=day))
            throw Error("interval","Check completed intervals, site day and reservation end.");
        var minutes=hours.Sum(h=>((h.StopAt??now)-h.BeginAt).TotalMinutes);
        if(x.IdleMinutes is null or <0||x.IdleMinutes>minutes||x.Quantity is null or <0 or >9999999999||decimal.Round(x.Quantity.Value,2)!=x.Quantity||x.Unit!=l.Unit||
            x.Quantity>0&&minutes<=x.IdleMinutes||x.IdleMinutes>0&&string.IsNullOrWhiteSpace(x.Obstruction))
            throw Error("quantity","Use the BOQ unit, nonnegative quantity and actual downtime with its reason.");
        var family=await LineFamily(j);
        var committed=await (from shift in Db.Set<CrewShift>() join e2 in Db.Executions on shift.ItemId equals e2.Id
            where family.Contains(e2.LineId)&&shift.Id!=(x.ShiftId??"")&&shift.State!="Draft"&&!Db.Set<CrewShift>().Any(s=>s.CorrectsId==shift.Id) select shift.Quantity).SumAsync();
        if(x.Quantity==0)Text(x.Obstruction,"obstruction");
        var excess=committed+x.Quantity>l.Quantity;
        if(excess&&string.IsNullOrWhiteSpace(x.Obstruction))throw Error("quantity","Record over-scope work as a discrepancy. It cannot be confirmed.");
        var row=new CrewShift{Id=Guid.NewGuid().ToString(),ItemId=i.Id,AuthorId=Actor,WorkDay=day,Edition=(old?.Edition??0)+1,Opened=hours[0].BeginAt,
            Closed=hours[^1].StopAt??now,State=draft?"Draft":excess?"Discrepancy":"Submitted",At=now,CorrectsId=old?.Id,PriorId=old==null?latest.FirstOrDefault()?.Id:old.PriorId,
            Quantity=x.Quantity.Value,IdleMinutes=x.IdleMinutes.Value,Crew=Text(x.Crew,"crew"),Weather=Text(x.Weather,"weather"),
            Batch=x.Batch??"",Plant=x.Plant??"",Obstruction=x.Obstruction??"",Handover=x.Handover??""};
        Db.Add(row);
        return await Write(j,draft?"DRAFT":excess?"DISCREPANCY":correction?"CORRECTED":"REPORTED",x.Reason,row);
    }
    [HttpPost("confirm"),HttpPost("return")]
    public async Task<Envelope> Review(Input x){
        Duty("LEAD");var j=await FindJob(x.Id);Version(j.Run.Revision);
        var s=await CurrentReports(x.Id).SingleOrDefaultAsync(s=>s.Id==x.ShiftId)??throw Error("report","Current report required.",409);
        if(Actor!=j.Slot.Lead||s.AuthorId==Actor)throw Error("lead","Independent assigned supervisor required.",403);
        if(j.Work.Status!="IN_PROGRESS")throw Error("status","A current shift is required.",409);
        if(s.State=="Discrepancy"&&!Request.Path.Value!.TrimEnd('/').EndsWith("/return",StringComparison.OrdinalIgnoreCase))
            throw Error("quantity","Return this excess for correction or a signed change.");
        if(s.State is not ("Submitted" or "Discrepancy"))throw Error("report","Already reviewed.",409);
        s.SupervisorId=Actor;s.Reviewed=Now;s.Feedback=Text(x.Reason,"reason");
        s.State=Request.Path.Value!.TrimEnd('/').EndsWith("/return",StringComparison.OrdinalIgnoreCase)?"Returned":"Confirmed";
        return await Write(j,s.State,x.Reason,s);
    }
}
