using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;

[Route("api/v1/notices")]
public sealed class NoticesController(InfraDb db,AuditService audit):ControlledController(db,audit)
{
    [HttpGet("register")]
    public async Task<Envelope> Register(string projectId){
        await ReadAccess(projectId,"TENDER","MANAGER");
        var own=Db.Notices.Where(n=>n.ProjectId==projectId&&n.IssuerId==Db.PartyKey);
        return Envelope.Ok(new{
            packages=await Db.Packages.Where(a=>a.ProjectId==projectId).Select(a=>new{a.Id,a.Code,a.Category,a.Revision}).ToListAsync(),
            notices=await own.OrderByDescending(n=>n.CreatedAt).Select(n=>new{notice=n,pins=Db.TenderPins.Where(p=>p.TenderId==n.Id).Select(p=>p.Pin).ToArray()}).ToListAsync(),
            bids=await Db.Bids.Where(b=>own.Any(n=>n.Id==b.TenderId)).ToListAsync(),
            awards=await Db.Awards.Where(a=>own.Any(n=>n.Id==a.TenderId)).ToListAsync(),
            vendors=await Db.Vendors.Where(v=>Db.ProjectVendors.Any(j=>j.ProjectId==projectId&&j.VendorId==v.Id&&j.AssociationStatus=="ACTIVE")).Select(v=>new{v.Id,v.CompanyName}).ToListAsync()});
    }
    [HttpGet("alerts")]
    public async Task<Envelope> Alerts()=>Envelope.Ok(new{
        watching=await Db.Watches.Where(w=>w.UserId==Actor&&w.Enabled).Select(w=>w.Root).ToListAsync(),
        alerts=await (from alert in Db.NoticeAlerts join w in Db.Watches on alert.WatchId equals w.Id
            join n in Db.Notices on alert.TenderId equals n.Id where w.UserId==Actor
            orderby alert.CreatedAt descending select new{n.Id,n.Title,n.Status,n.Revision,n.Close}).ToListAsync()});
    async Task<TenderRevision> Latest(string id,bool owned=true){
        var n=await Db.Notices.SingleOrDefaultAsync(n=>n.Id==id&&(!owned||(n.ProjectId==Project&&n.IssuerId==G.PartyId)))
            ??throw Error("id","Notice unavailable.",404);
        Version(n.Revision);
        if(await Db.Notices.AnyAsync(k=>k.Root==n.Root&&k.Revision>n.Revision))throw Error("revision","Superseded. Reload this notice.",409);
        return n;
    }
    public record Publication(string Reference,string PackageId,int PackageVersion,string Title,string Category,string Eligibility,
        string Source,string[] Pins,DateTimeOffset Open,DateTimeOffset Close,DateTimeOffset Due,decimal Longitude,decimal Latitude,string Reason,string? Id=null,string? RetenderId=null);
    [HttpPost("publish")]
    public Task<Envelope> Publish(Publication x)=>PublishRevision(x,false);
    [HttpPost("amend")]
    public Task<Envelope> Amend(Publication x)=>PublishRevision(x,true);
    async Task<Envelope> PublishRevision(Publication x,bool amend){
        Duty("TENDER");await Active();
        var reference=Text(x.Reference,"reference",90).ToUpperInvariant();
        TenderRevision? old=null;
        if(amend){
            old=await Latest(Text(x.Id,"id"));
            if(old.Status!="PUBLISHED"||old.Reference!=reference||x.RetenderId!=null)throw Error("id","Amend the current published reference.");
        }else{
            Version(1);
            if(x.RetenderId!=null){
                var parent=await Db.Notices.SingleOrDefaultAsync(n=>n.ProjectId==Project&&n.IssuerId==G.PartyId&&n.Id==x.RetenderId);
                if(parent==null||parent.Status is not ("CANCELLED" or "WITHDRAWN"))throw Error("retenderId","Choose a cancelled or withdrawn revision.");
            }
            if(await Db.Notices.AnyAsync(n=>n.IssuerId==G.PartyId&&n.Reference==reference))throw Error("reference","Reference already published.",409);
        }
        var package=await Db.Packages.SingleOrDefaultAsync(a=>a.Id==x.PackageId&&a.ProjectId==Project)??throw Error("packageId","Package unavailable.",404);
        if(package.Revision!=x.PackageVersion)throw Error("packageVersion","Reload the package.",409);
        if(package.Category!=Text(x.Category,"category").ToUpperInvariant())throw Error("category","Match the approved package category.");
        if(x.Open==default||x.Open>=x.Close||x.Due<=DateTimeOffset.UtcNow)throw Error("close","Check opening, closing and next verification times.");
        if(x.Latitude is <-90 or >90 || x.Longitude is <-180 or >180)throw Error("latitude","Check the public location.");
        if(!Uri.TryCreate(x.Source,UriKind.Absolute,out var source)||source.Scheme!="https"||source.UserInfo!=""||source.Query!=""||source.Fragment!="")
            throw Error("source","Provide a public HTTPS source without credentials or parameters.");
        var n=new TenderRevision{ProjectId=Project,IssuerId=G.PartyId,Issuer=(await Db.Parties.SingleAsync(a=>a.Id==G.PartyId)).Name,
            Reference=reference,Title=Text(x.Title,"title"),Category=package.Category,Eligibility=Text(x.Eligibility,"eligibility",1000),Source=source.AbsoluteUri,
            Status="PUBLISHED",Open=x.Open,Close=x.Close,Verified=DateTimeOffset.UtcNow,Due=x.Due,Latitude=x.Latitude,Longitude=x.Longitude,
            PackageId=package.Id,PackageVersion=package.Revision,RetenderId=old?.RetenderId??x.RetenderId};
        return await Store(n,old,x.Pins,x.Reason);
    }
    async Task<Envelope> Store(TenderRevision n,TenderRevision? old,string[] pins,string reason){
        n.Root=old?.Root??n.Id;n.PreviousId=old?.Id;n.Revision=(old?.Revision??0)+1;
        if(pins.Length==0)throw Error("pins","Provide at least one PIN.");
        Db.Notices.Add(n);
        foreach(var pin in pins.Select(Pin).Distinct())Db.TenderPins.Add(new(){TenderId=n.Id,Pin=pin});
        if(old!=null)foreach(var w in await Db.Watches.Where(w=>w.Root==n.Root&&w.Enabled).ToListAsync())
            Db.NoticeAlerts.Add(new(){WatchId=w.Id,TenderId=n.Id});
        return await Finish(n,n.Revision-1,reason,n,new{notice=n,pins});
    }
    public record Change(string Id,string Reason,DateTimeOffset? Due=null);
    [HttpPost("withdraw")] public Task<Envelope> Withdraw(Change x)=>ChangeStatus(x,"WITHDRAWN");
    [HttpPost("cancel")] public Task<Envelope> Cancel(Change x)=>ChangeStatus(x,"CANCELLED");
    [HttpPost("outage")] public Task<Envelope> Outage(Change x)=>ChangeStatus(x,"OUTAGE");
    [HttpPost("verify")] public Task<Envelope> Verify(Change x)=>ChangeStatus(x,"VERIFIED");
    async Task<Envelope> ChangeStatus(Change x,string state){
        Duty("TENDER");var old=await Latest(x.Id);
        if(old.Status!="PUBLISHED")throw Error("id","Closed notice. Publish a linked re-tender.");
        var copy=await Db.Notices.AsNoTracking().SingleAsync(n=>n.Id==old.Id);
        copy.Id=Guid.NewGuid().ToString();copy.CreatedAt=DateTimeOffset.UtcNow;
        if(state=="VERIFIED"){
            if(!(x.Due>copy.CreatedAt))throw Error("due","Provide the next verification time.");
            copy.Verified=copy.CreatedAt;copy.Due=x.Due.Value;copy.Outage=false;
        }else if(state=="OUTAGE")copy.Outage=true;
        else copy.Status=state;
        return await Store(copy,old,await Db.TenderPins.Where(p=>p.TenderId==old.Id).Select(p=>p.Pin).ToArrayAsync(),x.Reason);
    }
    public record Interest(string Id,string? Reference=null);
    [HttpPost("watch")] public Task<Envelope> Watch(Interest x)=>Follow(x,true);
    [HttpPost("unwatch")] public Task<Envelope> Unwatch(Interest x)=>Follow(x,false);
    async Task<Envelope> Follow(Interest x,bool enable){
        var n=await Latest(x.Id,false);
        var w=await Db.Watches.SingleOrDefaultAsync(w=>w.UserId==Actor&&w.Root==n.Root);int prior=w?.Revision??0;
        if(w==null){w=new(){UserId=Actor,Root=n.Root};Db.Watches.Add(w);}
        else w.Revision++;
        w.Enabled=enable;return await Finish(w,prior,enable?"Watch":"Unwatch",w);
    }
    [HttpPost("bid")]
    public async Task<Envelope> Bid(Interest x){
        if(Db.VendorKey==null)throw Error("actor","Contractor required.",403);
        var n=await Latest(x.Id,false);
        if(n.ProjectId!=Project||n.Status!="PUBLISHED"||n.Outage||n.Due<=DateTimeOffset.UtcNow||n.Open>DateTimeOffset.UtcNow||n.Close<=DateTimeOffset.UtcNow)
            throw Error("id","Check published window and project.");
        var b=new BidReference{TenderId=n.Id,ActorId=Actor,Reference=Text(x.Reference,"reference",90)};
        Db.Bids.Add(b);return await Finish(b,0,"External bid reference only",b);
    }
    public record SourceInput(string Id,string PackageId,string VendorId,string IssuerId,string Reference,string Scope,
        decimal Amount,string Currency,DateTimeOffset Decision,string Evidence);
    [HttpPost("award-source")]
    public async Task<Envelope> Sign(SourceInput x){
        Duty("MANAGER");var n=await Latest(x.Id);
        if(await Db.Awards.AnyAsync(a=>a.TenderId==n.Id))throw Error("id","Source already registered.",409);
        var a=new AwardRecord{TenderId=n.Id,VendorId=x.VendorId,IssuerId=x.IssuerId,Reference=Text(x.Reference,"reference",90),PackageId=x.PackageId,
            Scope=Text(x.Scope,"scope"),Amount=x.Amount,Currency=x.Currency,Decision=x.Decision,Evidence=Text(x.Evidence,"evidence"),
            SignerId=Actor,GrantId=G.Id,GrantVersion=G.Revision,Status="SIGNED"};
        await Validate(n,a,Project);Db.Awards.Add(a);
        return await Finish(a,0,"Manual source signature",a);
    }
    [HttpPost("confirm-award")]
    public async Task<Envelope> Confirm(SourceInput x){
        Duty("TENDER");var n=await Latest(x.Id);
        var a=await Db.Awards.SingleOrDefaultAsync(z=>z.TenderId==n.Id&&z.Status=="SIGNED")??throw Error("id","A signed source is required.");
        if(a.SignerId==Actor)throw Error("actor","Independent officer required.",403);
        if(x!=new SourceInput(n.Id,a.PackageId,a.VendorId,a.IssuerId,a.Reference,a.Scope,a.Amount,a.Currency,a.Decision,a.Evidence))
            throw Error("evidence","Fields differ from the signed decision.");
        await Validate(n,a,Project);
        a.Status="CONFIRMED";a.OfficerId=Actor;a.ApprovalId=G.Id;a.ApprovalVersion=G.Revision;a.Revision++;
        return await Finish(a,1,"Independent confirmation",a);
    }
    [HttpPost("revoke-award")]
    public async Task<Envelope> Revoke(Change x){
        Duty("TENDER");
        var a=await Db.Awards.SingleOrDefaultAsync(a=>a.Id==x.Id&&a.IssuerId==G.PartyId&&Db.Notices.Any(n=>n.Id==a.TenderId&&n.ProjectId==Project))
            ??throw Error("id","Award unavailable.",404);
        Version(a.Revision);if(a.Status=="REVOKED")throw Error("id","Already revoked.",409);
        a.Status="REVOKED";a.Revision++;return await Finish(a,a.Revision-1,x.Reason,a);
    }
    [HttpGet("eligibility")]
    public async Task<Envelope> Eligibility(string projectId,string id,string vendorId){
        await ReadAccess(projectId,"MANAGER","TENDER");
        var n=await Db.Notices.SingleOrDefaultAsync(n=>n.Id==id&&n.ProjectId==projectId&&n.IssuerId==Db.PartyKey)??throw Error("id","Unavailable.",404);
        var a=await Db.Awards.SingleOrDefaultAsync(a=>a.TenderId==id&&a.Status=="CONFIRMED"&&a.VendorId==vendorId)??throw Error("id","No confirmed award.");
        await Validate(n,a,projectId);
        return Envelope.Ok(new{draftOnly=true,issuance=false,occupancy=false,payment=false,a.PackageId,a.Scope});
    }
}
