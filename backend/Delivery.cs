using System.Text.Json;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;
using System.Security.Cryptography;
using System.ComponentModel.DataAnnotations;

public sealed partial class ExecutionController
{
    // Journal entries use the same binding, serialization lock, proof, receipt and audit as dispatch.
    public record Decision(string Id,string Kind,string Reason,[MaxLength(120)] string? Reference=null,
        decimal? Quantity=null,decimal? Other=null,decimal? Rate=null,[MaxLength(120)] string? Party=null,
        [MaxLength(120)] string? Batch=null,DateTimeOffset? From=null,DateTimeOffset? Until=null,
        [MaxLength(300)] string? Terms=null,string? Target=null,decimal? MeterStart=null,decimal? MeterEnd=null,string? Unit=null);
    public record Capture(string Id,string Reason,string Ticket,string View,byte[] Image,string Digest,
        DateTimeOffset Captured,bool Live,double? Lon,double? Lat,double? Accuracy,double? Age,double? Orientation,double? Motion);
    static JsonElement Detail(DeliveryEntry e)=>JsonSerializer.Deserialize<JsonElement>(e.Details);
    static string? Value(DeliveryEntry e,string field)=>Detail(e).TryGetProperty(field,out var p)?p.ToString():null;
    static DeliveryEntry? Latest(IEnumerable<DeliveryEntry> list,params string[] kinds)=>list.Where(e=>kinds.Contains(e.Kind)).MaxBy(e=>e.Revision);
    static DeliveryEntry Need(IEnumerable<DeliveryEntry> list,string kind,params string[] invalidate){
        var last=Latest(list,[kind,..invalidate]);
        if(last?.Kind!=kind)throw Error("stage","Complete the current "+kind.ToLowerInvariant().Replace('_',' ')+" decision first.",409);
        return last;
    }
    static void Once(IEnumerable<DeliveryEntry> rows,params string[] kinds){
        if(rows.Any(r=>kinds.Contains(r.Kind)))throw Error("stage","Decision already recorded or closed.",409);
    }
    static string Ref(string? s)=>Text(s,"reference",120);
    static decimal Positive(decimal? v)=>v is >0 and <1000000000000&&decimal.Round(v.Value,6)==v?v.Value:throw Error("quantity","Enter a positive quantity with at most six decimals.");
    static decimal Cost(decimal v)=>v is >=0 and <1000000000000000?decimal.Round(v,2,MidpointRounding.AwayFromZero):throw Error("amount","Check value or balance.");
    static string Key(params string[] values)=>IdentityService.Hash(JsonSerializer.Serialize(values).ToUpperInvariant());
    static string[] Views(IEnumerable<StagePlan> plans)=>plans.SelectMany(p=>p.Views.Split(',',StringSplitOptions.TrimEntries|StringSplitOptions.RemoveEmptyEntries)).Distinct().ToArray();
    static string Stage(string view)=>view switch{"OPEN_TRENCH"=>"Open","BEFORE"=>"Before","AFTER"=>"After","DURING"=>"During",_=>Text(view,"view",8)};
    static bool Technical(string kind)=>kind is "CHALLENGE" or "PHOTO" or "EXCEPTION" or "TEST" or "DEFECT" or "VERIFY" or "RETURN" or "APPEAL" or "REASSESS" or "VISUAL_FAIL" or "REVOKE";
    static bool Financial(string kind)=>kind is "PREPARE" or "AUTHORISE" or "PENDING" or "SETTLE" or "REVERSE" or "RETAIN";
    static bool Private(string kind)=>kind is "HIRE" or "LABOUR" or "PURCHASE" or "RECEIVE" or "ISSUE" or "MATCH" or "ORDER" or "HOURS" or "SPECIALIST" or "QUOTE" or "CREDIT_COST" or "QUARANTINE" or "RELEASE_STOCK";
    async Task<string> Reader(string project){
        var duty=await Mine().Where(a=>a.ProjectId==project).Select(g=>g.Duty).FirstOrDefaultAsync();
        if(Db.VendorKey!=null){await Viewer(project);return "VENDOR";}
        await ReadAccess(project,"MANAGER","ENGINEER","ISSUER","SPONSOR","LEAD","REVIEWER","ROAD","UTILITY");
        return duty!;
    }
    [HttpGet("/api/v1/delivery")]
    public async Task<Envelope> Portfolio(string projectId){
        var duty=await Reader(projectId);
        var jobs=await Jobs(projectId).AsNoTracking().ToArrayAsync();
        var ids=jobs.Select(j=>j.Run.Id).ToArray();
        var orders=jobs.Select(j=>j.Slot.OrderId).Distinct().ToArray();
        var plans=await Db.Plans.Where(p=>orders.Contains(p.OrderId)).ToArrayAsync();
        var shifts=await Db.Set<CrewShift>().Where(s=>ids.Contains(s.ItemId)&&s.State=="Confirmed"&&!Db.Set<CrewShift>().Any(c=>c.CorrectsId==s.Id)).ToListAsync();
        var rows=await Db.Delivery.Where(e=>ids.Contains(e.ItemId)).OrderBy(e=>e.Revision).AsNoTracking().ToListAsync();
        var releases=await Db.Set<StageGate>().Where(e=>ids.Contains(e.ItemId)).ToListAsync();
        var available=await (from edge in Db.Set<StageGate>() join prior in Db.Executions on edge.PriorId equals prior.Id
            join source in Db.Set<DispatchItem>() on prior.Id equals source.Id
            where edge.Withdrawn!=true&&ids.Contains(edge.ItemId)&&prior.ProjectId==projectId&&Db.Delivery.Any(e=>e.ItemId==edge.PriorId&&e.Kind=="VERIFY")
            select new{edge.ItemId,edge.PriorId,source.ZoneId,source.MapDigest,source.From,source.Until,segment=Db.Bookings.Where(b=>b.Id==prior.BookingId).Select(b=>b.SegmentId).FirstOrDefault()}).IgnoreQueryFilters().Where(x=>ids.Contains(x.ItemId)).ToArrayAsync();
        var cases=duty=="MANAGER"?await Db.Tickets.Where(q=>Db.Delivery.Any(e=>e.Id==q.PublicationId&&ids.Contains(e.ItemId))).ToListAsync():[];
        var linked=releases.Select(v=>v.PriorId).Distinct().ToArray();
        var decisions=await (from v in Db.Delivery.IgnoreQueryFilters() join a in Db.Executions.IgnoreQueryFilters() on v.ItemId equals a.Id
            where a.ProjectId==projectId&&linked.Contains(a.Id)&&(v.Kind=="VERIFY"||v.Kind=="REVOKE"||v.Kind=="LATER_DEFECT"||v.Kind=="REINSPECT")
            select new {v.ItemId,v.Kind,v.Revision,v.Id,v.At}).ToArrayAsync();
        var approved=decisions.GroupBy(v=>v.ItemId).Select(g=>g.MaxBy(v=>v.Revision)!).Where(v=>v.Kind is "VERIFY" or "REINSPECT").ToDictionary(v=>v.ItemId);
        var issues=await Db.SiteTasks.Where(t=>t.Status!="RESOLVED"&&Db.Executions.Any(e=>e.BookingId==t.BookingId&&ids.Contains(e.Id))).Select(t=>t.BookingId).ToArrayAsync();
        var movements=await Db.Set<ScopeChange>().Where(c=>ids.Contains(c.ItemId)&&c.State!="Rejected").ToListAsync();
        var money=duty is "SPONSOR" or "ISSUER" or "MANAGER" or "VENDOR";
        var images=duty is "ENGINEER" or "REVIEWER" or "VENDOR";
        return Envelope.Ok(new{now=Now,sandbox=Sandbox,items=jobs.OrderByDescending(j=>j.Slot.Start).Select(j=>{
            var journal=rows.Where(e=>e.ItemId==j.Run.Id).ToList();
            var technical=plans.Where(p=>p.OrderId==j.Item.OrderId).ToArray();
            var paid=journal.Where(e=>e.Kind is "SETTLE" or "REVERSE").Sum(e=>e.Amount??0);
            var net=Latest(journal,"CERTIFY")?.Amount??0;
            var ledger=journal.Where(a=>a.Kind is "MATCH" or "HOURS" or "SPECIALIST").Select(v=>{
                var applied=journal.Where(c=>c.Kind=="CREDIT_COST"&&c.PreviousId==v.Id).Sum(c=>c.Amount??0);
                return new{v.Id,v.Kind,v.Reference,v.Amount,credited=applied,outstanding=v.Amount-applied,ageDays=Math.Max(0,(int)(Now-v.At).TotalDays),j.Line.Currency};
            }).ToArray();
            var held=Latest(journal,"CLAIM","RESOLVE_CLAIM");
            var bill=Latest(journal,"CERTIFY");
            var instruction=Latest(journal,"PREPARE","SETTLE","REVERSE");
            var due=instruction?.Kind=="PREPARE"?Detail(instruction).GetProperty("due").GetDateTimeOffset():(DateTimeOffset?)null;
            var decision=Latest(journal,"VERIFY","REVOKE","LATER_DEFECT","REINSPECT");
            return new{j.Run.Id,j.Run.Revision,j.Work.AssignmentCode,assignmentId=j.Work.Id,accessIssue=issues.Contains(j.Slot.Id),
                jointDue=journal.Where(a=>a.Kind=="OBJECT"&&!journal.Any(v=>v.Reference==a.Reference&&v.Kind=="RECEIVE_SITE"&&v.Revision>a.Revision)).Select(v=>Value(v,"until")).FirstOrDefault(),
                j.Work.Status,j.Slot.Activity,j.Slot.ZoneId,j.Slot.VendorId,j.Slot.SegmentId,j.Slot.Start,j.Slot.End,
                j.Item.Hold,j.Line.Unit,rate=money?(decimal?)j.Line.Rate:null,j.Line.Currency,simulatedPaid=money?(decimal?)paid:null,outstanding=money?(decimal?)(net-paid):null,
                verified=decision?.Kind is "VERIFY" or "REINSPECT",
                costs=duty=="MANAGER"?ledger:[], disputed=money&&held?.Kind=="CLAIM"?held.Amount:null,
                unbilledCommitment=duty=="MANAGER"?Math.Max(0,(Latest(journal,"ORDER")?.Amount??0)-ledger.Where(c=>c.Kind=="MATCH").Sum(c=>c.Amount??0)):(decimal?)null,
                ownerAgeDays=money&&bill!=null&&net>paid?Math.Max(0,(int)(Now-bill.At).TotalDays):(int?)null,
                pendingDue=money?due:null,overdue=money&&due<Now,
                dailyConfirmed=shifts.Where(s=>s.ItemId==j.Run.Id).Sum(s=>s.Quantity),scope=movements.Where(c=>c.ItemId==j.Run.Id).Select(c=>new{c.Revision,c.State,c.Extra}),
                due=Views(technical),plan=technical.Select(p=>new{p.Check,p.Method,p.Minimum,p.Maximum,p.Unit,p.Lab}),
                prior=available.Where(a=>a.ItemId==j.Run.Id&&approved.ContainsKey(a.PriorId))
                    .Select(a=>new{a.PriorId,a.ZoneId,a.MapDigest,a.From,a.Until,a.segment,acceptedAt=approved[a.PriorId].At}),
                waiting=releases.Count(edge=>edge.ItemId==j.Run.Id&&(!approved.ContainsKey(edge.PriorId)||
                    Latest(journal.Where(r=>r.Reference==edge.PriorId),"OBJECT","RECEIVE_SITE","WITHDRAW") is not {Kind:"RECEIVE_SITE"} ok||ok.PreviousId!=approved[edge.PriorId].Id)),
                tickets=cases.Where(c=>journal.Any(e=>e.Id==c.PublicationId)).Select(c=>new{c.Id,c.Description,c.Status,c.Longitude,c.Latitude,c.ResidentFeedback,c.ResponsibilityReview}),
                entries=journal.Where(e=>(!Technical(e.Kind)||images||e.Kind is "VERIFY" or "DEFECT")&&(!Financial(e.Kind)||money)&&
                    (!Private(e.Kind)||duty is "MANAGER" or "LEAD")&&(!e.Kind.StartsWith("CASE_")||duty=="MANAGER"))
                    .Select(e=>new{e.Id,e.Kind,e.At,e.Revision,e.PhotoId,e.Quantity,amount=money?e.Amount:null,
                        reference=money||Technical(e.Kind)?e.Reference:null,reason=money||Technical(e.Kind)?e.Reason:null,
                        details=(images&&Technical(e.Kind)||money&&!Technical(e.Kind)||duty is "ROAD" or "UTILITY"&&e.Kind is "RECEIVE_SITE" or "OBJECT" or "WITHDRAW")?Detail(e):(JsonElement?)null})};
        })});
    }
    [HttpGet("/api/v1/delivery/original")]
    public async Task<IActionResult> OriginalPhoto(string projectId,Guid id){
        var role=await Reader(projectId);
        if(role is not ("ENGINEER" or "VENDOR" or "REVIEWER"))throw Error("actor","Restricted original.",403);
        var photo=await (from p in Db.Set<SitePhoto>() join r in Db.Executions on p.ItemId equals r.Id
            where p.Id==id&&r.ProjectId==projectId select p).SingleOrDefaultAsync()??throw Error("id","Unavailable.",404);
        if(!Convert.ToHexString(SHA256.HashData(photo.Original)).Equals(photo.Sha256,StringComparison.OrdinalIgnoreCase))
            throw Error("file","Original integrity failed.");
        Response.Headers["X-Content-Type-Options"]="nosniff";Response.Headers.CacheControl="no-store";
        return File(photo.Original,photo.MediaType,"evidence-"+id+(photo.MediaType=="image/png"?".png":".jpg"));
    }
    async Task<Envelope> Append(Job j,DeliveryEntry e,object data){
        e.Details=JsonSerializer.Serialize(data,JsonWeb);e.ActorId=Actor;e.GrantId=G.Id;e.GrantRevision=G.Revision;
        e.ItemId=j.Run.Id;e.Revision=j.Run.Revision+1;e.At=Now;
        Db.Delivery.Add(e);
        return await Write(j,e.Kind,e.Reason,new{e.Id,e.PreviousId,e.PhotoId,e.Reference,e.Amount,e.Quantity,e.Kind});
    }
    [HttpPost("/api/v1/delivery/capture"),RequestSizeLimit(9000000)]
    public async Task<Envelope> Attach(Capture x,[FromServices] IHttpClientFactory clients){
        var j=await FindJob(x.Id);Contractor(j);Version(j.Run.Revision);
        if(j.Item.AcceptedBy!=Actor)throw Error("task","Only the accepted representative may submit evidence.",403);
        var ticket=await Db.Delivery.SingleOrDefaultAsync(e=>e.Id==x.Ticket&&e.Kind=="CHALLENGE"&&e.ActorId==Actor&&e.ItemId==x.Id);
        if(ticket==null||ticket.GrantId!=G.Id||ticket.GrantRevision!=G.Revision||ticket.CreatedAt.AddHours(24)<DateTimeOffset.UtcNow||
           x.Captured<ticket.CreatedAt.AddMinutes(-2)||x.Captured>DateTimeOffset.UtcNow.AddMinutes(2))throw Error("ticket","Request a fresh task challenge.",409);
        if(j.Work.Status is not ("ACCEPTED" or "IN_PROGRESS" or "SUBMITTED_FOR_REVIEW")||
            await Db.Delivery.AnyAsync(e=>e.ItemId==x.Id&&(e.Revision>ticket.Revision&&(e.Kind=="VERIFY"||e.Kind=="CHALLENGE"))))
            throw Error("task","The evidence task is closed or superseded.",409);
        var plans=await Db.Plans.Where(p=>p.OrderId==j.Slot.OrderId).ToArrayAsync();
        if(!Views(plans).Contains(x.View)||x.Image.Length is 0 or >6291456)throw Error("view","Choose a prescribed view and an image up to 6 MiB.");
        var digest=Convert.ToHexString(SHA256.HashData(x.Image)).ToLowerInvariant();
        var key=Key(x.Ticket,x.View);
        if(x.Digest!=digest||await Db.Delivery.AnyAsync(e=>e.UniqueKey==key)||await Db.Set<SitePhoto>().AnyAsync(p=>p.Sha256==digest))
            throw Error("digest","Duplicate original, changed bytes or used challenge. Request another capture.",409);
        if(await Db.Delivery.AnyAsync(v=>v.ItemId==x.Id&&v.Revision>ticket.Revision&&v.Kind!="PHOTO")||
            j.Item.Hold!=null||await Db.SiteTasks.AnyAsync(t=>t.BookingId==j.Slot.Id&&t.Status!="RESOLVED"))
            throw Error("task","Review the changed task and obtain a new capture challenge.",409);
        var site=await Evaluate(SpatialDecision.Window(j.Slot));
        var stage=Stage(x.View.Replace("LIVE_",""));
        var permits=await Space.Permits(site,x.Captured);
        var inWindow=x.Captured>=j.Slot.Start&&x.Captured<j.Slot.End&&
            (stage=="Before"?j.Item.Started==null||x.Captured<=j.Item.Started:j.Item.Started!=null&&x.Captured>=j.Item.Started);
        if(x.View.StartsWith("LIVE_")&&!x.Live)throw Error("live","This view requires the camera.");
        var review=await DispatchController.Analyse(clients.CreateClient("Vision"),x.Image,site.Land.Segment.Geometry,j.Item,j.Slot.Activity,stage,HttpContext.RequestAborted);
        var ph=review.GetProperty("quality").GetProperty("perceptual_hash").GetString()!;
        var hashes=await Db.Set<SitePhoto>().Where(p=>p.ItemId==x.Id).Select(p=>p.PerceptualHash).ToListAsync();
        var similar=hashes.Any(h=>System.Numerics.BitOperations.PopCount(Convert.ToUInt64(h,16)^Convert.ToUInt64(ph,16))<=4);
        var inside=false;
        if(x.Lon is >=-180 and <=180&&x.Lat is >=-90 and <=90&&x.Accuracy is >0 and <=30&&x.Age is >=0 and <=30){
            var polygon=site.Land.Segment.Shape.AsText();
            inside=await Db.Database.SqlQuery<int>($"SELECT CAST(geography::STGeomFromText({polygon},4326).STContains(geography::Point({x.Lat.Value},{x.Lon.Value},4326).STBuffer({x.Accuracy.Value})) AS int) AS [Value]").SingleAsync()==1;
        }
        var rev=await Db.Set<SitePhoto>().CountAsync(p=>p.ItemId==j.Run.Id&&p.Stage==stage)+1;
        var p=new SitePhoto{ItemId=x.Id,AssignmentId=j.Work.Id,AuthorId=Actor,ItemVersion=j.Run.Revision,Revision=rev,Submitted=DateTimeOffset.UtcNow,
            MapDigest=j.Slot.Marker!,Original=x.Image,MediaType=review.GetProperty("mediaType").GetString()!,Analysis=review.GetRawText(),PerceptualHash=ph,
            Sha256=digest,Stage=stage,NeedsRetake=review.GetProperty("needsRetake").GetBoolean()};
        Db.Add(p);
        var entry=new DeliveryEntry{Kind="PHOTO",Reference=x.View,UniqueKey=key,PhotoId=p.Id,PreviousId=ticket.Id,Reason=Text(x.Reason,"reason")};
        var flags=new List<string>();
        if(!x.Live)flags.Add("Imported");
        if(!inside)flags.Add("Location missing, stale or uncertain");
        if(!inWindow)flags.Add("Stage or time mismatch");
        if(!permits.Ready)flags.Add("Permit history requires review");
        if(similar)flags.Add("Possible visual reuse");
        if(x.Motion==null||x.Orientation==null)flags.Add("Device signals incomplete");
        if(p.NeedsRetake)flags.Add("Recapture");
        return await Append(j,entry,new{flags,admissibility=flags.Count==0?"Live review":"Held for independent review",
            policy="capture-v1",permitIds=permits.Used.Select(a=>a.Id),inWindow,j.Slot.MapRevision,j.Slot.OrderRevision,x.View,x.Captured,x.Live,x.Lat,x.Lon,x.Orientation,x.Motion,x.Accuracy,x.Age,inside,similar,
            received=p.Submitted,digest,rev,p.NeedsRetake,review,attestation="Unavailable",result="Independent site review required"});
    }
}
