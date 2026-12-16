using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;
using System.Security.Cryptography;
using System.Text.Json;
using System.ComponentModel.DataAnnotations;

public record PhotoFeedback(string Decision,[Required,MaxLength(500)] string Comment);

public sealed partial class DispatchController {
    private const string PhotoLock = "DECLARE @r int; EXEC @r=sp_getapplock @Resource='dispatch-s06', @LockMode='Exclusive', @LockOwner='Transaction', @LockTimeout=5000; IF @r<0 THROW 51001,'Dispatch busy',1;";

    private async Task<(DispatchService service,DispatchItem item,AccessGrant grant)> PhotoScope(string id,string? duty=null) {
        if(DemoJourney.Enabled && (id!=DemoJourney.Excavation || Actor is not ("vijay" or "meera")))
            throw new ApiFailure("Unavailable",404);
        var s=new DispatchService(db);
        await s.Load(Actor);
        var x=s.Visible(Actor).SingleOrDefault(r=>r.Id==id)??throw new ApiFailure("Unavailable",404);
        var g=s.Grants.FirstOrDefault(a=>a.UserId==Actor && s.Allowed(a,s.Packages[x.PackageId]) &&
            (duty==null || a.Duty==duty) && (a.Duty,a.Role,a.Action) is
                ("Contractor","VENDOR","SUBMIT") or ("Inspector","FIELD_ENGINEER","REVIEW"))
            ??throw new ApiFailure("Photo access requires a current contractor or inspection assignment.",403);
        return (s,x,g);
    }

    [HttpGet("{id}/photos")]
    public async Task<Envelope> Gallery(string id) {
        var (_,x,_)=await PhotoScope(id);
        var entries=await DemoJourney.Photos(db).AsNoTracking().Where(p=>p.ItemId==id&&p.AssignmentId==x.AssignmentId)
            .OrderByDescending(p=>p.Submitted)
            .Select(p=>new{p.Id,p.Stage,p.Revision,p.Submitted,p.AuthorId,p.ItemVersion,p.Sha256,p.Analysis,p.NeedsRetake,p.Review}).ToArrayAsync();
        return Envelope.Ok(entries.Select(p=>new{p.Id,p.Stage,p.Revision,p.Submitted,p.AuthorId,p.ItemVersion,p.Sha256,
            analysis=JsonSerializer.Deserialize<JsonElement>(p.Analysis),p.NeedsRetake,p.Review}));
    }

    [HttpGet("{id}/photos/{photoId:guid}")]
    public async Task<IActionResult> Image(string id,Guid photoId) {
        var (_,x,_)=await PhotoScope(id);
        var p=await DemoJourney.Photos(db).AsNoTracking().SingleOrDefaultAsync(p=>p.Id==photoId&&p.ItemId==id&&p.AssignmentId==x.AssignmentId)
            ??throw new ApiFailure("Unavailable",404);
        Response.Headers["X-Content-Type-Options"]="nosniff";
        return File(p.Original,p.MediaType);
    }

    private void PhotoEvent(DispatchService s,DispatchItem x,AccessGrant g,Guid photoId,string action,
                            string detail,string digest,IEnumerable<string> targets) {
        var e=new SiteEvent{ActorId=Actor,GrantId=g.Id,GrantRevision=g.Revision,Subject=x.Id,ItemId=x.Id,
            At=DateTimeOffset.UtcNow,Version=x.Version,Operation=action+"-"+photoId,Digest=digest,
            Action=action,Detail=detail,Status=200,Reference=HttpContext.TraceIdentifier};
        db.Add(e);
        foreach(var target in targets.Distinct().Where(t=>t!=Actor))s.Notify(e,target);
    }

    private static void CanSubmit(DispatchService s,DispatchItem x,string stage,int version) {
        if(x.Version!=version)throw new ApiFailure("The assignment changed. Refresh and check it again.",409);
        if(s.Block(x,DateTimeOffset.UtcNow)!=null || !(s.State(x)=="IN_PROGRESS" || stage=="Before"&&s.State(x)=="ACCEPTED"))
            throw new ApiFailure("An active assignment and valid site access are required.",422);
    }

    [HttpPost("{id}/photos"),RequestSizeLimit(7*1024*1024)]
    public async Task<Envelope> SubmitPhoto(string id,[FromForm] string stage,[FromForm] int version,
                                            IFormFile photo,[FromServices] IHttpClientFactory clients) {
        if(DemoJourney.Enabled && stage!="After")throw new ApiFailure("Choose After for this demo.",422);
        if(stage is not ("Before" or "During" or "After") || photo.Length is <1 or >6*1024*1024)
            throw new ApiFailure("Select a stage and a JPEG or PNG up to 6 MB.",422);
        var (initial,original,_)=await PhotoScope(id,"Contractor");
        CanSubmit(initial,original,stage,version);
        using var stream=new MemoryStream();
        await photo.CopyToAsync(stream);
        var raw=stream.ToArray();
        var digest=Convert.ToHexString(SHA256.HashData(raw));
        var analysis=await DispatchController.Analyse(clients.CreateClient("Vision"),raw,initial.Zones[original.ZoneId].BoundaryPolygonJson!,original,initial.Packages[original.PackageId].Activity,stage,HttpContext.RequestAborted);
        db.ChangeTracker.Clear();
        await using var tx=await db.Database.BeginTransactionAsync(System.Data.IsolationLevel.Serializable);
        await db.Database.ExecuteSqlRawAsync(PhotoLock);
        var (s,x,g)=await PhotoScope(id,"Contractor");
        CanSubmit(s,x,stage,version);
        if(s.Packages[x.PackageId].Activity!=initial.Packages[original.PackageId].Activity || x.Started!=original.Started ||
           x.MapDigest!=original.MapDigest || x.AssignmentId!=original.AssignmentId || x.From!=original.From || x.Until!=original.Until)
            throw new ApiFailure("Work changed during analysis. Refresh and retry.",409);
        var photos=db.Set<SitePhoto>();
        var same=await photos.Where(p=>p.Sha256==digest).Select(p=>new{p.ItemId,p.Id,p.AuthorId,p.AssignmentId,p.Stage}).SingleOrDefaultAsync();
        if(same!=null) {
            if(same.ItemId==id && same.AuthorId==Actor && same.Stage==stage && same.AssignmentId==x.AssignmentId)
                return Envelope.Ok(same.Id,"Already submitted. No duplicate created.");
            throw new ApiFailure("A new photograph is required for each stage.",409);
        }
        var previous=await photos.Where(p=>p.ItemId==id&&p.Stage==stage).OrderByDescending(p=>p.Revision)
            .Select(p=>new{p.Id,p.Revision,p.AssignmentId,p.Review}).FirstOrDefaultAsync();
        if(previous!=null && previous.AssignmentId==x.AssignmentId && previous.Review==null)
            throw new ApiFailure("This stage is waiting for the inspector. Check the review before submitting another revision.",409);
        var hash=analysis.GetProperty("quality").GetProperty("perceptual_hash").GetString()!;
        var reused=await photos.AnyAsync(p=>p.PerceptualHash==hash);
        var p=new SitePhoto{ItemId=id,AssignmentId=x.AssignmentId!,ItemVersion=version,MapDigest=x.MapDigest!,Stage=stage,
            AuthorId=Actor,Revision=(previous?.Revision??0)+1,Submitted=DateTimeOffset.UtcNow,
            Sha256=digest,PerceptualHash=hash,Original=raw,MediaType=analysis.GetProperty("mediaType").GetString()!,
            Analysis=analysis.GetRawText(),NeedsRetake=analysis.GetProperty("needsRetake").GetBoolean()};
        if(reused){
            var result=JsonSerializer.Deserialize<Dictionary<string,JsonElement>>(p.Analysis)!;
            result["similarPhoto"]=JsonSerializer.SerializeToElement(true);
            p.Analysis=JsonSerializer.Serialize(result);
        }
        db.Add(p);
        if(previous!=null)foreach(var n in s.Notices.Where(n=>n.Event.Operation=="Photo returned-"+previous.Id))n.ResolvedAt=p.Submitted;
        PhotoEvent(s,x,g,p.Id,"Photo submitted",$"{stage} photo v{p.Revision} awaits inspection.",digest,
            s.Grants.Where(a=>a.Duty=="Inspector"&&s.Allowed(a,s.Packages[x.PackageId])).Select(a=>a.UserId));
        await db.SaveChangesAsync();
        await tx.CommitAsync();
        return Envelope.Ok(p.Id,"Photo analysed and sent to the field engineer.");
    }

    [HttpPost("{id}/photos/{photoId:guid}/feedback")]
    public async Task<Envelope> Feedback(string id,Guid photoId,PhotoFeedback request) {
        if(request.Decision is not ("Accepted" or "Returned") || request.Comment.Trim().Length<4)
            throw new ApiFailure("Choose a decision and explain it to the contractor.",422);
        await using var tx=await db.Database.BeginTransactionAsync(System.Data.IsolationLevel.Serializable);
        await db.Database.ExecuteSqlRawAsync(PhotoLock);
        var (s,x,g)=await PhotoScope(id,"Inspector");
        var p=await DemoJourney.Photos(db).Where(y=>y.Id==photoId&&y.ItemId==id&&y.AssignmentId==x.AssignmentId)
            .Select(y=>new{y.AuthorId,y.NeedsRetake,y.Review,y.MapDigest,y.Stage,y.Revision}).SingleOrDefaultAsync()
            ??throw new ApiFailure("Unavailable",404);
        if(p.AuthorId==Actor)throw new ApiFailure("Independent inspection required.",403);
        if(p.Review!=null)throw new ApiFailure("This revision has already been reviewed.",409);
        if(request.Decision=="Accepted" && (p.NeedsRetake||x.MapDigest!=p.MapDigest||s.Block(x,DateTimeOffset.UtcNow)!=null))
            throw new ApiFailure("Resolve the site hold or return the photo for correction.",422);
        var review=new PhotoReview{PhotoId=photoId,InspectorId=Actor,Reviewed=DateTimeOffset.UtcNow,
            Decision=request.Decision,Comment=request.Comment.Trim()};
        db.Add(review);
        foreach(var n in await db.Set<SiteNotice>().Where(n=>n.Event.Operation=="Photo submitted-"+photoId && n.ResolvedAt==null).ToListAsync())
            n.ResolvedAt=review.Reviewed;
        PhotoEvent(s,x,g,photoId,"Photo "+request.Decision.ToLowerInvariant(),
            $"{p.Stage} photo v{p.Revision} {request.Decision.ToLowerInvariant()}. Open the work order for feedback.",
            IdentityService.Hash(JsonSerializer.Serialize(review)),[p.AuthorId]);
        await db.SaveChangesAsync();
        await tx.CommitAsync();
        return Envelope.Ok(review,"Photo review saved. Technical clearance remains separate.");
    }
    internal static async Task<JsonElement> Analyse(HttpClient client,byte[] raw,string boundary,DispatchItem item,string activity,string stage,CancellationToken ct) {
        using var body=new MultipartFormDataContent {
            {new ByteArrayContent(raw),"photo","site-image"},
            {new StringContent(activity),"activity"},
            {new StringContent(stage),"stage"},
            {new StringContent(item.Started?.ToString("O")??""),"started"},
            {new StringContent(boundary),"boundary"},
            {new StringContent(item.From.ToString("O")),"start"},
            {new StringContent(item.Until.ToString("O")),"end"}
        };
        try {
            using var response=await client.PostAsync("/api/v1/site-photos",body,ct);
            if((int)response.StatusCode is 422 or 413)throw new ApiFailure("Upload a valid JPEG or PNG up to 6 MB and 16 megapixels.",422);
            response.EnsureSuccessStatusCode();
            var a=await response.Content.ReadFromJsonAsync<JsonElement>();
            if(a.GetProperty("mediaType").GetString() is not ("image/jpeg" or "image/png") ||
               a.GetProperty("quality").GetProperty("perceptual_hash").GetString()?.Length!=16 ||
               a.GetProperty("detections").ValueKind!=JsonValueKind.Array ||
               a.GetProperty("needsRetake").ValueKind is not (JsonValueKind.True or JsonValueKind.False))
                throw new JsonException();
            return a;
        } catch(Exception e) when(e is HttpRequestException or TaskCanceledException or JsonException or KeyNotFoundException or InvalidOperationException) {
            throw new ApiFailure("Photo analysis unavailable. Nothing was submitted. Retry when the AI service is running.",503);
        }
    }

}
