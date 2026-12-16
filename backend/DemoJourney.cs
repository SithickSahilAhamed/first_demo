using Microsoft.EntityFrameworkCore;
using System.Linq.Expressions;

// Only the local, five-presenter rehearsal uses this view. Keep the full QA dataset intact.
internal static class DemoJourney {
    internal static bool Enabled => Bootstrap.Demo && Environment.GetEnvironmentVariable("INFRAPULSE_JOURNEY")=="P01";
    internal static readonly string[] Presenters=["arun","vijay","meera","banu","iqbal"];
    internal const string Excavation="P01-A1-0";
    internal const string Paving="P01-A1-1";

    internal static bool Allows(string actor) => !Enabled || Presenters.Contains(actor);

    internal static IQueryable<SitePhoto> Photos(InfraDb db) {
        var query=db.Set<SitePhoto>().AsQueryable();
        return Enabled?query.Where(p=>p.ItemId==Excavation&&p.Stage=="After"):query;
    }

    static readonly string[] Steps=["assign","accept","start","receive","report","return","confirm"];
    static readonly Expression<Func<SiteEvent,bool>> Relevant=e=>
        e.ItemId==Excavation && (Steps.Contains(e.Action) ||
            e.Action.StartsWith("Photo ") && (e.Detail.StartsWith("After photo ") ||
                e.Action=="Photo returned" && e.Detail.StartsWith("During photo v1 "))) ||
        e.ItemId==Paving && (e.Action=="assign" || e.Action=="accept" || e.Action=="start");

    internal static IQueryable<SiteNotice> Inbox(InfraDb db,string actor) {
        var notices=db.Set<SiteNotice>().Where(n=>n.RecipientId==actor);
        if(!Enabled)return notices;
        var events=db.Set<SiteEvent>().Where(Relevant);
        return notices.Where(n=>events.Any(e=>e.Id==n.EventId));
    }

    internal static async Task<Envelope> Workspace(InfraDb db,DispatchService s,string actor,string duty) {
        if(!Allows(actor))throw new ApiFailure("Choose a presentation role.",403);
        var user=s.Users[actor];
        var all=s.Visible(actor).Where(x=>s.Packages[x.PackageId].ProjectId=="P01").ToArray();
        if(all.Length==0)throw new ApiFailure("No current assignment on this project.",403);
        var project=s.Projects["P01"];
        var packages=all.Select(x=>s.Packages[x.PackageId]).DistinctBy(p=>p.Id).ToArray();
        var vendor=duty=="Contractor";
        var quantity=all.Sum(x=>x.Quantity);
        var progress=quantity==0?0:Math.Round(100*all.Sum(x=>s.Done(x))/quantity,1);
        var items=all.Where(x=>duty!="Accounts" && x.Id==(actor=="banu"?Paving:Excavation)).ToArray();
        var ids=items.Select(x=>x.Id).ToArray();
        var eventQuery=db.Set<SiteEvent>().Where(Relevant).Where(e=>ids.Contains(e.ItemId!));
        var events=await eventQuery.OrderByDescending(e=>e.At).ThenByDescending(e=>e.Id)
            .Select(e=>new{e.At,e.Action,e.Detail,e.Subject,e.ActorId,e.Version,e.Status,e.Reference}).ToArrayAsync();
        var notices=await Inbox(db,actor).Where(n=>ids.Contains(n.Event.ItemId!))
            .OrderBy(n=>n.ResolvedAt!=null).ThenByDescending(n=>n.Event.At)
            .Select(n=>new{n.Id,n.Event.ItemId,n.Event.At,n.Event.Action,n.Event.Subject,n.Event.Detail,n.ReadAt,n.ResolvedAt}).ToArrayAsync();
        var photos=await Photos(db).Where(p=>ids.Contains(p.ItemId)).OrderByDescending(p=>p.Submitted)
            .Select(p=>new{p.ItemId,p.AssignmentId,p.Stage,p.Revision,p.NeedsRetake,decision=p.Review==null?"Pending":p.Review.Decision}).ToArrayAsync();
        var deliveries=await db.Set<SiteDelivery>().Where(y=>ids.Contains(y.ItemId))
            .Select(y=>new{y.ItemId,y.Received,y.Material,y.Quantity,y.Unit,y.Batch}).ToArrayAsync();
        var now=DateTimeOffset.UtcNow;
        return Envelope.Ok(new{
            journey=true,duty,user.FullName,user.Role,user.DutyStation,user.Department,asOf=now,
            projects=new[]{new{project.Id,project.ProjectName,project.ProjectCode,project.PrimaryPincode,project.Region,
                project.ClientName,project.StartDate,project.TargetEndDate,progress,
                budget=vendor?(decimal?)null:project.Budget,allocated=vendor?(decimal?)null:packages.Sum(y=>y.Amount)}},
            segments=duty=="Planner"?all.Where(x=>x.PackageId==s.Items[Excavation].PackageId).OrderBy(x=>x.Id).Select(x=>{
                var zone=s.Zones[x.ZoneId];
                return new{x.ZoneId,x.Quantity,x.Id,zone.ZoneName,zone.BoundaryPolygonJson,zone.CenterLongitude};
            }):null,
            companies=items.Select(x=>s.Vendors[s.Packages[x.PackageId].VendorId]).Select(v=>new{v.Id,v.CompanyName}),
            rows=items.Select(x=>{
                var p=s.Packages[x.PackageId];var zone=s.Zones[x.ZoneId];
                return new{x.Id,x.Version,x.Quantity,x.Until,x.ZoneId,p.ProjectId,p.VendorId,p.Activity,p.Specification,p.Unit,
                    zone.ZoneName,zone.CenterLongitude,zone.BoundaryPolygonJson,
                    state=s.State(x),reason=s.Block(x,now),done=s.Done(x),next=s.Latest(x)?.State,
                    photos=photos.Where(y=>y.ItemId==x.Id&&y.AssignmentId==x.AssignmentId).Take(1),
                    prior=s.Links.Where(l=>l.ItemId==x.Id).Select(l=>s.Packages[s.Items[l.PriorId].PackageId].Activity),
                    deliveries=deliveries.Where(y=>y.ItemId==x.Id),
                    shifts=s.Shifts.Where(y=>y.ItemId==x.Id).OrderByDescending(y=>y.At)
                        .Select(y=>new{y.Id,y.At,y.AuthorId,y.CorrectsId,y.Quantity,y.State,y.Feedback,y.SupervisorId})};
            }),events,notices});
    }
}
