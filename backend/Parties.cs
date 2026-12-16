using System.Security.Claims;
using System.Security.Cryptography;
using System.Text.RegularExpressions;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;

[ApiController,Authorize,Route("api/v1/parties")]
public class PartiesController(InfraDb db,IHostEnvironment env,AuditService audit):ControllerBase
{
    string Actor=>User.FindFirstValue(ClaimTypes.NameIdentifier)!;
    AccessGrant Grant=>DecisionGuard.Grant(HttpContext);
    static ApiFailure Invalid(string field,string message,int status=422)=>new(message,status,new Dictionary<string,string>{{field,message}});
    static string Required(string? value,string name,int length=320)
    {
        if(string.IsNullOrWhiteSpace(value)||value.Trim().Length>length) throw Invalid(name,"Enter a valid "+name);
        return value.Trim();
    }
    static string Key(string value,string field,int limit)
    {
        var key=Regex.Replace(Required(value,field,limit).Normalize(System.Text.NormalizationForm.FormKC).ToUpperInvariant(),@"[\s./-]","");
        if(!Regex.IsMatch(key,"^[A-Z0-9]+$") || key.Length>limit) throw Invalid(field,"Use a valid identifier");
        return key;
    }
    static string List(string input,string field,string pattern)
    {
        var parts=Required(input,field,1024).ToUpperInvariant().Split(',',StringSplitOptions.TrimEntries);
        if(parts.Any(x=>!Regex.IsMatch(x,pattern))) throw Invalid(field,"Check each "+field+" entry");
        return string.Join(',',parts.Distinct());
    }
    void Version(Qualification q)
    {
        if(Math.Max(q.Revision,1)!=DecisionGuard.Revision(HttpContext)) throw new ApiFailure("Record changed. Reload before retrying.",409);
    }
    IQueryable<Qualification> Visible(){
        var live=ScopePolicy.Live(db,DateTimeOffset.UtcNow);
        return db.Qualifications.Where(q=>db.ProjectKeys.Contains(q.ProjectId) &&
        (db.VendorKey!=null ? q.PartyId==db.PartyKey : live.Any(g=>g.UserId==Actor && g.PartyId==db.PartyKey &&
         g.ProjectId==q.ProjectId && g.Action=="MANAGE")));
    }
    async Task<Qualification> Load(string id,bool current=true)
    {
        var q=await Visible().SingleOrDefaultAsync(x=>x.Id==id)??throw new ApiFailure("Check the project and party.",404);
        Version(q);
        if(current && (q.Status is "SUSPENDED" or "EXPIRED" || q.ValidTo<=DateTimeOffset.UtcNow)) throw Invalid("id","Resolve continuity and requalify first.",409);
        return q;
    }
    [HttpGet]
    public async Task<Envelope> ListParties()
    {
        var visible=Visible();
        var rows=await (from q in visible join p in db.Parties on q.PartyId equals p.Id
            select new{q.Id,q.ProjectId,q.PartyId,p.Name,p.Kind,p.VendorId,p.ParentId,p.Issuer,p.LegalReference,
                q.Contact,q.Categories,q.Pins,q.Evidence,q.ValidFrom,q.ValidTo,q.Status,q.Revision,q.RepresentativeId,q.VerifierId,
                cases=db.Cases.Where(c=>c.QualificationId==q.Id).ToArray(),
                history=db.Decisions.Where(d=>d.QualificationId==q.Id).OrderByDescending(d=>d.Revision).Take(50).ToArray()}).ToListAsync();
        return Envelope.Ok(rows);
    }
    public record Registration(string Name,string Issuer,string LegalReference,string Kind,string Contact,string Categories,
        string Pins,string Evidence,DateTimeOffset ValidFrom,DateTimeOffset ValidTo,string? VendorId=null,string? ParentId=null,string? PartyId=null);
    [HttpPost("qualify"),Authorize(Roles="PROJECT_MANAGER")]
    public async Task<Envelope> Qualify(Registration x)
    {
        if(Grant.Action!="MANAGE")throw new ApiFailure("Officer scope required",403);
        var issuer=Key(x.Issuer,"issuer",64);
        var reference=Key(x.LegalReference,"legalReference",80);
        var project=Grant.ProjectId!;
        if(x.ValidFrom>=x.ValidTo || x.ValidTo<=DateTimeOffset.UtcNow) throw Invalid("validTo","Choose a future expiry after the start");
        if(x.Kind is not ("PRIME" or "SPECIALIST" or "DEPARTMENT")) throw Invalid("kind","Select a legal party type");
        if(x.Kind=="SPECIALIST" && x.ParentId==null || x.Kind!="SPECIALIST" && x.ParentId!=null) throw Invalid("parentId","Only specialists require a prime");
        if(x.ParentId!=null && !await Visible().AnyAsync(q=>q.PartyId==x.ParentId && q.Status=="VERIFIED" && q.ValidFrom<=DateTimeOffset.UtcNow && q.ValidTo>DateTimeOffset.UtcNow &&
             db.Parties.Any(p=>p.Id==q.PartyId && p.Kind=="PRIME"))) throw Invalid("parentId","Choose a verified prime in this project");
        if(x.VendorId!=null && !await db.ProjectVendors.AnyAsync(v=>v.VendorId==x.VendorId && v.AssociationStatus=="ACTIVE"))
            throw Invalid("vendorId","Choose an associated vendor",403);
        var p=x.VendorId==null ? null : await db.Parties.SingleOrDefaultAsync(p=>p.VendorId==x.VendorId);
        if(x.PartyId!=null && p==null)
            p=await db.Parties.SingleOrDefaultAsync(p=>p.Id==x.PartyId && p.VendorId==null && db.Qualifications.Any(q=>q.PartyId==p.Id && q.ProjectId==project))
                ??throw Invalid("partyId","Party unavailable",404);
        if(p==null){p=new Party{Id=Guid.NewGuid().ToString(),VendorId=x.VendorId};db.Parties.Add(p);}
        if(x.PartyId!=null && x.PartyId!=p.Id || p.ParentId!=null && p.ParentId!=x.ParentId || p.Id==x.ParentId ||
            p.Issuer!=null && (x.PartyId==null || p.Issuer!=issuer || p.LegalReference!=reference || p.Kind!=x.Kind || p.Name!=x.Name.Trim()) ||
            await db.Parties.AnyAsync(a=>a.Id!=p.Id && a.Issuer==issuer && a.LegalReference==reference))
            throw Invalid("legalReference","Check the existing legal identity before requalifying.",409);
        p.Issuer=issuer;p.LegalReference=reference;p.Name=Required(x.Name,"name",120);p.Kind=x.Kind;p.ParentId=x.ParentId;
        var q=await db.Qualifications.SingleOrDefaultAsync(q=>q.ProjectId==project && q.PartyId==p.Id);
        if(q==null){q=new(){PartyId=p.Id,ProjectId=project};db.Qualifications.Add(q);}
        else {
            if(q.ValidTo<=DateTimeOffset.UtcNow && q.Status is not ("EXPIRED" or "SUSPENDED")) throw Invalid("validTo","Wait for expiry review",409);
            if(await db.Cases.AnyAsync(c=>c.QualificationId==q.Id && c.ClosedAt==null)) throw Invalid("id","Resolve all continuity cases",409);
            foreach(var m in await db.Memberships.Where(m=>m.QualificationId==q.Id && !m.Invalidated).ToListAsync()) m.Invalidated=true;
        }
        Version(q);
        q.Contact=Required(x.Contact,"contact");q.Categories=List(x.Categories,"categories","^[A-Z0-9_]{1,60}$");
        q.Pins=List(x.Pins,"pins","^[1-9][0-9]{5}$");q.Evidence=Required(x.Evidence,"evidence");
        q.ValidFrom=x.ValidFrom;q.ValidTo=x.ValidTo;q.OfficerId=Actor;
        q.Status="AWAITING_PROOF";q.RepresentativeId=q.VerifierId=q.RepresentationProof=null;
        return Finish(q,"QUALIFY","Evidence registered. Invite a representative.");
    }
    Envelope Finish(Qualification q,string action,string reason,string? proposal=null)
    {
        PartyEligibility.Log(db,q,Actor,action,reason,proposal);
        return Result(q);
    }
    Envelope Result(Qualification q)=>Envelope.Ok(new{q.Id,q.PartyId,q.Status,q.Revision,reference=HttpContext.TraceIdentifier});
    public record Invitation(string Id,string Email,DateTimeOffset ExpiresAt);
    [HttpPost("invite"),Authorize(Roles="PROJECT_MANAGER")]
    public async Task<Envelope> Invite(Invitation x)
    {
        if(!env.IsEnvironment("QA")) throw new ApiFailure("Only the isolated local inbox is configured.",503);
        var q=await Load(x.Id);
        if(q.Status!="AWAITING_PROOF" || x.ExpiresAt<=DateTimeOffset.UtcNow || x.ExpiresAt>q.ValidTo)
            throw Invalid("expiresAt","Invite only during an open qualification and before expiry");
        var email=Required(x.Email,"email").ToLowerInvariant();
        var u=await db.Users.SingleOrDefaultAsync(u=>u.Email==email && u.Status=="ACTIVE" && u.Id!=Actor)
            ?? throw Invalid("email","Check the registered recipient");
        var vendor=await db.Parties.Where(p=>p.Id==q.PartyId).Select(p=>p.VendorId).SingleAsync();
        if(vendor!=null && !await db.Vendors.AnyAsync(v=>v.Id==vendor && v.UserId==u.Id) ||
            await db.Grants.AnyAsync(g=>g.UserId==u.Id && g.PartyId!=q.PartyId && g.Status=="ACTIVE"))
            throw Invalid("email","Recipient belongs to another party",403);
        foreach(var prior in await db.Memberships.Where(m=>m.QualificationId==q.Id && !m.Invalidated).ToListAsync()) prior.Invalidated=true;
        var token=Convert.ToHexString(RandomNumberGenerator.GetBytes(32));
        var invitation=new Membership{UserId=u.Id,QualificationId=q.Id,ProofHash=IdentityService.Hash(token),ExpiresAt=x.ExpiresAt};
        db.Memberships.Add(invitation);
        var dir=Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData),"InfraPulse QA Inbox",u.Id);
        if(Path.GetFileName(u.Id)!=u.Id || u.Id.Contains("..")) throw Invalid("email","Recipient unavailable");
        Directory.CreateDirectory(dir);
        HttpContext.Items["delivery"]=(Func<Task>)(()=>System.IO.File.WriteAllTextAsync(Path.Combine(dir,invitation.Id+".json"),
            System.Text.Json.JsonSerializer.Serialize(new{partyId=q.PartyId,token})));
        Finish(q,"INVITE","Awaiting acceptance");
        return Envelope.Ok(new{invitation.Id,q.Revision});
    }
    public record Acceptance(string PartyId,string Token);
    [HttpPost("accept")]
    public async Task<Envelope> Accept(Acceptance x)
    {
        await using var tx=await db.Database.BeginTransactionAsync();
        await Reconciliation.Lock(db);
        var hash=IdentityService.Hash(Required(x.Token,"token"));
        var now=DateTimeOffset.UtcNow;
        var row=await (from m in db.Memberships join q in db.Qualifications on m.QualificationId equals q.Id
            where m.UserId==Actor && m.ProofHash==hash && !m.Invalidated && m.AcceptedAt==null && now<m.ExpiresAt
              && q.PartyId==x.PartyId && q.Status=="AWAITING_PROOF" && now<q.ValidTo
            select new{m,q}).SingleOrDefaultAsync()??throw Invalid("token","Request a fresh invitation from your officer",403);
        row.m.AcceptedAt=now;
        var result=Finish(row.q,"ACCEPT","Membership accepted. Verification still required.");
        await audit.Record((await db.Users.FindAsync(Actor))!,new(){EventType="MEMBERSHIP_ACCEPTED",EntityType="PARTY",
            EntityId=row.q.PartyId,ProjectId=row.q.ProjectId,Summary="Invitation accepted",EventCategory="VENDOR_MANAGEMENT",
            BeforeState=(row.q.Revision-1).ToString(),AfterState=row.q.Revision.ToString(),SourceModule="ASSURANCE"});
        await tx.CommitAsync();return result;
    }
    public record Review(string Id,string Reason,string? CaseId=null);
    [HttpPost("verify"),Authorize(Roles="PROJECT_MANAGER")]
    public async Task<Envelope> Verify(Review x)
    {
        var q=await Load(x.Id);
        var m=await db.Memberships.SingleOrDefaultAsync(m=>m.QualificationId==q.Id && !m.Invalidated && m.AcceptedAt!=null &&
            db.Users.Any(u=>u.Id==m.UserId && u.Status=="ACTIVE"));
        if(m==null || m.UserId==Actor || q.Status!="AWAITING_PROOF") throw Invalid("id","An independent accepted representative is required.");
        q.RepresentationProof=Required(x.Reason,"representation proof reference");
        q.VerifierId=Actor;q.RepresentativeId=m.UserId;q.Status="VERIFIED";
        return Finish(q,"VERIFY","Representation verified. Order approval remains separate.");
    }
    [HttpPost("suspend"),Authorize(Roles="PROJECT_MANAGER")]
    public async Task<Envelope> Suspend(Review x)
    {
        var q=await Load(x.Id,false);
        await PartyEligibility.Stop(db,q,Actor,"SUSPENDED",Required(x.Reason,"reason"));return Result(q);
    }
    [HttpPost("resolve"),Authorize(Roles="PROJECT_MANAGER")]
    public async Task<Envelope> Resolve(Review x)
    {
        var q=await Load(x.Id,false);
        var c=await db.Cases.SingleOrDefaultAsync(c=>c.Id==x.CaseId && c.QualificationId==q.Id && c.ClosedAt==null)
            ??throw Invalid("caseId","Choose an open continuity case",404);
        c.Resolution=Required(x.Reason,"resolution");c.ClosedAt=DateTimeOffset.UtcNow;
        return Finish(q,"RESOLVE",c.Resolution);
    }
    public record Proposal(string Id,SpecialistScope Scope);
    [HttpPost("delegate"),Authorize(Roles="VENDOR")]
    public async Task<Envelope> Delegate(Proposal x)
    {
        var q=await Load(x.Id);
        var s=x.Scope;
        if(q.RepresentativeId!=Actor || q.Status!="VERIFIED" || q.ValidFrom>DateTimeOffset.UtcNow || q.PartyId!=s.Parent ||
            !await db.Parties.AnyAsync(p=>p.Id==s.Child && p.ParentId==s.Parent && p.Kind=="SPECIALIST" &&
                db.Qualifications.Any(a=>a.ProjectId==q.ProjectId && a.PartyId==p.Id && a.Status=="VERIFIED" && a.ValidFrom<=DateTimeOffset.UtcNow && a.ValidTo>DateTimeOffset.UtcNow)))
            throw Invalid("scope","Check the verified prime and specialist",403);
        var reason=s.OrderId==null?PartyEligibility.Refusal(s,null,0)!:"Awaiting independent order review";
        Finish(q,"PENDING",reason,System.Text.Json.JsonSerializer.Serialize(s));
        return Envelope.Ok(new{status="PENDING",reason,q.Revision});
    }
    [HttpPost("review"),Authorize(Roles="PROJECT_MANAGER")]
    public async Task<Envelope> ReviewScope(Review x)
    {
        var q=await Load(x.Id);
        var d=await db.Decisions.Where(d=>d.QualificationId==q.Id && d.Action=="PENDING").OrderByDescending(d=>d.Revision).FirstOrDefaultAsync();
        if(d==null || d.ActorId==Actor || q.VerifierId==Actor) throw Invalid("id","A separate contract manager must review this proposal.",403);
        var s=System.Text.Json.JsonSerializer.Deserialize<SpecialistScope>(d.Proposal!)!;
        var now=DateTimeOffset.UtcNow;
        var w=await db.Orders.SingleOrDefaultAsync(o=>o.Id==s.OrderId&&o.Status=="ACCEPTED"&&o.ProjectId==q.ProjectId&&o.BuyerId==Grant.PartyId&&
            db.Terms.Any(t=>t.Id==o.SourceId&&t.Status=="APPROVED")&&db.Extents.Any(e=>e.Id==o.ExtentId&&e.Revision==o.MapRevision&&e.Status=="APPROVED")&&
            db.Awards.Any(a=>a.Id==o.AwardId&&a.Status=="CONFIRMED"&&db.Notices.Any(n=>n.Id==a.TenderId&&n.Status=="PUBLISHED"&&!n.Outage&&n.Due>now&&
                !db.Notices.Any(r=>r.Root==n.Root&&r.Revision>n.Revision)))&&db.Parties.Any(p=>p.Id==q.PartyId&&p.Active&&p.VendorId==o.VendorId));
        var child=await db.Qualifications.SingleOrDefaultAsync(c=>c.PartyId==s.Child&&c.ProjectId==q.ProjectId&&c.Status=="VERIFIED"&&
            db.Parties.Any(p=>p.Id==c.PartyId&&p.Kind=="SPECIALIST"&&p.ParentId==q.PartyId&&p.Active));
        async Task<bool> Proven(Qualification a)=>a.Status=="VERIFIED"&&a.RepresentationProof!=null&&a.VerifierId!=null&&a.VerifierId!=a.RepresentativeId&&
            a.ValidFrom<=now&&a.ValidTo>=s.End&&a.ValidTo>now&&a.Categories.Split(',').Contains(s.Work)&&
            await db.Users.AnyAsync(u=>u.Id==a.RepresentativeId&&u.Status=="ACTIVE")&&
            await db.Memberships.AnyAsync(m=>m.QualificationId==a.Id&&m.UserId==a.RepresentativeId&&!m.Invalidated&&m.AcceptedAt!=null);
        string? refusal="Approved BR-06 order required";
        if(w!=null&&child!=null&&d.ActorId==q.RepresentativeId&&await Proven(q)&&await Proven(child)&&
            await ScopePolicy.Live(db,now).AnyAsync(g=>g.ProjectId==q.ProjectId&&g.PartyId==q.PartyId&&g.UserId==d.ActorId&&g.Action=="SUBMIT")&&
            await ScopePolicy.Live(db,now).AnyAsync(g=>g.Id==w.GrantId&&g.Revision==w.GrantVersion&&g.Duty=="ISSUER")){
            var order=new ApprovedOrder(q.PartyId,w.BuyerId,[w.Activity],[w.SegmentId],
                w.Start.ToDateTime(TimeOnly.MinValue,DateTimeKind.Utc),w.End.ToDateTime(TimeOnly.MaxValue,DateTimeKind.Utc),w.Total);
            var scopes=db.Specialists.Where(z=>z.OrderId==w.Id);
            refusal=PartyEligibility.Refusal(s,order,await scopes.SumAsync(z=>z.Amount));
            if(await scopes.AnyAsync(z=>z.ChildId==s.Child))refusal="Specialist already assigned";
            if(refusal==null){
                db.Specialists.Add(new(){OrderId=w.Id,ParentId=q.PartyId,ChildId=s.Child,QualificationId=child.Id,ActorId=Actor,
                    Start=s.Start,End=s.End,Work=s.Work,SegmentId=s.Extent,Amount=s.Amount});
                Finish(q,"APPROVE_SCOPE",Required(x.Reason,"reason"),d.Proposal);
                return Envelope.Ok(new{status="APPROVED",q.Revision});
            }
        }
        Finish(q,"PENDING_REVIEW",Required(x.Reason,"reason"),d.Proposal);
        return Envelope.Ok(new{status="PENDING",reason=refusal,q.Revision});
    }
    [HttpGet("specialist-scopes")]
    public async Task<Envelope> Scopes(){
        var now=DateTimeOffset.UtcNow;
        return Envelope.Ok(await db.Specialists.Where(s=>s.Start<=now&&s.End>=now&&
            db.Qualifications.Any(q=>q.Id==s.QualificationId&&q.RepresentativeId==Actor&&q.Status=="VERIFIED"&&q.ValidTo>now&&
                db.Memberships.Any(m=>m.QualificationId==q.Id&&m.UserId==Actor&&!m.Invalidated&&m.AcceptedAt!=null))&&
            db.Orders.IgnoreQueryFilters().Any(o=>o.Id==s.OrderId&&o.Status=="ACCEPTED"&&
                db.Terms.IgnoreQueryFilters().Any(t=>t.Id==o.SourceId&&t.Status=="APPROVED")&&
                db.Awards.Any(a=>a.Id==o.AwardId&&a.Status=="CONFIRMED")&&db.Extents.Any(e=>e.Id==o.ExtentId&&e.Status=="APPROVED")))
            .Select(s=>new{s.OrderId,s.Work,s.SegmentId,s.Amount,s.Start,s.End}).ToListAsync());
    }
}
