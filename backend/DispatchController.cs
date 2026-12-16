using Microsoft.AspNetCore.Mvc;
using Microsoft.AspNetCore.Authorization;
using Microsoft.EntityFrameworkCore;
using System.Security.Claims;

[ApiController,Authorize(Policy="SiteWorkspace"),Route("api/v1/site")]
public sealed partial class DispatchController(InfraDb db):ControllerBase {
    string Actor=>User.FindFirstValue(ClaimTypes.NameIdentifier)!;
    [HttpGet]
    public async Task<Envelope> Workspace(){
        db.ChangeTracker.QueryTrackingBehavior=QueryTrackingBehavior.NoTracking;
        var service=new DispatchService(db);
        await service.Load();
        var now=DateTimeOffset.UtcNow;
        var actor=Actor; var user=service.Users[actor];
        var duty=service.Grants.FirstOrDefault(g=>g.UserId==actor)?.Duty??"No current assignment";
        if(DemoJourney.Enabled)return await DemoJourney.Workspace(db,service,actor,duty);
        var admin=duty=="Registry";var vendor=user.Role=="VENDOR";
        var rows=service.Visible(actor).OrderBy(x=>x.Id).ToArray();
        var ids=rows.Select(x=>x.Id).ToHashSet();
        var photos=await db.Set<SitePhoto>().Where(x=>ids.Contains(x.ItemId))
            .OrderByDescending(x=>x.Submitted)
            .Select(x=>new{x.ItemId,x.AssignmentId,x.Stage,x.Revision,x.NeedsRetake,decision=x.Review==null?"Pending":x.Review.Decision}).ToArrayAsync();
        var packages=service.Packages.Values.Where(p=>rows.Any(x=>x.PackageId==p.Id)).ToArray();
        var projectIds=packages.Select(p=>p.ProjectId).ToHashSet();
        var firms=service.Vendors.Values.Where(v=>admin||packages.Any(p=>p.VendorId==v.Id)||v.UserId==actor).OrderBy(v=>v.Id).ToArray();
        var deliveries=await db.Set<SiteDelivery>().Where(x=>ids.Contains(x.ItemId)).ToListAsync();
        var units=await db.Set<PlantUnit>().ToListAsync();
        var checks=await db.Set<SiteMilestone>().AsNoTracking().ToListAsync();
        var events=await db.Set<SiteEvent>().AsNoTracking().Where(e=>admin||e.ItemId!=null&&ids.Contains(e.ItemId)).OrderByDescending(e=>e.At).ThenByDescending(e=>e.Id)
            .Select(e=>new{e.At,e.Action,e.Detail,e.Subject,e.ActorId,e.Version,e.Status,e.Reference}).ToListAsync();
        var notices=await db.Set<SiteNotice>().Where(n=>n.RecipientId==actor&&(n.Event.ItemId==null||ids.Contains(n.Event.ItemId)))
            .OrderBy(n=>n.ResolvedAt!=null).ThenByDescending(n=>n.Event.At).Select(n=>new{n.Id,n.Event.ItemId,n.Event.At,n.Event.Action,n.Event.Subject,n.Event.Detail,n.ReadAt,n.ResolvedAt}).ToListAsync();
        var parties=await db.Parties.ToDictionaryAsync(p=>p.Id);
        var crew=await (from w in db.Workers join a in db.WorkerVendorAssociations on w.Id equals a.WorkerId where a.AssociationStatus=="ACTIVE" select new{a.VendorId,w.FullName,w.JobRole}).ToListAsync();
        return Envelope.Ok(new{
            duty,user.FullName,user.Role,user.DutyStation,user.Department,asOf=now,
            directories=admin?parties.Values.Where(p=>p.Kind=="AUTHORITY").Select(p=>new{p.Name,departments=parties.Values.Where(y=>y.ParentId==p.Id).Select(y=>y.Name)}):null,
            accounts=admin?service.Users.Values.OrderBy(u=>u.FullName).Select(u=>new{u.Id,u.FullName,u.Department,u.DutyStation,u.Status,u.Role,u.LastLoginAt}):null,
            projects=service.Projects.Values.Where(p=>projectIds.Contains(p.Id)).OrderBy(p=>p.Id).Select(p=>new{
                p.Id,p.ProjectCode,p.ProjectName,p.PrimaryPincode,p.Region,p.ClientName,p.StartDate,p.TargetEndDate,
                manager=service.Users[p.ProjectManagerId!].FullName,department=parties[packages.First(y=>y.ProjectId==p.Id).DepartmentId].Name,
                budget=vendor?(decimal?)null:p.Budget,allocated=packages.Where(y=>y.ProjectId==p.Id).Sum(y=>y.Amount)
            }),
            companies=firms.Select(v=>new{v.Id,v.CompanyName,v.ContactPerson,v.Status,v.City,v.AddressLine,v.RegistrationNumber,profile=service.Profiles[v.Id],
                equipment=units.Where(u=>u.VendorId==v.Id),workers=crew.Where(w=>w.VendorId==v.Id).Select(w=>w.FullName),
                returned=service.Shifts.Count(s=>ids.Contains(s.ItemId)&&service.Packages[service.Items[s.ItemId].PackageId].VendorId==v.Id&&s.State=="Returned")}),
            rows=rows.Select(x=>{
                var p=service.Packages[x.PackageId];var zone=service.Zones[x.ZoneId];
                return new{x.Id,x.Version,x.Quantity,x.From,x.Until,x.Started,x.PermitRef,x.PermitUntil,x.Booking,x.ZoneId,x.AssignmentId,
                    p.ProjectId,p.VendorId,p.Drawing,p.Activity,p.Specification,p.Amount,p.Unit,zone.ZoneName,zone.CenterLatitude,zone.CenterLongitude,zone.BoundaryPolygonJson,
                    photos=duty is "Registry" or "Planner" or "Supervisor" or "Inspector" or "Contractor" ?
                        photos.Where(y=>y.ItemId==x.Id&&y.AssignmentId==x.AssignmentId).DistinctBy(y=>y.Stage):null,
                    state=service.State(x),reason=service.Block(x,now),done=service.Done(x),next=service.Latest(x)?.State,
                    deliveries=deliveries.Where(y=>y.ItemId==x.Id),checks=checks.Where(m=>m.ItemId==x.Id).Select(m=>new{m.Check,m.Due}),
                    prior=service.Links.Where(l=>l.ItemId==x.Id).Select(l=>service.Packages[service.Items[l.PriorId].PackageId].Activity),
                    shifts=service.Shifts.Where(s=>s.ItemId==x.Id).OrderByDescending(s=>s.At),
                    changes=service.Changes.Where(s=>s.ItemId==x.Id).OrderByDescending(s=>s.Revision)};
            }),events,notices});
    }

    [HttpPost("notices/{id:long}/read")]
    public async Task<Envelope> Read(long id){
        var n=await DemoJourney.Inbox(db,Actor).Include(x=>x.Event).SingleOrDefaultAsync(n=>n.Id==id&&n.RecipientId==Actor)??throw new ApiFailure("Unavailable",404);
        var s=new DispatchService(db);await s.Load();
        if(n.Event.ItemId!=null&&!s.Visible(Actor).Any(r=>r.Id==n.Event.ItemId))throw new ApiFailure("Unavailable",404);
        n.ReadAt??=DateTimeOffset.UtcNow;await db.SaveChangesAsync();return Envelope.Ok(n.ReadAt);
    }
    [HttpPost("commands/{verb}")]
    public async Task<IActionResult> Command(string verb,FieldCommand command){
        if(DemoJourney.Enabled)throw new ApiFailure("Use the full rehearsal for dispatch changes.",403);
        await using var tx=await db.Database.BeginTransactionAsync(System.Data.IsolationLevel.Serializable);
        await db.Database.ExecuteSqlRawAsync("DECLARE @r int; EXEC @r=sp_getapplock @Resource='dispatch-s06', @LockMode='Exclusive', @LockOwner='Transaction', @LockTimeout=5000; IF @r<0 THROW 51001,'Dispatch busy',1;");
        var service=new DispatchService(db);await service.Load(Actor);
        if(!service.Grants.Any(g=>g.UserId==Actor))throw new ApiFailure("Authority expired",403);
        var e=await db.Set<SiteEvent>().SingleOrDefaultAsync(e=>e.ActorId==Actor&&e.Operation==command.Operation);
        if(e!=null){
            if(!service.Grants.Any(g=>g.UserId==Actor&&g.Id==e.GrantId&&g.Revision==e.GrantRevision)||
                e.ItemId!=null&&!service.Visible(Actor).Any(x=>x.Id==e.ItemId))throw new ApiFailure("Authority expired",403);
            if(e.Digest!=DispatchService.Digest(verb,command))throw new ApiFailure("Operation already used for different input",409);
        }else{
            e=service.Apply(Actor,verb,command,DateTimeOffset.UtcNow,HttpContext.TraceIdentifier);
            await db.SaveChangesAsync();
        }
        await tx.CommitAsync();
        return StatusCode(e.Status,e.Status==200?Envelope.Ok(new{e.Action,e.Version,e.Reference},e.Detail):Envelope.Error(e.Detail,new{e.Reference,e.Version}));
    }
}
