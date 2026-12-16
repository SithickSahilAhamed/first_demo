using Microsoft.EntityFrameworkCore;
using System.Text.Json;

public sealed partial class SpatialDecision
{
    public record Access(bool Ready,string Code,string Message,string Owner,string[] MissingTypes,SitePermit[] Used);
    public async Task<Access> Permits(EvaluatedSite s,DateTimeOffset at){
        var x=s.Window;
        var required=s.Policy.Types.Split(',',StringSplitOptions.RemoveEmptyEntries);
        var grants=ScopePolicy.Live(db,DateTimeOffset.UtcNow);
        var active=await (from p in db.SitePermits join c in db.PermitScopes on p.Id equals c.PermitId
            where c.OrderId==x.OrderId&&c.OrderRevision==x.OrderRevision&&c.ExtentId==s.Land.Map.Id&&c.MapRevision==x.MapRevision&&
                p.Status=="VERIFIED"&&p.Start<=at&&at<p.End&&p.ProjectId==s.Order.ProjectId&&p.IssuerId==s.Policy.IssuerId&&
                p.Lead==s.Policy.Lead&&p.VendorId==x.VendorId&&p.Activity==x.Activity&&p.TimeZone==SiteClock.Zone&&p.Conditions!=""&&
                grants.Any(g=>g.Id==p.GrantId&&g.UserId==p.Verifier&&g.Revision==p.GrantVersion&&
                    g.ProjectId==p.ProjectId&&g.PartyId==p.IssuerId&&g.Duty=="VERIFIER"&&!g.AuditOnly)
            orderby p.SignedAt descending select new{p,c.SegmentId}).ToArrayAsync();
        var used=new List<SitePermit>();
        foreach(var row in active){
            if(used.Any(p=>p.Kind==row.p.Kind)||!required.Contains(row.p.Kind)||
                !Hours(TimeOnly.FromDateTime(SiteClock.Local(at)),row.p.Opens,row.p.Closes))continue;
            var part=await db.Segments.SingleAsync(z=>z.Id==row.SegmentId);
            if(part.Start>s.Land.Segment.Start||part.End<s.Land.Segment.End||!await Covers(part.Shape,s.Land.Segment.Shape))continue;
            var file=await db.PermitFiles.SingleAsync(f=>f.Id==row.p.DocumentId);
            if(ParsedTerms.Hash(file.Content)!=file.Digest)continue;
            used.Add(row.p);
        }
        var missing=required.Except(used.Select(p=>p.Kind)).ToArray();
        return required.Length>0&&missing.Length==0?new(true,"PERMITS_ONLY","Permit prerequisite satisfied. Check occupancy and other holds.","Site lead",[],used.ToArray()):
            new(false,"PERMIT_GAP",Missing,"Permit coordinator",missing,[]);
    }
    public async Task TaskFor(SiteBooking b,string kind,string trigger,string? other=null){
        if(db.SiteTasks.Local.Any(t=>t.BookingId==b.Id&&t.Trigger==trigger)||await db.SiteTasks.AnyAsync(t=>t.BookingId==b.Id&&t.Trigger==trigger))return;
        var now=clock.Now;
        if(await db.Executions.AnyAsync(e=>e.BookingId==b.Id)){
            var user=await db.Vendors.Where(v=>v.Id==b.VendorId).Select(v=>v.UserId).SingleAsync();
            // Separate the assessment alerts from the positive occupancy history.
            var edition=(await db.BookingAlerts.Where(n=>n.BookingId==b.Id).MinAsync(n=>(int?)n.Edition))??0;
            edition=Math.Min(0,Math.Min(edition,db.BookingAlerts.Local.Where(n=>n.BookingId==b.Id).Select(n=>n.Edition).DefaultIfEmpty(0).Min()))-1;
            foreach(var actor in new[]{b.Lead,b.Requester,user}.Where(a=>a!=null).Distinct())
                db.BookingAlerts.Add(new(){BookingId=b.Id,Recipient=actor!,Edition=edition,Kind=kind});
        }
        db.SiteTasks.Add(new(){BookingId=b.Id,Kind=kind,Trigger=trigger,RelatedId=other,Owner=b.Lead,
            Status="OPEN",Due=now.AddMinutes(15),EscalateAt=now.AddMinutes(30)});
    }
    public async Task Affected(string permit,string kind){
        var bookings=await (from u in db.PermitUses join e in db.Occupancy on u.EventId equals e.Id
            join b in db.Bookings on e.BookingId equals b.Id where u.PermitId==permit&&b.OccupiedAt!=null&&b.ClearedAt==null select b).Distinct().ToListAsync();
        foreach(var b in bookings)await TaskFor(b,kind,kind+"/"+permit);
    }
    public async Task Overrun(SiteBooking b,string actor,string reason){
        if(!Active(b)||b.End>clock.Now||b.Status=="OVERRUN")return;
        b.Status="OVERRUN";b.Revision++;
        db.Occupancy.Add(new(){ActorId=actor,BookingId=b.Id,Kind=reason.StartsWith("Automatic expiry observation.")?"AUTO_OVERRUN":"OVERRUN",Edition=b.Revision,At=clock.Now,Reason=reason});
        await TaskFor(b,"OVERRUN","OVER/"+b.Id);
        var land=await Land(b.ExtentId,b.SegmentId);
        foreach(var next in await Candidates(land.Keys).Where(r=>r.Status=="RESERVED"&&r.Start>=b.End).ToListAsync()){
            if(await Clash(land,await Land(next.ExtentId,next.SegmentId))!=null)
                await TaskFor(next,"PREDECESSOR","PRE/"+b.Id,b.Id);
        }
    }
    public async Task Sweep(){
        var now=clock.Now;
        foreach(var b in await db.Bookings.Where(b=>b.End<=now&&b.Status=="OCCUPIED").ToArrayAsync())
            await Overrun(b,b.Lead,"Automatic expiry observation. No clearance.");
        foreach(var p in await db.SitePermits.Where(p=>p.Status=="VERIFIED"&&p.End<=now).ToArrayAsync()){
            p.Status="EXPIRED";p.Revision++;
            await Affected(p.Id,"EXPIRED");
        }
        foreach(var t in await db.SiteTasks.Where(t=>t.EscalateAt<=now&&(t.Status=="OPEN"||t.Status=="ACKNOWLEDGED")).ToListAsync()){
            t.Status="ESCALATED";t.Revision++;
        }
        // Capture the batch before the audit writer flushes tracked changes. A system
        // event has no delegated human actor. The booking lead remains responsible on site.
        var changed=db.ChangeTracker.Entries<CapitalRow>().Where(e=>e.State==EntityState.Modified||e.State==EntityState.Added)
            .Select(e=>(row:e.Entity,before:e.State==EntityState.Added?0:(int)e.Property("Revision").OriginalValue!)).ToArray();
        if(changed.Length>0){
            foreach(var (row,before) in changed){
                var booking=row switch{SiteTask t=>t.BookingId,OccupancyEvent ev=>ev.BookingId,SiteBooking b=>b.Id,_=>null};
                var project=row is SitePermit permit?permit.ProjectId:await db.Bookings.Where(x=>x.Id==booking).Select(x=>x.ProjectId).SingleOrDefaultAsync();
                await systemAudit.Record(null,new(){EntityId=row.Id,ProjectId=project,EntityType=row.GetType().Name,EventType="SITE_RECONCILIATION",
                    EventCategory="SYSTEM",Summary="Automatic site reconciliation",SourceModule="SITE",BeforeState=before.ToString(),AfterState=row.Revision.ToString()});
            }
        }
        await db.SaveChangesAsync();
    }
    public async Task NoEmergency(EvaluatedSite site){
        var active=await (from e in db.Emergencies join b in db.Bookings on e.BookingId equals b.Id where e.ReassessedAt==null select b).ToArrayAsync();
        foreach(var b in active)if(await Clash(site.Land,await Land(b.ExtentId,b.SegmentId))!=null)
            throw Deny("EMERGENCY","reassessment","Manager must reassess site, permits, map and window.",422,"Manager");
    }
}
