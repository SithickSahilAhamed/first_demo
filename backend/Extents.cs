using System.Text.Json;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;
using NetTopologySuite.Geometries;

[Route("api/v1/extents")]
public sealed class ExtentsController(InfraDb db,AuditService audit,SpatialDecision access):ControlledController(db,audit)
{
    public record Geo(string Type,double[][][] Coordinates);
    public record Section(string Name,decimal Start,decimal End,Geo Geometry);
    public record Feature(string Kind,string Name,decimal Longitude,decimal Latitude,decimal Radius);
    public record Sketch(string ZoneId,string[] Pins,string Side,decimal Start,decimal End,decimal Buffer,Geo Geometry,
        Section[] Segments,Feature[] Features,string Reason,string? Id=null);
    static bool Metres(decimal m)=>m>=0&&m<10000000000000m&&decimal.Round(m,6)==m;
    static Polygon PolygonOf(Geo geo){
        if(geo.Type!="Polygon"||geo.Coordinates.Length!=1||geo.Coordinates[0] is not {Length:>=4 and <=4096} ring||
            ring.Any(c=>c is not {Length:2}||c[0] is <-180 or >180||c[1] is <-90 or >90)||
            !ring[0].SequenceEqual(ring[^1]))
            throw Error("geometry","Use a closed GeoJSON Polygon ring of longitude, latitude pairs.");
        var p=new Polygon(new LinearRing(ring.Select(c=>new Coordinate(c[0],c[1])).ToArray())){SRID=4326};
        if(!p.IsValid||p.IsEmpty||!p.Shell.IsCCW||p.EnvelopeInternal.Width>1||p.EnvelopeInternal.Height>1)
            throw Error("geometry","Draw a valid local counterclockwise polygon without self-crossings.");
        return p;
    }
    static Point PointAt(decimal lat,decimal lon)=>new((double)lon,(double)lat){SRID=4326};
    async Task ValidateGeometry(Polygon p,Polygon child,Point anchor){
        var shape=p.AsText();var sub=child.AsText();var centre=anchor.AsText();
        try{
            var valid=await Db.Database.SqlQuery<int>($"""
                SELECT CASE WHEN geography::STGeomFromText({shape},4326).STArea()>0
                AND geography::STGeomFromText({shape},4326).STDistance(geography::STGeomFromText({centre},4326))<=5000
                AND geography::STGeomFromText({sub},4326).STDifference(geography::STGeomFromText({shape},4326)).STIsEmpty()=1
                THEN 1 ELSE 0 END AS [Value]
                """).SingleAsync();
            if(valid!=1)throw Error("geometry","Check longitude first, proximity to zone and full segment containment.");
        }catch(Microsoft.Data.SqlClient.SqlException e) when(e.Number==6522){throw Error("geometry","SQL Server rejected this geography.");}
    }
    [HttpPost("map")]public Task<Envelope> Map(Sketch x)=>SaveMap(x,false);
    [HttpPost("revise")]public Task<Envelope> Revise(Sketch x)=>SaveMap(x,true);
    async Task<Envelope> SaveMap(Sketch x,bool revise){
        Duty("PLANNER");var p=await Active();
        var zone=await Db.WorkZones.SingleOrDefaultAsync(z=>z.ProjectId==Project&&z.Id==x.ZoneId&&z.Status!="INACTIVE")??throw Error("zoneId","Zone unavailable.",404);
        if(zone.CenterLatitude==null||zone.CenterLongitude==null)throw Error("zoneId","Verify the zone anchor before mapping.");
        var anchor=PointAt(zone.CenterLatitude.Value,zone.CenterLongitude.Value);
        var last=await Db.Extents.Where(m=>m.ZoneId==zone.Id).OrderByDescending(m=>m.Edition).FirstOrDefaultAsync();
        Version(last?.Revision??0);
        if(revise!=(last!=null)||x.Id!=last?.Id||last?.Status=="SUBMITTED")throw Error("revision","Review the latest revision first.",409);
        var pins=x.Pins.Select(Pin).Distinct().ToArray();
        if(!pins.Contains(zone.Pincode)||!Metres(x.Start)||!Metres(x.End)||x.End<=x.Start||!Metres(x.Buffer)||
            x.Side is not ("LEFT" or "RIGHT" or "BOTH"))throw Error("start","Include zone PIN, side, ordered limits and a nonnegative buffer in metres.");
        var shape=PolygonOf(x.Geometry);await ValidateGeometry(shape,shape,anchor);
        var prior=await Db.Extents.SingleOrDefaultAsync(m=>m.ZoneId==zone.Id&&m.Status=="APPROVED");
        var m=new ExtentRevision{ProjectId=Project,ZoneId=zone.Id,AuthorityId=G.PartyId,PlannerId=Actor,PreviousId=prior?.Id,
            CorridorId=p.CorridorId,Edition=(last?.Edition??0)+1,Status="SKETCH",Side=x.Side,Pins=string.Join(",",pins),
            Start=x.Start,End=x.End,Buffer=x.Buffer,Shape=shape,Geometry=JsonSerializer.Serialize(x.Geometry,JsonWeb),
            Mode="ZONE",Access="REVIEW",Endpoints="REVIEW"};
        Db.Extents.Add(m);
        foreach(var s in x.Segments){
            if(!Metres(s.Start)||!Metres(s.End)||s.Start<m.Start||s.End>m.End||s.Start>=s.End)
                throw Error("segments","Keep segment limits inside the parent.");
            var sub=PolygonOf(s.Geometry);await ValidateGeometry(shape,sub,anchor);
            Db.Segments.Add(new(){ExtentId=m.Id,Name=Text(s.Name,"name",64),Start=s.Start,End=s.End,Shape=sub,Geometry=JsonSerializer.Serialize(s.Geometry,JsonWeb)});
        }
        foreach(var f in x.Features){
            if(f.Kind is not ("EXCLUSION" or "JUNCTION" or "STAGING" or "ACCESS")||!Metres(f.Radius)||f.Latitude is <-90 or >90||f.Longitude is <-180 or >180)
                throw Error("features","Check feature kind, coordinates and radius.");
            var pt=PointAt(f.Latitude,f.Longitude);
            if(await Db.Database.SqlQuery<double>($"SELECT geography::STGeomFromText({shape.AsText()},4326).STDistance(geography::STGeomFromText({pt.AsText()},4326)) AS [Value]").SingleAsync()>5000)
                throw Error("features","Check feature proximity to the mapped zone.");
            Db.Features.Add(new(){ExtentId=m.Id,Name=Text(f.Name,"name",64),Kind=f.Kind,Radius=f.Radius,Shape=pt,Latitude=f.Latitude,Longitude=f.Longitude});
        }
        return await Finish(m,0,x.Reason,m,new{map=m,input=x});
    }
    public record PolicyInput(string Id,string Mode,string Endpoints,string Access,string Reason);
    async Task<ExtentRevision> Current(string id,string status){
        await Active();
        var m=await Db.Extents.SingleOrDefaultAsync(m=>m.Id==id&&m.ProjectId==Project&&m.AuthorityId==G.PartyId)??throw Error("id","Map unavailable.",404);
        Version(m.Revision);
        if(m.Status!=status||await Db.Extents.AnyAsync(n=>n.ZoneId==m.ZoneId&&n.Edition>m.Edition))throw Error("id","Review the latest map state.",409);
        return m;
    }
    [HttpPost("policy")]
    public async Task<Envelope> Policy(PolicyInput x){
        Duty("PLANNER");var m=await Current(x.Id,"SKETCH");
        if(m.PlannerId!=Actor)throw Error("actor","Original planner required.",403);
        if(x.Mode is not ("ZONE" or "SEGMENT" or "PIN")||x.Mode=="SEGMENT"&&!await Db.Segments.AnyAsync(s=>s.ExtentId==m.Id)||
            x.Endpoints is not ("SHARED" or "EXCLUSIVE" or "REVIEW")||x.Access is not ("SEPARATE" or "SHARED" or "REVIEW"))
            throw Error("mode","Provide a boundary, segments for segment mode, endpoint rule and access decision.");
        m.Mode=x.Mode;m.Endpoints=x.Endpoints;m.Access=x.Access;m.Revision++;
        return await Finish(m,m.Revision-1,x.Reason,m);
    }
    public record ActionInput(string Id,string Reason,string Decision="APPROVE");
    [HttpPost("submit")]
    public async Task<Envelope> Submit(ActionInput x){
        Duty("PLANNER");var m=await Current(x.Id,"SKETCH");
        if(m.PlannerId!=Actor)throw Error("actor","Original planner required.",403);
        if(m.Endpoints=="REVIEW"||m.Access=="REVIEW")throw Error("policy","Resolve shared endpoints and access before submission.");
        m.Status="SUBMITTED";m.Revision++;return await Finish(m,m.Revision-1,x.Reason,m);
    }
    IQueryable<WorkAssignmentsRow> Affected(ExtentRevision m)=>Db.WorkAssignments.Where(a=>a.ProjectId==m.ProjectId&&a.WorkZoneId==m.ZoneId&&a.Status!="CANCELLED"&&a.Status!="COMPLETED");
    [HttpPost("approve-map")]
    public async Task<Envelope> Approve(ActionInput x){
        Duty("ROAD","UTILITY");var m=await Current(x.Id,"SUBMITTED");
        var decisions=await Db.Signatures.Where(d=>d.ExtentId==m.Id).ToListAsync();
        if(m.PlannerId==Actor||decisions.Any(d=>d.ActorId==Actor||d.Duty==G.Duty))throw Error("actor","Independent road and utility signatures required.",403);
        if(x.Decision is not ("APPROVE" or "RETURN" or "REJECT"))throw Error("decision","Choose APPROVE, RETURN or REJECT.");
        var signature=new MapSignature{ExtentId=m.Id,GrantId=G.Id,GrantVersion=G.Revision,Duty=G.Duty!,ActorId=Actor,Decision=x.Decision};
        Db.Signatures.Add(signature);
        if(x.Decision!="APPROVE")m.Status=x.Decision=="RETURN"?"RETURNED":"REJECTED";
        else if(decisions.Count==1){
            var first=decisions.Single();
            if(!await ScopePolicy.Live(Db,DateTimeOffset.UtcNow).AnyAsync(g=>g.Id==first.GrantId&&g.Revision==first.GrantVersion&&g.Duty==first.Duty&&g.UserId==first.ActorId))
                throw Error("grant","Earlier signer is no longer authorised. Return the map.",403);
            if(m.PreviousId!=null){
                var old=await Db.Extents.SingleAsync(a=>a.Id==m.PreviousId&&a.Status=="APPROVED");
                old.Status="REPLACED";old.Revision++;
                foreach(var active in await Db.Bookings.Where(b=>b.ExtentId==old.Id&&b.OccupiedAt!=null&&b.ClearedAt==null).ToListAsync())
                    await access.TaskFor(active,"MAP_REVIEW","map/"+m.Id);
                foreach(var w in await Affected(m).ToListAsync())
                    Db.Impacts.Add(new(){PreviousId=old.Id,ExtentId=m.Id,AssignmentId=w.Id,AuthorityId=m.AuthorityId,
                        Action=w.Status is "IN_PROGRESS" or "SUBMITTED_FOR_REVIEW"?"NOTIFY":"HOLD"});
                // Release the filtered unique index before activating its successor in the same transaction.
                await Db.SaveChangesAsync();
            }
            m.Status="APPROVED";
        }
        m.Revision++;
        return await Finish(m,m.Revision-1,x.Reason,m,new{map=m,signature,features=await Db.Features.Where(f=>f.ExtentId==m.Id).ToListAsync()});
    }
    async Task<Programme> Permit(string projectId){
        await ReadAccess(projectId,"PLANNER","ROAD","UTILITY","MANAGER");
        return await Db.Programmes.SingleOrDefaultAsync(p=>p.ProjectId==projectId)??throw Error("projectId","Programme required.",422);
    }
    [HttpGet]
    public async Task<Envelope> Read(string projectId){
        await ReadAccess(projectId,"PLANNER","ROAD","UTILITY","MANAGER");
        var p=await Db.Programmes.SingleOrDefaultAsync(p=>p.ProjectId==projectId);
        var own=Db.Extents.Where(m=>m.ProjectId==projectId&&m.AuthorityId==Db.PartyKey);
        var corridor=p?.CorridorId;
        return Envelope.Ok(new{
            zones=await Db.WorkZones.Where(z=>z.ProjectId==projectId).Select(z=>new{z.Id,z.ZoneName,z.Pincode,reviewRequired=!own.Any(m=>m.ZoneId==z.Id&&m.Status=="APPROVED")}).ToListAsync(),
            maps=await own.OrderByDescending(m=>m.CreatedAt).ToListAsync(),
            shared=await Db.Extents.Where(m=>m.ProjectId!=projectId&&m.CorridorId==corridor&&m.Status=="APPROVED").Select(m=>new{m.Id,m.Geometry,m.Pins,m.Mode,m.Edition}).ToListAsync(),
            features=await Db.Features.Where(f=>own.Any(m=>m.Id==f.ExtentId)).ToListAsync(),
            segments=await Db.Segments.Where(f=>own.Any(m=>m.Id==f.ExtentId)).ToListAsync(),
            approvals=await Db.Signatures.Where(f=>own.Any(m=>m.Id==f.ExtentId)).ToListAsync(),
            impacts=await Db.Impacts.Where(f=>own.Any(m=>m.Id==f.ExtentId)).ToListAsync(),occupancy=false});
    }
    [HttpGet("affected")]
    public async Task<Envelope> Impacts(string projectId,string id){
        await Permit(projectId);
        var map=await Db.Extents.SingleOrDefaultAsync(m=>m.Id==id&&m.ProjectId==projectId)??throw Error("id","Map unavailable.",404);
        var work=Affected(map);
        return Envelope.Ok(new{previous=await Db.Extents.SingleOrDefaultAsync(m=>m.Id==map.PreviousId),proposed=map,
            assignments=await work.Select(a=>new{a.Id,a.AssignmentCode,a.Status,a.PlannedStartDate,a.TargetEndDate}).ToListAsync(),
            dependencies=await Db.WorkTypeDependencies.Where(d=>d.IsActive&&work.Any(w=>w.WorkType==d.PredecessorWorkType||w.WorkType==d.SuccessorWorkType)).Select(d=>d.Id).ToListAsync(),
            pending=new[]{"Reservation","WorkOrder","Permission","Handover"}.Select(kind=>new{kind,state="UNAVAILABLE",ready=false})});
    }
    [HttpGet("compare")]
    public async Task<Envelope> Compare(string projectId,string left,string right,string? segmentA,string? segmentB){
        var p=await Permit(projectId);
        var a=await Db.Extents.SingleOrDefaultAsync(m=>m.Id==left&&m.ProjectId==projectId);
        var b=await Db.Extents.SingleOrDefaultAsync(m=>m.Id==right&&m.CorridorId==p.CorridorId&&(m.ProjectId==projectId||m.Status=="APPROVED"));
        if(a==null||b==null)throw Error("id","Select actual mapped boundaries, not a PIN.",422);
        async Task<Polygon> Area(ExtentRevision m,string? segment){
            if(segment==null||m.Mode!="SEGMENT")return m.Shape;
            return await Db.Segments.Where(s=>s.ExtentId==m.Id&&s.Id==segment).Select(s=>s.Shape).SingleOrDefaultAsync()??throw Error("segment","Segment unavailable.",404);
        }
        var first=await Area(a,segmentA);var second=await Area(b,segmentB);
        var l=first.AsText();var r=second.AsText();
        var distance=await Db.Database.SqlQuery<double>($"SELECT geography::STGeomFromText({l},4326).STDistance(geography::STGeomFromText({r},4326)) AS [Value]").SingleAsync();
        var conflicts=await Db.Features.Where(f=>
            f.ExtentId==left&&f.Shape.Distance(second)<=(double)(f.Radius+a.Buffer+b.Buffer)||
            f.ExtentId==right&&f.Shape.Distance(first)<=(double)(f.Radius+a.Buffer+b.Buffer)||
            f.ExtentId==left&&Db.Features.Any(g=>g.ExtentId==right&&f.Shape.Distance(g.Shape)<=(double)(f.Radius+g.Radius+a.Buffer+b.Buffer)))
            .Select(f=>f.Kind).Distinct().ToListAsync();
        var shared=a.Endpoints=="SHARED"&&b.Endpoints=="SHARED"&&a.Access=="SEPARATE"&&b.Access=="SEPARATE";
        var touching=distance==0&&shared&&(a.End==b.Start||b.End==a.Start)&&a.Buffer+b.Buffer==0&&
            await Db.Database.SqlQuery<double>($"SELECT geography::STGeomFromText({l},4326).STIntersection(geography::STGeomFromText({r},4326)).STArea() AS [Value]").SingleAsync()==0;
        var allowed=a.Status=="APPROVED"&&b.Status=="APPROVED"&&conflicts.Count==0&&a.Access=="SEPARATE"&&b.Access=="SEPARATE"&&
            (a.ZoneId!=b.ZoneId||a.Mode=="SEGMENT"&&segmentA!=null&&segmentB!=null&&segmentA!=segmentB)&&
            (distance>(double)(a.Buffer+b.Buffer)||touching);
        return Envelope.Ok(new{distanceMetres=distance,conflicts,decision=allowed?"POTENTIALLY_COMPATIBLE":"REVIEW",reservation=false,start=false});
    }
}
