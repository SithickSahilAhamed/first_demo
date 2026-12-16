using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;

[Route("api/v1/execution")]
public sealed partial class ExecutionController(InfraDb db,AuditService audit,SiteClock clock,SpatialDecision space)
    :SiteController(db,audit,clock,space)
{
    public record Allocate(string BookingId,string OrderId,string LineId,string ZoneId,string VendorId,string Priority,string Reason,string? Title=null,string? Description=null);
    public record Input(string Id,string Reason,string? Prior=null,string? BookingId=null,decimal? Quantity=null,string? Unit=null,
        string? Crew=null,string? Plant=null,string? Batch=null,string? Weather=null,string? Obstruction=null,string? Handover=null,
        int? IdleMinutes=null,string? ShiftId=null,int? Quote=null,string? Instruction=null,string? ReplaceId=null);
    sealed record Job(ExecutionBinding Run,DispatchItem Item,WorkAssignmentsRow Work,SiteBooking Slot,BoqLine Line);
    IQueryable<Job> Jobs(string project)=>from e in Db.Executions join i in Db.Set<DispatchItem>() on e.Id equals i.Id
        join a in Db.WorkAssignments on i.AssignmentId equals a.Id join b in Db.Bookings on e.BookingId equals b.Id
        join l in Db.Boq on e.LineId equals l.Id where e.ProjectId==project&&a.ProjectId==project&&b.ProjectId==project
        &&b.OrderId==i.OrderId&&b.VendorId==e.VendorId&&l.OrderId==b.OrderId select new Job(e,i,a,b,l);
    async Task<Job> FindJob(string id){
        var run=await Db.Executions.SingleOrDefaultAsync(r=>r.ProjectId==Project&&r.Id==id)??throw Error("id","Assignment unavailable.",404);
        var i=await Db.Set<DispatchItem>().SingleAsync(x=>x.Id==run.Id);
        var a=await Db.WorkAssignments.SingleAsync(a=>a.ProjectId==Project&&a.Id==i.AssignmentId);
        var b=await Booking(run.BookingId,false);
        var l=await Db.Boq.SingleAsync(l=>l.Id==run.LineId&&l.OrderId==b.OrderId);
        if(b.OrderId!=i.OrderId||b.VendorId!=run.VendorId||a.VendorId!=run.VendorId||b.Activity!=a.WorkType||b.ZoneId!=a.WorkZoneId)
            throw Error("assignment","Order or authorised scope changed.",409);
        return new(run,i,a,b,l);
    }
    // Identical BOQ references on an amended award carry prior consumption and certificates.
    async Task<Dictionary<string,string[]>> LineHistory(string project,IEnumerable<Job> jobs){
        var orders=jobs.Select(j=>j.Slot.OrderId).Distinct().ToArray();
        var awards=Db.Orders.IgnoreQueryFilters().Where(w=>w.ProjectId==project&&orders.Contains(w.Id)).Select(w=>w.AwardId);
        var refs=await (from l in Db.Boq.IgnoreQueryFilters() join w in Db.Orders.IgnoreQueryFilters() on l.OrderId equals w.Id
            where w.ProjectId==project&&awards.Contains(w.AwardId)&&w.IssuerId!=null
            select new{l.Id,w.AwardId,w.VendorId,l.Ref,l.Unit,w.Edition}).ToArrayAsync();
        var result=new Dictionary<string,string[]>();
        foreach(var lines in refs.GroupBy(l=>(l.AwardId,l.VendorId,l.Ref.ToUpperInvariant(),l.Unit))){
            foreach(var l in lines)result[l.Id]=lines.Where(x=>x.Edition<=l.Edition).Select(x=>x.Id).ToArray();
        }
        return result;
    }
    async Task<string[]> LineFamily(Job j)=>(await LineHistory(Project,[j])).GetValueOrDefault(j.Line.Id,[j.Line.Id]);
    async Task Manager(){
        Duty("MANAGER");
        if(!await Db.Projects.AnyAsync(p=>p.Id==Project&&p.ProjectManagerId==Actor))throw Error("manager","Responsible project manager required.",403);
    }
    void Contractor(Job j){
        if(G.Action!="SUBMIT"||G.AuditOnly||Db.VendorKey!=j.Run.VendorId||G.PartyId!=Db.PartyKey)
            throw Error("contractor","Assigned representative required.",403);
    }
    static DateOnly Day(DateTimeOffset t)=>DateOnly.FromDateTime(SiteClock.Local(t));
    static decimal Total(IEnumerable<CrewShift> rows)=>rows.Where(x=>!rows.Any(y=>y.CorrectsId==x.Id)).Sum(x=>x.Quantity);
    [HttpGet]
    public async Task<Envelope> Brief(string projectId){
        await Viewer(projectId);
        var jobs=await Jobs(projectId).AsNoTracking().ToArrayAsync();
        var ids=jobs.Select(j=>j.Run.Id).ToArray();
        var orderIds=jobs.Select(j=>j.Item.OrderId).ToArray();
        var tasks=await Db.SiteTasks.Where(t=>t.Status!="RESOLVED"&&Db.Executions.Any(e=>e.BookingId==t.BookingId&&ids.Contains(e.Id))).ToArrayAsync();
        var shifts=await Db.Set<CrewShift>().Where(s=>ids.Contains(s.ItemId)).OrderByDescending(s=>s.At).ThenByDescending(s=>s.Edition).ToArrayAsync();
        var edges=await Db.Set<StageGate>().Where(e=>ids.Contains(e.ItemId)).ToListAsync();
        var intervals=await Db.Intervals.Where(t=>ids.Contains(t.ItemId)).ToArrayAsync();
        var geos=await Db.Segments.Where(s=>Db.Bookings.Any(b=>b.SegmentId==s.Id&&orderIds.Contains(b.OrderId))).ToDictionaryAsync(s=>s.Id,s=>s.Name);
        var checks=await Db.Plans.Where(p=>orderIds.Contains(p.OrderId)).Select(p=>new{p.OrderId,p.Check,p.Views,p.Correction,p.Sequence}).ToArrayAsync();
        var permissions=await (from scope in Db.PermitScopes join permit in Db.SitePermits on scope.PermitId equals permit.Id
            where orderIds.Contains(scope.OrderId)&&permit.ProjectId==projectId
            select new{scope.OrderId,scope.OrderRevision,scope.SegmentId,scope.MapRevision,permit.Kind,permit.Status,permit.Start,permit.End,permit.Opens,permit.Closes,permit.Conditions}).ToArrayAsync();
        var changes=await Db.Set<ScopeChange>().Where(s=>ids.Contains(s.ItemId)).OrderByDescending(s=>s.Revision).ToArrayAsync();
        var notices=await Db.Set<SiteNotice>().Where(n=>n.RecipientId==Actor&&ids.Contains(n.Event.ItemId))
            .OrderByDescending(n=>n.Id).Take(20).Select(n=>new{n.Id,n.Event.Action,n.Event.Detail,n.Event.At,n.Event.Reference}).ToArrayAsync();
        var families=await LineHistory(projectId,jobs);
        var lineIds=families.Values.SelectMany(x=>x).Concat(jobs.Select(j=>j.Line.Id)).Distinct().ToArray();
        var used=await (from report in Db.Set<CrewShift>() join run in Db.Executions on report.ItemId equals run.Id
            where lineIds.Contains(run.LineId)&&report.State!="Draft"&&!Db.Set<CrewShift>().Any(c=>c.CorrectsId==report.Id)
            group report by run.LineId into g select new{line=g.Key,total=g.Sum(r=>r.Quantity)}).ToDictionaryAsync(x=>x.line,x=>x.total);
        var checksLog=await Db.Receipts.Where(c=>c.ProjectId==projectId&&ids.Contains(c.Target)&&c.Kind=="Execution.Dispatch"&&c.ActorId==Actor)
            .OrderByDescending(c=>c.CreatedAt).Take(100).Select(c=>new{c.Target,c.CreatedAt,c.Result}).ToListAsync();
        var choices=await (from b in Visible(projectId) join w in Db.Orders on b.OrderId equals w.Id join l in Db.Boq on w.Id equals l.OrderId
            join s in Db.Segments on b.SegmentId equals s.Id where b.Status=="RESERVED"&&w.Status=="ACCEPTED"&&!Db.Executions.Any(e=>e.BookingId==b.Id)
            select new{bookingId=b.Id,b.OrderId,b.ZoneId,b.VendorId,b.Revision,b.Start,b.End,b.Activity,b.SegmentId,w.Code,lineId=l.Id,l.Unit,l.Ref,segment=s.Name}).ToArrayAsync();
        var terms=await (from w in Db.Orders join t in Db.Terms on w.SourceId equals t.Id where orderIds.Contains(w.Id)
            select new{w.Id,w.Code,w.SourceId,t.DrawingId,t.DrawingDigest,w.MapRevision}).ToArrayAsync();
        return Envelope.Ok(new{now=Now,choices,notices,items=jobs.OrderBy(j=>j.Slot.Start).Select(j=>{
            var reports=shifts.Where(s=>s.ItemId==j.Run.Id).ToArray();
            var hours=intervals.Where(i=>i.ItemId==j.Run.Id).OrderBy(i=>i.BeginAt).ToArray();
            var current=reports.Where(r=>!reports.Any(n=>n.CorrectsId==r.Id)).ToArray();
            var pausedMinutes=hours.Zip(hours.Skip(1),(left,right)=>left.StopAt is DateTimeOffset stop?(right.BeginAt-stop).TotalMinutes:0).Sum();
            return new{j.Run.Id,j.Run.Revision,j.Slot.OrderId,j.Slot.SegmentId,j.Slot.ZoneId,j.Slot.Activity,j.Slot.VendorId,j.Slot.Lead,
                segment=geos.GetValueOrDefault(j.Slot.SegmentId),booking=j.Slot.Status,j.Slot.Start,j.Slot.End,j.Item.Started,j.Item.Hold,j.Item.Paused,j.Run.Ended,j.Run.LastReason,
                j.Work.AssignmentCode,j.Work.Status,j.Work.Priority,assignmentId=j.Work.Id,j.Line.Unit,limit=j.Line.Quantity,
                pausedMinutes,bookingId=j.Slot.Id,j.Slot.OrderRevision,j.Slot.MapRevision,
                reported=Total(reports.Where(s=>s.State!="Draft").ToArray()),remaining=Math.Max(0,j.Line.Quantity-families.GetValueOrDefault(j.Line.Id,[j.Line.Id]).Sum(id=>used.GetValueOrDefault(id))),confirmed=current.Where(s=>s.State=="Confirmed").Sum(s=>s.Quantity),
                decisions=checksLog.Where(c=>c.Target==j.Run.Id).Select(c=>System.Text.Json.JsonSerializer.Deserialize<System.Text.Json.JsonElement>(c.Result)).Where(c=>c.TryGetProperty("ready",out _)),
                predecessors=edges.Where(e=>e.ItemId==j.Run.Id&&ids.Contains(e.PriorId)).Select(e=>e.PriorId),
                open=hours.Any(h=>h.StopAt==null),hours,reports,corrections=current.Where(r=>r.State=="Returned"),
                permissions=permissions.Where(p=>p.OrderId==j.Slot.OrderId&&p.OrderRevision==j.Slot.OrderRevision&&p.MapRevision==j.Slot.MapRevision),
                plan=checks.Where(c=>c.OrderId==j.Slot.OrderId),order=terms.SingleOrDefault(o=>o.Id==j.Slot.OrderId),
                holds=tasks.Where(t=>t.BookingId==j.Slot.Id).Select(t=>t.Kind),variations=changes.Where(c=>c.ItemId==j.Run.Id).Select(c=>new{c.Revision,c.State,c.Extra,c.Instruction,c.Reason,amount=Db.VendorKey==null?c.Extra*j.Line.Rate:(decimal?)null,j.Line.Currency}),
                prerequisites=edges.Where(e=>e.ItemId==j.Run.Id).Select(e=>jobs.FirstOrDefault(x=>x.Run.Id==e.PriorId)?.Work.AssignmentCode??"External release required")};
        })});
    }
    [HttpPost("allocate"),HttpPost("/api/v1/work-assignments/from-reservation")]
    public async Task<Envelope> Assign(Allocate x){
        await Manager();
        var b=await Booking(x.BookingId);
        if(b.Status!="RESERVED"||b.End<=Now||await Db.Executions.AnyAsync(e=>e.BookingId==b.Id))throw Error("booking","Choose an unused future or current reservation.",409);
        if(b.OrderId!=x.OrderId||b.VendorId!=x.VendorId||b.ZoneId!=x.ZoneId||x.Priority is not ("LOW" or "MEDIUM" or "HIGH" or "CRITICAL"))
            throw Error("order","Match the accepted order, contractor, zone and priority.");
        var site=(await Locked([SpatialDecision.Window(b)],b))[0];
        await Free(site,b.Id);await Funding(site.Order);
        if(await Db.SiteTasks.AnyAsync(t=>t.BookingId==b.Id&&t.Status!="RESOLVED"))throw Error("site","Resolve outstanding access holds.");
        var w=site.Order;
        if(w.PreviousId!=null&&await Db.Set<ScopeChange>().AnyAsync(c=>Db.Set<DispatchItem>().Any(i=>i.Id==c.ItemId&&i.OrderId==w.PreviousId)&&
            (c.State=="Pending"||c.State=="SignedHeld")))throw Error("change","Revalidate the pending instruction on the earlier order.");
        var l=await Db.Boq.SingleOrDefaultAsync(l=>l.OrderId==w.Id&&l.Id==x.LineId)??throw Error("line","Select a signed BOQ line.");
        if(await Db.OrderLinks.AnyAsync(z=>z.OrderId==w.Id))throw Error("order","Reconcile the original linked assignment before allocating.",409);
        var text=Text(x.Reason,"reason");var now=Now;
        var a=new WorkAssignmentsRow{Id=Guid.NewGuid().ToString(),AssignmentCode="WA-"+Guid.NewGuid().ToString("N")[..12],
            WorkZoneId=b.ZoneId,VendorId=b.VendorId,ProjectId=Project,Description=string.IsNullOrWhiteSpace(x.Description)?null:Text(x.Description,"description",1000),Title=x.Title!=null?Text(x.Title,"title",255):w.Code+" · "+site.Land.Segment.Name,WorkType=b.Activity,
            PlannedStartDate=Day(b.Start),TargetEndDate=Day(b.End.AddTicks(-1)),Status="ASSIGNED",ReleaseStatus="PENDING_RELEASE",Priority=x.Priority,
            Instructions=text,CreatedBy=Actor,CreatedAt=DateTimeOffset.UtcNow,UpdatedAt=DateTimeOffset.UtcNow};
        var pack=new SitePackage{Id=Guid.NewGuid().ToString(),VendorId=b.VendorId,ProjectId=Project,DepartmentId=w.BuyerId,
            Activity=b.Activity,Drawing=w.ExtentId,Specification=w.SourceId,Unit=l.Unit,Amount=l.Amount};
        var r=new ExecutionBinding{BookingId=b.Id,ProjectId=Project,VendorId=b.VendorId,LineId=l.Id,ManagerGrant=G.Id,GrantRevision=G.Revision,LastReason=text};
        var item=new DispatchItem{Id=r.Id,PackageId=pack.Id,AssignmentId=a.Id,OrderId=w.Id,ZoneId=b.ZoneId,
            Booking=b.Id,From=b.Start,Until=b.End,MapDigest=b.Marker,Quantity=l.Quantity};
        Db.AddRange(a,pack,item,r);
        await Notice(new(r,item,a,b,l),"ALLOCATED",text);
        return await Finish(r,0,text,new{r.Id,r.Revision,a.AssignmentCode,assignmentId=a.Id,a.Status});
    }
    async Task Notice(Job j,string action,string detail,bool cascade=false){
        var e=new SiteEvent{ItemId=j.Run.Id,ActorId=Actor,GrantId=G.Id,GrantRevision=G.Revision,Subject=j.Work.AssignmentCode,
            Operation=Request.Headers["X-Operation-Id"].ToString()+(cascade?"/"+j.Run.Id.Replace("-",""):""),Digest=(string)HttpContext.Items["binding"]!,
            Reference=HttpContext.TraceIdentifier,Action=action,Detail=detail,Version=j.Run.Revision,At=Now,Status=200};
        Db.Add(e);
        var vendor=await Db.Vendors.SingleAsync(v=>v.Id==j.Run.VendorId);
        foreach(var user in new[]{vendor.UserId,j.Slot.Lead,j.Work.CreatedBy}.Where(x=>x!=null).Distinct())
            Db.Add(new SiteNotice{Event=e,RecipientId=user!});
    }
    async Task<Envelope> Write(Job j,string op,string reason,object? decision=null){
        j.Run.LastReason=Text(reason,"reason");j.Run.Revision++;j.Item.Version=j.Run.Revision;
        j.Work.UpdatedAt=DateTimeOffset.UtcNow;
        await Notice(j,op,j.Work.AssignmentCode+" · "+op);
        return await Finish(j.Run,j.Run.Revision-1,reason,new{j.Run.Id,j.Run.Revision,j.Work.Status,j.Item.Paused,message=op+" recorded."},
            new{j.Run,j.Item,j.Work.Status,j.Work.ReleaseStatus,decision});
    }
}
