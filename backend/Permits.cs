using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;

[Route("api/v1/permits")]
public sealed class PermitsController(InfraDb db,AuditService audit,SiteClock clock,SpatialDecision decision):SiteController(db,audit,clock,decision)
{
    public record Definition(string OrderId,int OrderRevision,string Lead,string[] Types,string Reason);
    public record Document(string Source,string FileName,byte[] Content,string Digest);
    public record Application(SiteWindow Window,string IssuerId,string Kind,string Reference,TimeOnly Opens,TimeOnly Closes,string Conditions,
        string Lead,Document File,string Reason,string? PreviousId=null);
    public record ActionInput(string Id,string Reason,string Decision);
    public record Incident(string Id,DateTimeOffset IncidentAt,DateTimeOffset Until,string Authority,string Area,string Reason,string Response);
    public record Recheck(string Id,string BookingId,int BookingRevision,string Reason);
    [HttpGet]public async Task<Envelope> Read(string projectId)=>Envelope.Ok(await Register(projectId,true));

    [HttpPost("policy")]
    public async Task<Envelope> Policy(Definition x){
        Duty("MANAGER");Version(x.OrderRevision);
        var w=await Accepted(x.OrderId,x.OrderRevision);
        if(x.Types.Length is 0 or >10||x.Types.Any(t=>string.IsNullOrEmpty(t)||!System.Text.RegularExpressions.Regex.IsMatch(t,"^[A-Z][A-Z0-9_]{1,31}$"))||
            x.Types.Distinct().Count()!=x.Types.Length)throw Error("types","Supply distinct required permit types.");
        if(await Db.PermitPolicies.AnyAsync(p=>p.OrderId==w.Id))throw Error("policy","Requirements fixed for this revision.",409);
        await Lead(x.Lead,w.BuyerId);
        var policy=new PermitPolicy{OrderId=w.Id,IssuerId=w.BuyerId,Types=string.Join(",",x.Types.Order()),Lead=x.Lead,
            Officer=Actor,GrantId=G.Id,GrantVersion=G.Revision,Reason=Text(x.Reason,"reason")};
        Db.PermitPolicies.Add(policy);
        return await Finish(policy,0,x.Reason,policy);
    }
    async Task<SitePermit> FindPermit(string id){
        var p=await Db.SitePermits.SingleOrDefaultAsync(p=>p.Id==id&&p.ProjectId==Project&&p.IssuerId==G.PartyId)??throw Error("id","Permit unavailable.",404);
        Version(p.Revision);
        return p;
    }
    [HttpGet("document")]
    public async Task<IActionResult> Original(string projectId,string id){
        await ReadAccess(projectId,"COORDINATOR","MANAGER","VERIFIER","LEAD");
        var doc=await (from f in Db.PermitFiles join p in Db.SitePermits on f.Id equals p.DocumentId
            where p.ProjectId==projectId&&p.IssuerId==Db.PartyKey&&p.Id==id select f).SingleOrDefaultAsync()??throw Error("id","Document unavailable.",404);
        if(ParsedTerms.Hash(doc.Content)!=doc.Digest)throw Error("source","Source integrity failed.",409);
        Response.Headers["X-Content-Type-Options"]="nosniff";
        return File(doc.Content,"application/octet-stream",doc.FileName);
    }
    [HttpPost("record"),RequestSizeLimit(800000)]
    public async Task<Envelope> RecordPermit(Application x){
        Duty("COORDINATOR");
        var s=await Evaluate(x.Window);var w=s.Order;
        var reference=Text(x.Reference,"reference",84);
        if(x.IssuerId!=s.Policy.IssuerId||x.IssuerId!=G.PartyId||!s.Policy.Types.Split(',').Contains(x.Kind)||x.Lead!=s.Policy.Lead||
            x.Opens==x.Closes||x.Window.End<=Now)throw Error("scope","Check issuer, type, site lead, validity and hours.");
        var last=await Db.SitePermits.Where(p=>p.IssuerId==x.IssuerId&&p.Reference==reference).OrderByDescending(p=>p.Edition).FirstOrDefaultAsync();
        Version(last?.Revision??1);
        if(last?.Id!=x.PreviousId||last!=null&&(last.Kind!=x.Kind||last.VendorId!=w.VendorId||last.Status=="PENDING"||
            !await Db.PermitScopes.AnyAsync(c=>c.PermitId==last.Id&&c.OrderId==w.Id)))throw Error("previousId","Select the latest signed version of this reference.",409);
        var file=x.File;
        if(file.Content.Length is 0 or >524288||file.FileName!=Path.GetFileName(file.FileName)||file.FileName.IndexOfAny(Path.GetInvalidFileNameChars())>=0||
            ParsedTerms.Hash(file.Content)!=file.Digest.ToLowerInvariant())throw Error("file","Attach the matching signed original up to 512 KiB.");
        var document=new PermitDocument{Source=Text(file.Source,"source",100),Digest=ParsedTerms.Hash(file.Content),FileName=Text(file.FileName,"fileName",140),Content=file.Content};
        if(await Db.PermitFiles.AnyAsync(f=>f.Source==document.Source&&f.Digest==document.Digest))throw Error("source","This signed source has already been submitted.",409);
        var p=new SitePermit{ProjectId=Project,IssuerId=x.IssuerId,Reference=reference,Kind=x.Kind,Edition=(last?.Edition??0)+1,PreviousId=last?.Id,
            VendorId=w.VendorId,Activity=w.Activity,Start=x.Window.Start,End=x.Window.End,Opens=x.Opens,Closes=x.Closes,
            TimeZone=SiteClock.Zone,Conditions=Text(x.Conditions,"conditions",1200),Lead=x.Lead,Coordinator=Actor,Status="PENDING",
            DocumentId=document.Id,Reason=Text(x.Reason,"reason")};
        Db.PermitFiles.Add(document);Db.SitePermits.Add(p);
        Db.PermitScopes.Add(new(){PermitId=p.Id,OrderId=w.Id,OrderRevision=w.Revision,SegmentId=s.Land.Segment.Id,ExtentId=w.ExtentId,MapRevision=w.MapRevision});
        return await Finish(p,0,x.Reason,new{p.Id,p.Edition,p.Revision,p.Status,p.DocumentId,document.Digest});
    }
    [HttpPost("verify")]
    public async Task<Envelope> Verify(ActionInput x){
        Duty("VERIFIER");var p=await FindPermit(x.Id);
        if(p.Coordinator==Actor||p.Lead==Actor)throw Error("actor","Independent delegated verifier required.",403);
        if(p.Status!="PENDING"||p.End<=Now||x.Decision!="VERIFY")throw Error("decision","Confirm original, authority, conditions and validity.");
        var c=await Db.PermitScopes.SingleAsync(c=>c.PermitId==p.Id);
        var m=await Db.Extents.SingleAsync(m=>m.Id==c.ExtentId);
        var s=await Evaluate(new(c.OrderId,c.OrderRevision,p.VendorId,p.Activity,c.SegmentId,c.MapRevision,m.Mode,p.Start,p.End,p.TimeZone));
        var f=await Db.PermitFiles.SingleAsync(f=>f.Id==p.DocumentId);
        if(ParsedTerms.Hash(f.Content)!=f.Digest||s.Policy.Lead!=p.Lead)throw Error("file","Recheck signed scope.");
        if(p.PreviousId!=null){
            var old=await Db.SitePermits.SingleAsync(a=>a.Id==p.PreviousId);
            if(old.Status=="VERIFIED"){
                old.Status="SUPERSEDED";old.Revision++;
                await Space.Affected(old.Id,"RENEWED");
            }
        }
        p.Status="VERIFIED";p.Verifier=Actor;p.GrantId=G.Id;p.GrantVersion=G.Revision;p.SignedAt=Now;p.Revision++;
        return await Finish(p,p.Revision-1,x.Reason,p);
    }
    [HttpPost("validate")]
    public async Task<Envelope> ValidateSite(SiteWindow x){
        if(Db.VendorKey==null)Duty(Duties);else if(G.Action!="SUBMIT")throw Error("grant","Vendor representative required.",403);
        Version(x.OrderRevision);
        var s=await Evaluate(x);var at=Now;
        var result=await Space.Permits(s,at);
        return await Finish(s.Order,x.OrderRevision,"Advisory only",new{result.Ready,result.Code,result.Owner,result.Message,result.MissingTypes,at,versions=result.Used.Select(p=>new{p.Id,p.Edition}),start=false},x);
    }
    [HttpPost("withdraw")]
    public async Task<Envelope> Withdraw(ActionInput x){
        Duty("VERIFIER");var p=await FindPermit(x.Id);
        if(p.Status!="VERIFIED"||x.Decision is not ("WITHDRAWN" or "SUSPENDED"))throw Error("decision","Select a current verified permit.",409);
        p.Status=x.Decision;p.Revision++;
        await Space.Affected(p.Id,p.Status);
        return await Finish(p,p.Revision-1,x.Reason,p);
    }
    [HttpPost("response")]
    public async Task<Envelope> Respond(ActionInput x){
        Duty("LEAD");
        var visible=Visible(Project);
        var task=await Db.SiteTasks.SingleOrDefaultAsync(t=>t.Id==x.Id&&t.Owner==Actor&&visible.Any(b=>b.Id==t.BookingId))
            ??throw Error("id","Task unavailable.",404);
        Version(task.Revision);
        if(task.Status=="RESOLVED"||task.Kind=="PREDECESSOR"&&x.Decision=="RESOLVE")
            throw Error("id","A separate receiving decision remains required.");
        if(x.Decision=="ACKNOWLEDGE"&&task.AcknowledgedAt==null){task.AcknowledgedAt=Now;task.Status="ACKNOWLEDGED";}
        else if(x.Decision=="RESOLVE"&&task.AcknowledgedAt!=null){
            task.Response=Text(x.Reason,"reason");task.RespondedAt=Now;task.Status="RESOLVED";
        }else throw Error("decision","Acknowledge first, then record a response.");
        task.ActorId=Actor;task.Revision++;
        return await Finish(task,task.Revision-1,x.Reason,new{task.Id,task.Revision,task.Status});
    }
    [HttpPost("emergency")]
    public async Task<Envelope> Emergency(Incident x){
        Duty("EMERGENCY");var b=await Booking(x.Id);
        if(x.Authority!=G.PartyId||x.IncidentAt==default||x.IncidentAt>Now||x.Until<=x.IncidentAt)
            throw Error("incident","Log the actual external intervention, authority and temporary end time.");
        var e=new EmergencyLog{BookingId=b.Id,SegmentId=b.SegmentId,Authority=x.Authority,Officer=Actor,Incident=x.IncidentAt,Recorded=Now,
            Until=x.Until,Area=Text(x.Area,"area"),Reason=Text(x.Reason,"reason"),Response=Text(x.Response,"response"),Displaced=""};
        var land=await Space.Land(b.ExtentId,b.SegmentId);
        var affected=new List<string>();
        foreach(var other in await Space.Candidates(land.Keys).Where(z=>z.Id==b.Id||z.ClearedAt==null&&(z.Status=="OCCUPIED"||z.Status=="OVERRUN"||
            z.Status=="RESERVED"&&z.Start<x.Until&&z.End>x.IncidentAt)).ToListAsync()){
            if(other.Id!=b.Id&&await Space.Clash(land,await Space.Land(other.ExtentId,other.SegmentId))==null)continue;
            affected.Add(other.Id);await Space.TaskFor(other,"EMERGENCY","EM/"+e.Id);
        }
        e.Displaced=string.Join(',',affected);
        Db.Emergencies.Add(e);
        return await Finish(e,0,x.Reason,new{e.Id,e.Revision,e.Recorded,e.Until});
    }
    [HttpPost("reassess")]
    public async Task<Envelope> Reassess(Recheck x){
        Duty("MANAGER");
        var b=await Booking(x.BookingId,false);
        var e=await Db.Emergencies.SingleOrDefaultAsync(e=>e.Id==x.Id&&e.BookingId==b.Id)??throw Error("id","Incident unavailable.",404);
        Version(e.Revision);
        if(e.Officer==Actor||e.Until>Now||e.ReassessedAt!=null||b.Revision!=x.BookingRevision||b.Status is not ("RESERVED" or "OCCUPIED")||
            Now<b.Start||Now>=b.End||await Db.SiteTasks.AnyAsync(t=>t.Trigger=="EM/"+e.Id&&t.Status!="RESOLVED"))
            throw Error("window","Resolve displaced work and reassess the current site window.");
        var site=(await Locked([SpatialDecision.Window(b)],b))[0];await Free(site,b.Id);
        if(!(await Space.Permits(site,Now)).Ready)throw Error("permits",SpatialDecision.Missing);
        e.ReassessedAt=Now;e.ReassessedBy=Actor;e.Decision=Text(x.Reason,"reason");e.Revision++;
        return await Finish(e,e.Revision-1,x.Reason,new{e.Id,e.Revision,e.ReassessedAt});
    }
}
