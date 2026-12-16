using Microsoft.EntityFrameworkCore;
using NetTopologySuite.Geometries;
using System.Text.Json;

public record SiteWindow(string OrderId,int OrderRevision,string VendorId,string Activity,string SegmentId,int MapRevision,
    string Mode,DateTimeOffset Start,DateTimeOffset End,string TimeZone);
public record Footprint(ExtentRevision Map,ExtentSegment Segment,Polygon Area,ConflictFeature[] Features,string[] Keys);
public record SiteConflict(bool Ready,string Code,string Message,string Owner,string Next,string? Reference=null,DateTimeOffset? Option=null);
public record EvaluatedSite(WorkOrder Order,Footprint Land,SiteWindow Window,PermitPolicy Policy);
public sealed class SiteClock(IHostEnvironment host,IConfiguration config){
    public bool Test=>host.IsEnvironment("QA")&&new Microsoft.Data.SqlClient.SqlConnectionStringBuilder(config.GetConnectionString("InfraPulse")).InitialCatalog is Bootstrap.SiteSandbox or Bootstrap.OneDemo;
    public DateTimeOffset Now=>Test&&config["S05_CLOCK"] is string file?
        DateTimeOffset.Parse(File.ReadAllText(file).Trim(),System.Globalization.CultureInfo.InvariantCulture).ToUniversalTime():DateTimeOffset.UtcNow;
    public const string Zone="Asia/Kolkata";
    public static DateTime Local(DateTimeOffset t)=>TimeZoneInfo.ConvertTime(t,TimeZoneInfo.FindSystemTimeZoneById(Zone)).DateTime;
}

// A candidate query is global. The caller receives the reason and an opaque reference only.
public sealed partial class SpatialDecision(InfraDb db,SiteClock clock,AuditService systemAudit){
    public const string Busy="This extent is occupied. Review the conflict map or select another slot.";
    public const string Missing="The permit does not cover this activity here and now. Contact the permit coordinator.";
    public const string Legacy="Open the reservation and permit registers. The site lead must check occupancy, signed order, permits and predecessor clearance.";
    public static ApiFailure Deny(string code,string field,string message,int status=422,string owner="Planner")=>
        new(message,status,new{code,field,owner,next=message});
    public static bool Overlap(DateTimeOffset a,DateTimeOffset b,DateTimeOffset c,DateTimeOffset d)=>a<d&&c<b;
    public static bool Active(SiteBooking b)=>b.OccupiedAt!=null&&b.ClearedAt==null;
    public static bool Hours(TimeOnly h,TimeOnly open,TimeOnly close)=>open<close?h>=open&&h<close:h>=open||h<close;
    public static bool Inside(DateTimeOffset a,DateTimeOffset b,DateOnly start,DateOnly end)=>
        a<b&&DateOnly.FromDateTime(SiteClock.Local(a))>=start&&DateOnly.FromDateTime(SiteClock.Local(b.AddTicks(-1)))<=end;
    public static SiteWindow Window(SiteBooking b)=>new(b.OrderId,b.OrderRevision,b.VendorId,b.Activity,b.SegmentId,b.MapRevision,b.Policy,b.Start,b.End,b.TimeZone);
    // Bounded local envelope. Refuse dateline, polar and oversized footprints instead of truncating cells.
    static string[] Keys(ExtentRevision map,Polygon area,ConflictFeature[] features){
        var keys=new SortedSet<string>(StringComparer.Ordinal){"parent/"+map.ZoneId};
        void Cover(Geometry shape,decimal margin){
            var e=shape.EnvelopeInternal;
            if(e.Width>.25||e.Height>.25||Math.Max(Math.Abs(e.MinY),Math.Abs(e.MaxY))>70||e.MinX< -179||e.MaxX>179||margin>5000)
                throw Deny("AREA_REVIEW","geometry","Subdivide or obtain a local engineering review.");
            // Overestimate buffer at the worst permitted latitude and include geodesic curvature.
            double pad=((double)margin+40)/30000;
            int Cell(double v)=>(int)Math.Floor(v*250);
            for(int x=Cell(e.MinX-pad);x<=Cell(e.MaxX+pad);x++)
            for(int y=Cell(e.MinY-pad);y<=Cell(e.MaxY+pad);y++){
                keys.Add(FormattableString.Invariant($"cell/{x}/{y}"));
                if(keys.Count>2000)throw Deny("AREA_REVIEW","geometry","Subdivide the approved footprint.");
            }
        }
        Cover(area,map.Buffer);
        foreach(var f in features){
            Cover(f.Shape,map.Buffer+f.Radius);
            keys.Add("feature/"+IdentityService.Hash(f.Kind+"|"+f.Name.Trim().ToUpperInvariant()));
        }
        return keys.ToArray();
    }
    public async Task<Footprint> Land(string extent,string segment){
        var m=await db.Extents.SingleAsync(x=>x.Id==extent);
        var s=await db.Segments.SingleOrDefaultAsync(x=>x.Id==segment&&x.ExtentId==extent)??throw Deny("SEGMENT","segmentId","Choose an approved segment.");
        var shape=m.Mode=="SEGMENT"?s.Shape:m.Shape;
        var features=await db.Features.Where(f=>f.ExtentId==extent).OrderBy(x=>x.Id).ToArrayAsync();
        return new(m,s,shape,features,Keys(m,shape,features));
    }
    // Disposable QA process only. Exercise alternative engineering distances with the
    // approved shapes. No detached policy variant is written to the database.
    public async Task CheckBuffer(string key){
        if(!clock.Test||string.IsNullOrEmpty(key))throw new InvalidOperationException();
        async Task<Footprint> Load(string name){
            var w=await db.Orders.IgnoreQueryFilters().SingleAsync(o=>o.ProjectId==key+"a"&&o.Code==name);
            return await Land(w.ExtentId,w.SegmentId);
        }
        var street=await Load("STREET");var edge=await Load("EDGE");
        db.ChangeTracker.Clear();
        if(await Clash(street,edge)!=null)throw new InvalidOperationException();
        street.Map.Buffer=5;
        var extended=street with{Keys=Keys(street.Map,street.Area,street.Features)};
        if(await Clash(extended,edge)!="BUFFER"||!extended.Keys.Intersect(edge.Keys).Any(k=>k.StartsWith("cell/")))
            throw new InvalidOperationException();
        var now=clock.Now;
        if(Overlap(now,now.AddMinutes(1),now.AddMinutes(1),now.AddMinutes(2))||
           Hours(new(12,0),new(9,0),new(12,0))||!Hours(new(0,0),new(23,0),new(1,0)))throw new InvalidOperationException();
    }
    public async Task Lock(IEnumerable<string> resources){
        var json=JsonSerializer.Serialize(resources.Distinct().Order(StringComparer.Ordinal));
        await db.Database.ExecuteSqlInterpolatedAsync($"""
        DECLARE @resource nvarchar(255),@result int;
        DECLARE cells CURSOR LOCAL FAST_FORWARD FOR
          SELECT N'InfraPulse.Site/'+[value] FROM OPENJSON({json}) ORDER BY CAST([key] AS int);
        OPEN cells;
        FETCH NEXT FROM cells INTO @resource;
        WHILE @@FETCH_STATUS=0 BEGIN
          EXEC @result=sys.sp_getapplock @Resource=@resource,@LockOwner='Transaction',@LockMode='Exclusive',@LockTimeout=8000;
          IF @result<0 THROW 51005,'Spatial lock unavailable',1;
          FETCH NEXT FROM cells INTO @resource;
        END;
        CLOSE cells;
        DEALLOCATE cells;
        """);
    }
    public async Task<bool> Covers(Polygon outer,Polygon inner){
        if(outer.EqualsExact(inner))return true;
        // Geography overlay may return a zero-area LineString on a coincident edge.
        // Require full topological coverage too. No positive area or distance tolerance.
        if(!outer.Covers(inner))return false;
        return await db.Database.SqlQuery<double>($"SELECT geography::STGeomFromText({inner.AsText()},4326).STDifference(geography::STGeomFromText({outer.AsText()},4326)).STArea() AS [Value]").SingleAsync()==0;
    }
    async Task<double> Distance(Geometry a,Geometry b)=>
        await db.Database.SqlQuery<double>($"SELECT geography::STGeomFromText({a.AsText()},4326).STDistance(geography::STGeomFromText({b.AsText()},4326)) AS [Value]").SingleAsync();
    public async Task GuardExclusions(Footprint f){
        if(await db.Features.AnyAsync(x=>x.Kind=="EXCLUSION"&&db.Extents.Any(m=>m.Id==x.ExtentId&&m.Status=="APPROVED")&&
            x.Shape.Distance(f.Area)<=(double)(x.Radius+f.Map.Buffer)))
            throw Deny("EXCLUSION","segmentId","Road authority must resolve the exclusion.",422,"Road authority");
    }
    public async Task<string?> Clash(Footprint a,Footprint b){
        if(a.Map.ZoneId==b.Map.ZoneId&&(a.Map.Mode!="SEGMENT"||b.Map.Mode!="SEGMENT"||a.Map.Access!="SEPARATE"||b.Map.Access!="SEPARATE"))return "EXCLUSIVE_PARENT";
        var pad=a.Map.Buffer+b.Map.Buffer;
        foreach(var f in a.Features){
            foreach(var g in b.Features){
                if(f.Kind==g.Kind&&f.Name.Trim().Equals(g.Name.Trim(),StringComparison.OrdinalIgnoreCase)&&f.Kind is "ACCESS" or "JUNCTION" or "STAGING" ||
                   await Distance(f.Shape,g.Shape)<=(double)(pad+f.Radius+g.Radius))return "SHARED_FEATURE";
            }
            if(await Distance(f.Shape,b.Area)<=(double)(pad+f.Radius))return "CONTROLLED_ACCESS";
        }
        foreach(var g in b.Features)if(await Distance(g.Shape,a.Area)<=(double)(pad+g.Radius))return "CONTROLLED_ACCESS";
        var distance=await Distance(a.Area,b.Area);
        if(distance>(double)pad)return null;
        if(pad==0&&a.Map.Endpoints=="SHARED"&&b.Map.Endpoints=="SHARED"&&a.Map.Access=="SEPARATE"&&b.Map.Access=="SEPARATE"&&
            (a.Segment.End==b.Segment.Start||b.Segment.End==a.Segment.Start)&&
            await db.Database.SqlQuery<double>($"SELECT geography::STGeomFromText({a.Area.AsText()},4326).STIntersection(geography::STGeomFromText({b.Area.AsText()},4326)).STArea() AS [Value]").SingleAsync()==0)return null;
        return distance>0?"BUFFER":a.Map.Side==b.Map.Side?"ROAD_SIDE":"FOOTPRINT";
    }
    public IQueryable<SiteBooking> Candidates(string[] keys)=>db.Bookings.Where(b=>
        db.Cells.Any(c=>c.BookingId==b.Id&&keys.Contains(c.Resource)));
    public async Task<SiteConflict> Check(EvaluatedSite s,string? except=null){
        var start=s.Window.Start;var end=s.Window.End;
        var rows=await Candidates(s.Land.Keys).Where(b=>b.Id!=except&&
            (b.OccupiedAt!=null&&b.ClearedAt==null||b.Status=="RESERVED"&&b.Start<end&&start<b.End)).OrderBy(b=>b.End).ToListAsync();
        SiteConflict? conflict=null;
        foreach(var other in rows){
            var clash=await Clash(s.Land,await Land(other.ExtentId,other.SegmentId));
            if(clash==null)continue;
            var reference=IdentityService.Hash(other.Id+"|"+s.Order.ProjectId)[..12];
            if(Active(other))return new(false,"UNCLEARED",Busy,"Site lead","Confirm physical clearance. No reliable end time.",reference);
            conflict=new(false,clash,Busy,"Manager","Review conflict map or preview a later window.",reference);
        }
        return conflict??new(true,"AVAILABLE","No competing reservation. Commit to secure the slot.","Planner","Reserve after checking the order.");
    }
}
