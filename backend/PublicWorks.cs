using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;
using System.Security.Cryptography;
using System.Text.Json;

[ApiController,AllowAnonymous,Route("api/v1/community")]
public sealed class PublicWorksController(InfraDb db,SiteClock clock):ControllerBase
{
    public record Feedback(string PublicationId,string Description,double Latitude,double Longitude);
    [HttpGet]
    public async Task<Envelope> Notices(){
        if(!clock.Test)throw new ApiFailure("Pilot unavailable.",404);
        var rows=await (from e in db.Delivery join a in db.Executions on e.ItemId equals a.Id
            join b in db.Bookings on a.BookingId equals b.Id join z in db.WorkZones on b.ZoneId equals z.Id
            where e.Kind=="PUBLISH" select new{e.Id,z.Pincode,e.Details}).Take(100).ToArrayAsync();
        return Envelope.Ok(rows.Select(x=>new{x.Id,x.Pincode,notice=JsonSerializer.Deserialize<JsonElement>(x.Details)}));
    }
    [HttpPost,RequestSizeLimit(4096)]
    public async Task<Envelope> Report(Feedback x){
        if(!clock.Test)throw new ApiFailure("Pilot unavailable.",404);
        if(string.IsNullOrWhiteSpace(x.Description)||x.Description.Length>500||Math.Abs(x.Latitude)>90||Math.Abs(x.Longitude)>180)
            throw new ApiFailure("Check the description and coordinates.",422);
        var point=new NetTopologySuite.Geometries.Point(x.Longitude,x.Latitude){SRID=4326};
        if(!await (from e in db.Delivery join a in db.Executions on e.ItemId equals a.Id join b in db.Bookings on a.BookingId equals b.Id
            join s in db.Segments on b.SegmentId equals s.Id where e.Id==x.PublicationId&&e.Kind=="PUBLISH"&&s.Shape.Intersects(point) select s.Id).AnyAsync())
            throw new ApiFailure("Select a published work segment containing this point.",422);
        var proof=Convert.ToHexString(RandomNumberGenerator.GetBytes(16));
        var row=new CommunityTicket{Description=x.Description.Trim(),PublicationId=x.PublicationId,Latitude=x.Latitude,
            Longitude=x.Longitude,LookupHash=IdentityService.Hash(proof)};
        db.Add(row);await db.SaveChangesAsync();
        return Envelope.Ok(new{reference=row.Id,proof,row.Status});
    }
    public record Lookup(string Reference,string? Proof=null,string? Feedback=null);
    [HttpPost("track"),RequestSizeLimit(512)]
    public async Task<Envelope> Track(Lookup x){
        if(!clock.Test)throw new ApiFailure("Pilot unavailable.",404);
        if(string.IsNullOrWhiteSpace(x.Proof))throw new ApiFailure("Case unavailable.",404);
        var digest=IdentityService.Hash(x.Proof);
        var row=await db.Tickets.SingleOrDefaultAsync(t=>t.Id==x.Reference&&t.LookupHash==digest)??throw new ApiFailure("Case unavailable.",404);
        if(!string.IsNullOrWhiteSpace(x.Feedback)){
            if(row.Status!="RESOLVED"||x.Feedback.Length>500||row.ResidentFeedback!=null)
                throw new ApiFailure("One response is allowed after resolution.",409);
            row.ResidentFeedback=x.Feedback.Trim();row.Revision++;
            await db.SaveChangesAsync();
        }
        return Envelope.Ok(new{row.Status});
    }
}
