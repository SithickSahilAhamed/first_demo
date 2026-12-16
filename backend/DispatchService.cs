using Microsoft.EntityFrameworkCore;
using System.Text.Json;
using System.ComponentModel.DataAnnotations;

public record FieldCommand(
    [Required,MaxLength(36)] string Id, int Version, [Required,MaxLength(72)] string Operation,
    [MaxLength(400)] string? Reason=null, string? Prior=null, decimal Quantity=0,
    string? Crew=null, string? Plant=null, string? Batch=null, string? Weather=null,
    string? Obstruction=null, string? Handover=null, int IdleMinutes=0, DateTimeOffset? From=null, DateTimeOffset? Until=null);

// The rehearsal is intentionally small. Read the complete contention set inside a SQL transaction,
// then project only authorised rows. All time comparisons use UTC instants.
public sealed class DispatchService(InfraDb db)
{
    public readonly Dictionary<string,DispatchItem> Items=[];
    public readonly Dictionary<string,SitePackage> Packages=[];
    public readonly Dictionary<string,WorkAssignmentsRow> Jobs=[];
    public readonly Dictionary<string,WorkZonesRow> Zones=[];
    public readonly Dictionary<string,ProjectsRow> Projects=[];
    public readonly Dictionary<string,VendorsRow> Vendors=[];
    public readonly Dictionary<string,UsersRow> Users=[];
    public readonly Dictionary<string,ContractorProfile> Profiles=[];
    public readonly List<ProjectVendorsRow> Associations=[];
    public readonly List<AccessGrant> Grants=[];
    public readonly List<StageGate> Links=[];
    public readonly List<CrewShift> Shifts=[];
    public readonly List<ScopeChange> Changes=[];
    public readonly List<SiteNotice> Notices=[];
    public async Task Load(string? recipient=null){
        async Task Read<T>(Dictionary<string,T> dict,Func<T,string> key) where T:class{
            foreach(var row in await db.Set<T>().ToListAsync()) dict.Add(key(row),row);
        }
        await Read(Items,x=>x.Id); await Read(Packages,x=>x.Id); await Read(Jobs,x=>x.Id);
        await Read(Zones,x=>x.Id); await Read(Projects,x=>x.Id); await Read(Vendors,x=>x.Id);
        await Read(Profiles,x=>x.VendorId); await Read(Users,x=>x.Id);
        Associations.AddRange(await db.ProjectVendors.ToListAsync());
        Grants.AddRange(await ScopePolicy.Live(db,DateTimeOffset.UtcNow).Where(x=>!x.AuditOnly).ToListAsync());
        Links.AddRange(await db.Set<StageGate>().ToListAsync());
        Shifts.AddRange(await db.Set<CrewShift>().ToListAsync());
        Changes.AddRange(await db.Set<ScopeChange>().ToListAsync());
        if(recipient!=null)Notices.AddRange(await db.Set<SiteNotice>().Include(n=>n.Event).Where(n=>n.RecipientId==recipient&&n.ResolvedAt==null).ToListAsync());
    }
    public WorkAssignmentsRow? Job(DispatchItem x)=>x.AssignmentId==null?null:Jobs[x.AssignmentId];
    public string State(DispatchItem x)=>x.Paused?"PAUSED":Job(x)?.Status??"PLANNED";
    public CrewShift? Latest(DispatchItem x)=>Shifts.Where(s=>s.ItemId==x.Id).MaxBy(s=>s.At);
    public ScopeChange? Change(DispatchItem x)=>Changes.Where(s=>s.ItemId==x.Id).MaxBy(s=>s.Revision);
    public decimal Done(DispatchItem x)=>Shifts.Where(s=>s.ItemId==x.Id&&s.State=="Confirmed").Sum(s=>s.Quantity);
    public bool Allowed(AccessGrant g, SitePackage p) =>
        g.Duty=="Registry" && g.Role=="PLATFORM_ADMIN" && g.Action=="ADMIN" ||
        g.ProjectId==p.ProjectId && (g.Role=="VENDOR" ?
            Vendors[p.VendorId].UserId==g.UserId && g.PartyId=="party-"+p.VendorId && Vendors[p.VendorId].Status=="ACTIVE" &&
            Associations.Any(a=>a.ProjectId==p.ProjectId&&a.VendorId==p.VendorId&&a.AssociationStatus=="ACTIVE")
            : g.PartyId==p.DepartmentId);
    public IEnumerable<DispatchItem> Visible(string actor)=>Items.Values.Where(x=>Grants.Any(g=>g.UserId==actor &&
        Allowed(g,Packages[x.PackageId]) && (g.Role!="VENDOR"||x.AssignmentId!=null)));
    public static string Map(WorkZonesRow z)=>IdentityService.Hash($"{z.Id}|{z.BoundaryPolygonJson}|{z.GeofenceRadiusMeters}");
    public string? Block(DispatchItem x,DateTimeOffset at){
        var p=Packages[x.PackageId];var z=Zones[x.ZoneId];var v=Vendors[p.VendorId];
        if(v.Status!="ACTIVE" || !Associations.Any(a=>a.ProjectId==p.ProjectId&&a.VendorId==v.Id&&a.AssociationStatus=="ACTIVE"))
            return "Registry officer · Verify contractor eligibility and project access";
        if(x.Hold!=null) return x.Hold;
        if(Change(x)?.State is "Pending" or "Written authority") return "Contract officer · Scope held until written decision and full revalidation";
        if(z.ProjectId!=p.ProjectId||Projects[p.ProjectId].Status!="ACTIVE"||z.Status!="ACTIVE"||x.MapDigest!=Map(z)||
           z.BoundaryPolygonJson==null||string.IsNullOrWhiteSpace(p.Drawing)||p.Amount<=0||x.Quantity<=0)
            return "Planner · Revalidate order, drawing and segment";
        if(x.PermitRef==null||!(x.PermitFrom<=at&&at<x.PermitUntil)) return "Permit issuer · Renew or verify the segment permit";
        if(x.Conflict!=null) return "Planner · "+x.Conflict;
        // No successor may rely on a simulated signature or a manager's edit.
        if(Links.Any(l=>l.ItemId==x.Id)) return "Engineer and receiving contractor · Technical release and handover still required";

        if(Items.Values.Any(o=>o!=x && (o.Started!=null||o.Booking!=null&&o.From<x.Until&&x.From<o.Until)&&Overlaps(z,Zones[o.ZoneId])))
            return "Planner · Another crew holds this area";
        if(x.Booking==null||at<x.From||at>=x.Until) return "Planner · Reserve a current access window";
        var a=Job(x);
        if(a==null) return "Planner · Assign this package";
        if(a.VendorId!=p.VendorId||a.ProjectId!=p.ProjectId||a.WorkZoneId!=z.Id||a.Instructions!=p.Drawing||a.Title!=p.Activity)
            return "Planner · Order revision changed";
        if(a.Status=="REJECTED") return "Planner · Review declined work";
        if(x.AcceptedBy!=v.UserId||a.Status is not ("ACCEPTED" or "IN_PROGRESS")) return "Contractor · Accept this assignment";
        return null;
    }
    static bool Overlaps(WorkZonesRow a,WorkZonesRow b){
        if(a.Id==b.Id||a.CenterLatitude==null||a.CenterLongitude==null||b.CenterLatitude==null||b.CenterLongitude==null)return true;
        double dx=(double)(a.CenterLongitude-b.CenterLongitude).Value*90000,dy=(double)(a.CenterLatitude-b.CenterLatitude).Value*110000;
        return Math.Sqrt(dx*dx+dy*dy)<=a.GeofenceRadiusMeters+b.GeofenceRadiusMeters;
    }
    static void Check(bool valid,string why="The task changed. Reload and review.",int status=422){
        if(!valid) throw new ApiFailure(why,status);
    }
    public static string Digest(string action,FieldCommand cmd)=>IdentityService.Hash(action+JsonSerializer.Serialize(cmd));
    public SiteEvent Apply(string actor,string action,FieldCommand cmd,DateTimeOffset now,string reference){
        var capability=action switch{
            "enable" or "suspend" => ("Registry","PLATFORM_ADMIN","ADMIN"),
            "assign" or "freeze" or "reschedule" => ("Planner","PROJECT_MANAGER","MANAGE"),
            "link"=>("Planner","PROJECT_MANAGER","MANAGE"),
            "accept" or "decline" or "start" or "report" or "pause" or "resume" or "propose" or "receive"=>("Contractor","VENDOR","SUBMIT"),
            "confirm" or "return"=>("Supervisor","FIELD_ENGINEER","REVIEW"),
            "authorise" or "reject"=>("Contract officer","PROJECT_MANAGER","MANAGE"),
            _=>throw new ApiFailure("Unknown command",400)
        };
        bool registry=capability.Item1=="Registry";
        var item=registry?null:Items.GetValueOrDefault(cmd.Id)??throw new ApiFailure("Unavailable",404);
        var pack=item==null?null:Packages[item.PackageId];
        var g=Grants.SingleOrDefault(a=>a.UserId==actor&&a.Duty==capability.Item1&&a.Role==capability.Item2&&a.Action==capability.Item3&&
            a.ValidFrom<=now&&now<a.ValidTo&&(pack==null?a.Scope=="PLATFORM":Allowed(a,pack)))??throw new ApiFailure("No mandate for this action",403);
        if(action=="link")Check(g.ApprovalRef.StartsWith("PLAN-"),"Planning mandate required",403);
        var e=new SiteEvent{ActorId=actor,ItemId=item?.Id,GrantId=g.Id,GrantRevision=g.Revision,Subject=cmd.Id,
            Operation=cmd.Operation,Digest=Digest(action,cmd),Reference=reference,Action=action,At=now,Status=200,Detail=cmd.Reason?.Trim()??""};
        var recipients=new HashSet<string>();
        void Reason()=>Check(e.Detail.Length>=4,"Record a specific reason or written reference.");
        if(registry){
            var profile=Profiles.GetValueOrDefault(cmd.Id)??throw new ApiFailure("Unavailable",404);
            Check(cmd.Version==profile.Version,"Stale company record",409);
            var company=Vendors[cmd.Id];
            Check(action=="enable"?company.Status=="VERIFIED":company.Status=="ACTIVE");
            Reason();
            company.Status=action=="enable"?"ACTIVE":"SUSPENDED";
            company.UpdatedAt=now;e.Version=++profile.Version;
            foreach(var p in Packages.Values.Where(p=>p.VendorId==company.Id)) recipients.Add(Projects[p.ProjectId].ProjectManagerId!);
            if(action=="suspend")foreach(var held in Items.Values.Where(i=>Packages[i.PackageId].VendorId==company.Id)){
                held.Hold="Registry officer · Contractor suspended. Site review required";held.Version++;
            }
        }else{
            var x=item!;var p=pack!;var a=Job(x);var vendor=Vendors[p.VendorId];var state=State(x);
            Check(x.Version==cmd.Version,"Revision changed. Refresh the register.",409);
            var last=Latest(x);var change=Change(x);
            var manager=Projects[p.ProjectId].ProjectManagerId!;
            var to=action switch{"report"=>"Supervisor","propose"=>"Contract officer","accept" or "decline" or "start" or "pause" or "resume" or "receive"=>"Planner",_=>"Contractor"};
            foreach(var r in Grants.Where(r=>r.Duty==to&&Allowed(r,p)))recipients.Add(r.UserId);
            switch(action){
                case "assign":
                    Check(state=="PLANNED"&&manager==actor&&vendor.Status=="ACTIVE"&&Associations.Any(v=>v.VendorId==vendor.Id&&v.ProjectId==p.ProjectId&&v.AssociationStatus=="ACTIVE"),"An enabled project contractor and unassigned package are required.");
                    a=new(){Id="wo-"+x.Id,AssignmentCode="WO-"+x.Id,ProjectId=p.ProjectId,WorkZoneId=x.ZoneId,VendorId=p.VendorId,Title=p.Activity,WorkType=p.Activity,Instructions=p.Drawing,Description=p.Specification,
                        PlannedStartDate=DateOnly.FromDateTime(x.From.UtcDateTime),TargetEndDate=DateOnly.FromDateTime(x.Until.UtcDateTime),Priority="HIGH",Status="ASSIGNED",CreatedBy=actor,CreatedAt=now,UpdatedAt=now,ReleaseStatus="PENDING_RELEASE"};
                    Jobs.Add(a.Id,a);db.Add(a);x.AssignmentId=a.Id;
                    break;
                case "accept": case "decline":
                    Check(state=="ASSIGNED");
                    if(action=="accept"){a!.Status="ACCEPTED";x.AcceptedBy=actor;}
                    else {Reason();a!.Status="REJECTED";a.RejectionReason=e.Detail;}
                    break;
                case "start": case "resume":
                    if(action=="resume") Reason();
                    var reason=Block(x,now);
                    if(reason!=null||state!=(action=="start"?"ACCEPTED":"PAUSED")){
                        e.Detail=reason??"Contractor · Review current work state";e.Status=422;break;
                    }
                    x.Started??=now;x.Paused=false;a!.Status="IN_PROGRESS";a.ActualStartDate??=DateOnly.FromDateTime(now.UtcDateTime);
                    break;
                case "pause":
                    Check(state=="IN_PROGRESS");Reason();x.Paused=true;break;
                case "receive":
                    Check(state=="IN_PROGRESS"&&Block(x,now)==null,"Active authorised work required.");
                    Reason();
                    Check(cmd.Quantity is >0 and <=100000&&decimal.Round(cmd.Quantity,2)==cmd.Quantity&&
                        !string.IsNullOrWhiteSpace(cmd.Batch)&&cmd.Batch.Length<=100&&cmd.Plant is "kg" or "m³" or "L" or "m" or "units","Check material, batch, quantity and unit.");
                    db.Add(new SiteDelivery{Id=IdentityService.Hash(actor+":"+cmd.Operation)[..32],ItemId=x.Id,Material=e.Detail,
                        Batch=cmd.Batch!.Trim(),Quantity=cmd.Quantity,Unit=cmd.Plant!,Received=now,ReceiverId=actor});
                    e.Detail+=$" · {cmd.Quantity} {cmd.Plant} · {cmd.Batch}";
                    break;
                case "report":
                    Check(state=="IN_PROGRESS"&&Block(x,now)==null&&last?.State!="Submitted","Resolve outstanding checks before reporting.");
                    Check(cmd.Quantity is >=0 and <=100000 && decimal.Round(cmd.Quantity,2)==cmd.Quantity&&cmd.IdleMinutes is >=0 and <=1440 &&
                        new[]{cmd.Crew,cmd.Plant,cmd.Batch,cmd.Weather,cmd.Obstruction,cmd.Handover}.All(t=>!string.IsNullOrWhiteSpace(t)&&t.Length<=200),"Complete all shift fields and check quantity and downtime.");
                    var shift=new CrewShift{Id=IdentityService.Hash(actor+":"+cmd.Operation)[..32],ItemId=x.Id,AuthorId=actor,PriorId=last?.Id,
                        CorrectsId=last?.State=="Returned"?last.Id:null,At=now,Quantity=cmd.Quantity,Crew=cmd.Crew!,Plant=cmd.Plant!,Batch=cmd.Batch!,
                        Weather=cmd.Weather!,Obstruction=cmd.Obstruction!,Handover=cmd.Handover!,IdleMinutes=cmd.IdleMinutes};
                    Shifts.Add(shift);db.Add(shift);e.Detail=$"{cmd.Quantity} {p.Unit} submitted for independent review";break;
                case "return":case "confirm":
                    Check(last?.State=="Submitted"&&last.AuthorId!=actor,"Independent review of a submitted shift required.");
                    Reason();
                    if(action=="confirm")Check(Done(x)+last!.Quantity<=x.Quantity&&Block(x,now)==null,"Scope exceeded or held. Return for correction.");
                    last!.State=action=="confirm"?"Confirmed":"Returned";last.SupervisorId=actor;last.Reviewed=now;last.Feedback=e.Detail;
                    recipients.Add(manager);break;
                case "propose":
                    Check(state is "ACCEPTED" or "IN_PROGRESS" or "PAUSED" && (change==null||change.State=="Rejected") &&cmd.Quantity is >0 and <=100000&&decimal.Round(cmd.Quantity,2)==cmd.Quantity);
                    Reason();
                    var proposal=new ScopeChange{ItemId=x.Id,AuthorId=actor,Revision=(change?.Revision??0)+1,Extra=cmd.Quantity,Reason=e.Detail};
                    Changes.Add(proposal);db.Add(proposal);recipients.Add(manager);break;
                case "authorise":case "reject":
                    Reason();Check(change?.State=="Pending"&&change.AuthorId!=actor&&manager!=actor,"Independent written authority required.");
                    change!.OfficerId=actor;change.Instruction=e.Detail;change.State=action=="reject"?"Rejected":"Written authority";
                    recipients.Add(manager);break;
                case "link":
                    Check(x.Started==null&&cmd.Prior!=null&&Items.ContainsKey(cmd.Prior),"Missing or invalid predecessor.");
                    var prior=Items[cmd.Prior!];
                    Check(prior.ZoneId==x.ZoneId&&prior.Id!=x.Id&&!Links.Any(l=>l.PriorId==prior.Id&&l.ItemId==x.Id),"Choose another activity on this segment.");
                    Check(!Downstream(x.Id).Contains(prior.Id),"Dependency cycle.");
                    Check(prior.Until<=x.From,"Predecessor finishes after the successor starts.");
                    var gate=new StageGate{ItemId=x.Id,PriorId=prior.Id};Links.Add(gate);db.Add(gate);e.Detail="Requires "+Packages[prior.PackageId].Activity;
                    break;
                case "reschedule":
                    Reason();Check(x.Started==null&&cmd.From<cmd.Until&&cmd.Until>now&&cmd.From>=x.PermitFrom&&cmd.Until<=x.PermitUntil,"Check booking dates and permit coverage.");
                    Check(!Links.Any(l=>l.ItemId==x.Id&&Items[l.PriorId].Until>cmd.From||l.PriorId==x.Id&&Items[l.ItemId].From<cmd.Until),"A linked activity overlaps this window.");
                    Check(!Items.Values.Any(o=>o!=x&&Overlaps(Zones[x.ZoneId],Zones[o.ZoneId])&&(o.Started!=null||o.Booking!=null&&o.From<cmd.Until&&cmd.From<o.Until)),"Conflicting booking. Prior window retained.",409);
                    Check(x.Conflict==null,"The external reservation needs issuer review.");
                    x.From=cmd.From!.Value;x.Until=cmd.Until!.Value;x.Booking="QA-"+cmd.Operation;break;
                case "freeze":
                    Reason();
                    foreach(var id in Downstream(x.Id).Append(x.Id)){
                        var target=Items[id];target.Hold="Planner · Site review required. "+e.Detail;
                        if(id!=x.Id){
                            target.Version++;
                            var alert=new SiteEvent{ItemId=id,Subject=id,ActorId=actor,GrantId=g.Id,GrantRevision=g.Revision,At=now,Version=target.Version,Action="freeze",Detail=target.Hold,
                                Reference=reference,Status=200,Digest=e.Digest,Operation=IdentityService.Hash(cmd.Operation+":"+id)};
                            db.Add(alert);
                            if(target.AssignmentId!=null) Notify(alert,Vendors[Packages[target.PackageId].VendorId].UserId!);
                        }
                    }
                    break;
            }
            if(e.Status==200){
                x.Version++; if(a!=null)a.UpdatedAt=now;
                foreach(var n in Notices.Where(n=>n.Event.ItemId==x.Id&&n.RecipientId==actor&&n.ResolvedAt==null&&Resolves(action,n.Event.Action))) n.ResolvedAt=now;
            }
            e.Version=x.Version;
            if(e.Detail=="")e.Detail=p.Activity+" · "+State(x).Replace('_',' ');
        }
        db.Add(e);
        foreach(var recipient in recipients.Where(r=>r!=actor))Notify(e,recipient);
        return e;
    }
    static bool Resolves(string action,string prior)=>action switch{
        "accept" or "decline"=>prior=="assign","confirm" or "return"=>prior=="report",
        "report"=>prior=="return","authorise" or "reject"=>prior=="propose",_=>false};
    public void Notify(SiteEvent e,string recipient){
        var n=new SiteNotice{Event=e,RecipientId=recipient};Notices.Add(n);db.Add(n);
    }
    HashSet<string> Downstream(string root){
        var found=new HashSet<string>();var queue=new Queue<string>();queue.Enqueue(root);
        while(queue.TryDequeue(out var id))foreach(var l in Links.Where(l=>l.PriorId==id))if(found.Add(l.ItemId))queue.Enqueue(l.ItemId);
        return found;
    }
}
