using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;
using System.Text.Json;

public abstract class SiteController(InfraDb db,AuditService audit,SiteClock clock,SpatialDecision decision)
    :OrderBoundController(db,audit)
{
    protected readonly SpatialDecision Space=decision;
    protected DateTimeOffset Now=>clock.Now;
    protected bool Sandbox=>clock.Test;
    protected static readonly string[] Duties=["PLANNER","MANAGER","COORDINATOR","VERIFIER","LEAD","EMERGENCY","ISSUER","ENGINEER"];
    protected async Task Viewer(string project){
        if(Db.VendorKey==null)await ReadAccess(project,Duties);
        else if(!await Mine().AnyAsync(g=>g.ProjectId==project&&g.Action=="SUBMIT"))throw Error("projectId","Unavailable.",404);
    }
    protected IQueryable<SiteBooking> Visible(string project)=>Db.Bookings.Where(b=>b.ProjectId==project&&
        Db.Orders.Any(w=>w.Id==b.OrderId&&(Db.VendorKey==null||w.VendorId==Db.VendorKey)));
    protected async Task<SiteBooking> Booking(string id,bool version=true){
        var b=await Visible(Project).SingleOrDefaultAsync(x=>x.Id==id)??throw Error("id","Booking unavailable.",404);
        if(version)Version(b.Revision);
        return b;
    }
    protected async Task<WorkOrder> Accepted(string id,int revision){
        var w=await Db.Orders.SingleOrDefaultAsync(o=>o.Id==id&&o.ProjectId==Project)??throw Error("orderId","Order unavailable.",404);
        if(w.Revision!=revision||w.Status!="ACCEPTED"||w.Snapshot==null||w.CommitmentId==null)
            throw Error("orderRevision","Reload the current accepted revision.",409);
        await ValidateOrder(w);await Signed(w);
        await CheckSigner(w.GrantId,w.GrantVersion,"ISSUER",w.IssuerId);
        var r=await Db.Replies.Where(z=>z.OrderId==id&&z.Decision=="ACCEPT").OrderByDescending(z=>z.Edition).FirstOrDefaultAsync();
        var now=DateTimeOffset.UtcNow;
        if(r==null||!await ScopePolicy.Live(Db,now).AnyAsync(g=>g.ProjectId==Project&&g.Id==r.GrantId&&g.UserId==r.ActorId&&g.Revision==r.GrantVersion&&
            !g.AuditOnly&&g.Action=="SUBMIT"&&Db.Parties.Any(p=>p.Id==g.PartyId&&p.VendorId==w.VendorId)&&
            Db.Qualifications.Any(q=>q.PartyId==g.PartyId&&q.ProjectId==Project&&q.RepresentativeId==r.ActorId&&q.Status=="VERIFIED"))||
            await Db.TermHolds.AnyAsync(h=>h.ConfirmedBy==null&&Db.Orders.Any(o=>o.Id==h.OrderId&&o.AwardId==w.AwardId))||
            !await Db.OrderMilestones.AnyAsync(m=>m.OrderId==id))
            throw Error("orderId","Renew vendor representation, plan and affected decisions.");
        return w;
    }
    protected async Task Lead(string user,string party){
        if(!await ScopePolicy.Live(Db,DateTimeOffset.UtcNow).AnyAsync(g=>g.ProjectId==Project&&g.PartyId==party&&g.Duty=="LEAD"&&g.UserId==user&&!g.AuditOnly))
            throw Error("lead","Assign an active site lead.");
    }
    protected async Task<EvaluatedSite> Evaluate(SiteWindow x){
        var w=await Accepted(x.OrderId,x.OrderRevision);
        if(w.MapRevision!=x.MapRevision)throw Error("mapRevision","Reopen the approved map.",409);
        if(w.VendorId!=x.VendorId||x.Activity!=w.Activity||x.TimeZone!=SiteClock.Zone||!SpatialDecision.Inside(x.Start,x.End,w.Start,w.End))
            throw Error("window","Check contractor, activity and an ordered window within the site dates in Asia/Kolkata.");
        var policy=await Db.PermitPolicies.SingleOrDefaultAsync(p=>p.OrderId==w.Id)??throw Error("policy","Manager must define the required permits and lead.");
        await CheckSigner(policy.GrantId,policy.GrantVersion,"MANAGER",policy.Officer);
        await Lead(policy.Lead,w.BuyerId);
        var land=await Space.Land(w.ExtentId,x.SegmentId);
        var m=land.Map;
        if(m.Mode!=x.Mode||m.Mode is not ("ZONE" or "SEGMENT")||m.Access=="REVIEW"||m.Endpoints=="REVIEW"||
            !await Db.WorkZones.AnyAsync(z=>z.Id==m.ZoneId&&z.Status=="ACTIVE")||
            m.Mode=="SEGMENT"&&m.Access!="SEPARATE")throw Error("mode","Independent access and approved policy required.");
        if(x.SegmentId!=w.SegmentId){
            var parent=await Db.Segments.SingleAsync(s=>s.Id==w.SegmentId);
            if(m.Mode!="SEGMENT"||land.Segment.Start<parent.Start||land.Segment.End>parent.End||!await Space.Covers(parent.Shape,land.Area))
                throw Error("segmentId","Use a fully contained approved split.");
        }
        await Space.GuardExclusions(land);
        return new(w,land,x,policy);
    }
    protected async Task<EvaluatedSite[]> Locked(SiteWindow[] windows,SiteBooking? old=null){
        var proposed=new List<string>();
        if(old!=null)proposed.AddRange(await Db.Cells.Where(c=>c.BookingId==old.Id).Select(c=>c.Resource).ToArrayAsync());
        foreach(var w in windows){
            var order=await Db.Orders.SingleOrDefaultAsync(o=>o.Id==w.OrderId&&o.ProjectId==Project)??throw Error("orderId","Order unavailable.",404);
            proposed.AddRange((await Space.Land(order.ExtentId,w.SegmentId)).Keys);
        }
        await Space.Lock(proposed);
        // The decision guard holds the grant application lock and SERIALIZABLE reads throughout.
        var list=new List<EvaluatedSite>();
        foreach(var w in windows){
            var checkedSite=await Evaluate(w);
            if(checkedSite.Land.Keys.Except(proposed).Any())throw Error("revision","Footprint changed. Reload.",409);
            list.Add(checkedSite);
        }
        return list.ToArray();
    }
    protected async Task Free(EvaluatedSite site,string? except=null){
        var result=await Space.Check(site,except);
        if(!result.Ready)throw new ApiFailure(result.Message,409,new{result.Code,field="window",result.Owner,result.Next,result.Reference});
    }
    protected async Task<object> Register(string projectId,bool permits){
        await Viewer(projectId);
        var vendor=Db.VendorKey!=null;
        var all=Visible(projectId);var ids=all.Select(x=>x.Id);
        var orders=Db.Orders.Where(w=>w.ProjectId==projectId&&w.Status=="ACCEPTED");
        var policies=Db.PermitPolicies.Where(p=>orders.Any(o=>o.Id==p.OrderId));
        var maps=Db.Extents.Where(m=>m.ProjectId==projectId&&orders.Any(w=>w.ExtentId==m.Id));
        var scopes=Db.PermitScopes.Where(s=>Db.Orders.Any(w=>w.Id==s.OrderId&&w.ProjectId==projectId));
        var now=Now;
        var bookings=await all.OrderByDescending(b=>b.CreatedAt).ToArrayAsync();
        var grants=ScopePolicy.Live(Db,DateTimeOffset.UtcNow).Where(g=>g.ProjectId==projectId&&g.PartyId==Db.PartyKey&&!g.AuditOnly);
        return new{now,zone=SiteClock.Zone,bookings,
            orders=await orders.Select(w=>new{w.Id,w.Revision,w.Code,w.Activity,w.VendorId,w.ExtentId,w.SegmentId,w.MapRevision,w.Start,w.End,w.BuyerId}).ToArrayAsync(),
            maps=await maps.Select(m=>new{m.Id,m.ZoneId,m.Edition,m.Mode,m.Side,m.Access,m.Endpoints,m.Status,m.Buffer,m.Geometry}).ToArrayAsync(),
            segments=await Db.Segments.Where(s=>maps.Any(m=>m.Id==s.ExtentId)).Select(s=>new{s.Id,s.Name,s.Start,s.End,s.ExtentId,s.Geometry}).ToArrayAsync(),
            policies=await policies.ToArrayAsync(),leads=await grants.Where(g=>g.Duty=="LEAD").Select(g=>g.UserId).ToArrayAsync(),
            permits=await Db.SitePermits.Where(p=>p.ProjectId==projectId&&scopes.Any(s=>s.PermitId==p.Id))
                .Select(p=>new{p.Id,p.Reference,p.Kind,p.IssuerId,p.VendorId,p.Edition,p.PreviousId,p.Activity,p.Status,p.Start,p.End,p.Opens,p.Closes,
                    p.Conditions,p.Revision,p.Lead,p.Verifier,p.SignedAt,p.Reason,p.DocumentId,digest=Db.PermitFiles.Where(f=>f.Id==p.DocumentId).Select(f=>f.Digest).Single()}).ToArrayAsync(),
            scopes=await scopes.ToArrayAsync(),tasks=await Db.SiteTasks.Where(t=>ids.Contains(t.BookingId)).Select(t=>new{t.Id,t.BookingId,t.Kind,t.Owner,t.Status,t.Due,t.EscalateAt,t.Response,t.Revision,t.AcknowledgedAt,t.RespondedAt}).ToArrayAsync(),
            history=await Db.Occupancy.Where(e=>ids.Contains(e.BookingId)).OrderBy(e=>e.CreatedAt).ToArrayAsync(),
            emergencies=await Db.Emergencies.Where(e=>ids.Contains(e.BookingId)).Select(e=>new{e.Id,e.Incident,e.Recorded,e.Area,e.Reason,e.Response,e.ReassessedAt,e.Revision,e.Until,e.BookingId}).ToArrayAsync(),
            alerts=await Db.BookingAlerts.Where(n=>n.Recipient==Actor&&ids.Contains(n.BookingId)).ToListAsync(),
            links=await Db.OrderLinks.Where(l=>orders.Any(w=>w.Id==l.OrderId)).ToArrayAsync(),
            features=await Db.Features.Where(f=>!vendor&&maps.Any(m=>m.Id==f.ExtentId)).Select(f=>new{f.ExtentId,f.Kind,f.Name}).ToArrayAsync()};
    }
    // All physical entries, including the legacy site-lead route, use this gate under DecisionGuard.
    protected async Task<SpatialDecision.Access> StartGate(SiteBooking b,string? assignment){
        var site=(await Locked([SpatialDecision.Window(b)],b))[0];
        await Free(site,b.Id);await Space.NoEmergency(site);
        if(await Db.SiteTasks.AnyAsync(t=>t.BookingId==b.Id&&t.Status!="RESOLVED"))throw Error("tasks","Site lead must resolve the outstanding response.");
        var zone=await Db.WorkZones.SingleAsync(z=>z.Id==b.ZoneId);
        var scheduled=new SchedulingService(Db);
        var link=assignment??await Db.OrderLinks.Where(l=>l.OrderId==b.OrderId).Select(l=>l.AssignmentId).FirstOrDefaultAsync();
        var (blocked,conflicts)=await scheduled.Evaluate(zone,b.Activity,site.Order.Start,site.Order.End,link,true);
        if(blocked.Count!=0||conflicts.Count!=0||await Db.Impacts.AnyAsync(i=>i.AssignmentId==link&&i.Action=="HOLD"))
            throw Error("assignment","Manager must resolve predecessor or map holds.");
        var now=Now;
        if(now<b.Start||b.End<=now)throw Error("window","The authorised booking window is not current.");
        var access=await Space.Permits(site,now);
        if(!access.Ready)throw SpatialDecision.Deny(access.Code,"permit",access.Message,422,access.Owner);
        if(Now>=b.End||access.Used.Any(p=>p.End<=Now||!SpatialDecision.Hours(TimeOnly.FromDateTime(SiteClock.Local(Now)),p.Opens,p.Closes)))
            throw Error("window",SpatialDecision.Missing);
        await Funding(site.Order);
        return access;
    }
    protected async Task Funding(WorkOrder order){
        var posted=Db.Journal.IgnoreQueryFilters().Where(j=>j.ProjectId==Project&&j.Status=="POSTED");
        if(!await Db.Projects.AnyAsync(p=>p.Id==Project&&p.Status=="ACTIVE")||
            !await posted.AnyAsync(j=>j.Id==order.CommitmentId&&j.PackageId==order.PackageId)||
            await posted.Where(j=>j.PackageId==order.PackageId).SumAsync(j=>j.Amount)<order.Total)
            throw Error("funding","Manager must verify the active project and posted commitment.");
    }
    protected void Record(SiteBooking b,string kind,string reason,SitePermit[]? permits=null){
        var action=new OccupancyEvent{BookingId=b.Id,Edition=b.Revision,Kind=kind,ActorId=Actor,At=Now,Reason=Text(reason,"reason"),
            PermitVersions=permits==null?null:JsonSerializer.Serialize(permits.Select(p=>new{p.Id,p.Edition,p.Revision}))};
        Db.Occupancy.Add(action);
        foreach(var p in permits??[])Db.PermitUses.Add(new(){EventId=action.Id,PermitId=p.Id,Edition=p.Edition});
        foreach(var id in new[]{b.Requester,b.Lead}.Distinct())Db.BookingAlerts.Add(new(){BookingId=b.Id,Recipient=id,Kind=kind,Edition=b.Revision});
    }
}
