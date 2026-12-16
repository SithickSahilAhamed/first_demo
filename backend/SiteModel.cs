using Microsoft.EntityFrameworkCore;
using System.ComponentModel.DataAnnotations;

public class SiteBooking:CapitalRow
{
    public string ProjectId {get;set;}=null!;
    public string OrderId {get;set;}=null!;
    public int OrderRevision {get;set;}
    public string VendorId {get;set;}=null!;
    public string Activity {get;set;}=null!;
    public string SegmentId {get;set;}=null!;
    public string ExtentId {get;set;}=null!;
    public int MapRevision {get;set;}
    public string Policy {get;set;}=null!;
    public string Region {get;set;}=null!;
    public string ZoneId {get;set;}=null!;
    public string TimeZone {get;set;}=null!;
    public DateTimeOffset Start {get;set;}
    public DateTimeOffset End {get;set;}
    [MaxLength(24)] public string Status {get;set;}=null!;
    public string Requester {get;set;}=null!;
    public string Lead {get;set;}=null!;
    public string? ParentId {get;set;}
    public string Reason {get;set;}=null!;
    public string Features {get;set;}=null!;
    public string? Marker {get;set;}
    public DateTimeOffset? OccupiedAt {get;set;}
    public DateTimeOffset? ClearedAt {get;set;}
    public string? ClearedBy {get;set;}
    public string? Clearance {get;set;}
}

public class ReservationCell:CapitalRow
{
    public string BookingId {get;set;}=null!;
    [MaxLength(100)] public string Resource {get;set;}=null!;
}

public class OccupancyEvent:CapitalRow
{
    public string BookingId {get;set;}=null!;
    public int Edition {get;set;}
    public string Kind {get;set;}=null!;
    public string ActorId {get;set;}=null!;
    public DateTimeOffset At {get;set;}
    public string Reason {get;set;}=null!;
    public string? PermitVersions {get;set;}
}

public class PermitPolicy:CapitalRow
{
    public string OrderId {get;set;}=null!;
    public string Types {get;set;}=null!;
    public string IssuerId {get;set;}=null!;
    public string Lead {get;set;}=null!;
    public string Officer {get;set;}=null!;
    public string GrantId {get;set;}=null!;
    public int GrantVersion {get;set;}
    public string Reason {get;set;}=null!;
}

public class SitePermit:CapitalRow
{
    public string ProjectId {get;set;}=null!;
    public string IssuerId {get;set;}=null!;
    [MaxLength(84)] public string Reference {get;set;}=null!;
    [MaxLength(32)] public string Kind {get;set;}=null!;
    public int Edition {get;set;}
    public string? PreviousId {get;set;}
    public string VendorId {get;set;}=null!;
    public string Activity {get;set;}=null!;
    public DateTimeOffset Start {get;set;}
    public DateTimeOffset End {get;set;}
    public TimeOnly Opens {get;set;}
    public TimeOnly Closes {get;set;}
    public string TimeZone {get;set;}=null!;
    public string Conditions {get;set;}=null!;
    public string Lead {get;set;}=null!;
    public string Coordinator {get;set;}=null!;
    public string? Verifier {get;set;}
    public string? GrantId {get;set;}
    public int GrantVersion {get;set;}
    public DateTimeOffset? SignedAt {get;set;}
    [MaxLength(20)] public string Status {get;set;}=null!;
    public string Reason {get;set;}=null!;
    public string DocumentId {get;set;}=null!;
}

public class PermitDocument:CapitalRow
{
    [MaxLength(100)] public string Source {get;set;}=null!;
    [MaxLength(64)] public string Digest {get;set;}=null!;
    public string FileName {get;set;}=null!;
    [System.Text.Json.Serialization.JsonIgnore] public byte[] Content {get;set;}=null!;
}

public class PermitScope:CapitalRow
{
    public string PermitId {get;set;}=null!;
    public string OrderId {get;set;}=null!;
    public int OrderRevision {get;set;}
    public string ExtentId {get;set;}=null!;
    public string SegmentId {get;set;}=null!;
    public int MapRevision {get;set;}
}

public class PermitUse:CapitalRow
{
    public string EventId {get;set;}=null!;
    public string PermitId {get;set;}=null!;
    public int Edition {get;set;}
}

public class EmergencyLog:CapitalRow
{
    public string BookingId {get;set;}=null!;
    public string SegmentId {get;set;}=null!;
    public string Authority {get;set;}=null!;
    public string Officer {get;set;}=null!;
    public DateTimeOffset Incident {get;set;}
    public DateTimeOffset Until {get;set;}
    public DateTimeOffset Recorded {get;set;}
    public string Reason {get;set;}=null!;
    public string Response {get;set;}=null!;
    public string Area {get;set;}=null!;
    public string Displaced {get;set;}=null!;
    public DateTimeOffset? ReassessedAt {get;set;}
    public string? ReassessedBy {get;set;}
    public string? Decision {get;set;}
}

public class SiteTask:CapitalRow
{
    public string BookingId {get;set;}=null!;
    public string? RelatedId {get;set;}
    [MaxLength(90)] public string Trigger {get;set;}=null!;
    public string Owner {get;set;}=null!;
    public DateTimeOffset Due {get;set;}
    public DateTimeOffset EscalateAt {get;set;}
    [MaxLength(32)] public string Kind {get;set;}=null!;
    [MaxLength(24)] public string Status {get;set;}=null!;
    public DateTimeOffset? AcknowledgedAt {get;set;}
    public DateTimeOffset? RespondedAt {get;set;}
    public string? Response {get;set;}
    public string? ActorId {get;set;}
}

public class BookingAlert:CapitalRow
{
    public string BookingId {get;set;}=null!;
    public string Recipient {get;set;}=null!;
    public string Kind {get;set;}=null!;
    public int Edition {get;set;}
}

public sealed partial class InfraDb
{
    public DbSet<SiteBooking> Bookings=>Set<SiteBooking>();
    public DbSet<ReservationCell> Cells=>Set<ReservationCell>();
    public DbSet<OccupancyEvent> Occupancy=>Set<OccupancyEvent>();
    public DbSet<PermitPolicy> PermitPolicies=>Set<PermitPolicy>();
    public DbSet<SitePermit> SitePermits=>Set<SitePermit>();
    public DbSet<PermitDocument> PermitFiles=>Set<PermitDocument>();
    public DbSet<PermitScope> PermitScopes=>Set<PermitScope>();
    public DbSet<PermitUse> PermitUses=>Set<PermitUse>();
    public DbSet<EmergencyLog> Emergencies=>Set<EmergencyLog>();
    public DbSet<SiteTask> SiteTasks=>Set<SiteTask>();
    public DbSet<BookingAlert> BookingAlerts=>Set<BookingAlert>();
    void SiteModel(ModelBuilder b){
        b.Entity<SiteBooking>().ToTable("reservations",t=>t.HasCheckConstraint("CK_reservations","[Start]<[End] AND [Status] IN ('REQUESTED','RESERVED','OCCUPIED','OVERRUN','RELEASED','CANCELLED','REPLACED')"));
        Link<SiteBooking,ProjectsRow>(b,"ProjectId");
        Link<SiteBooking,WorkOrder>(b,"OrderId");
        Link<SiteBooking,VendorsRow>(b,"VendorId");
        Link<SiteBooking,ExtentSegment>(b,"SegmentId");
        Link<SiteBooking,ExtentRevision>(b,"ExtentId");
        Link<SiteBooking,WorkZonesRow>(b,"ZoneId");
        Link<SiteBooking,UsersRow>(b,"Requester");
        Link<SiteBooking,UsersRow>(b,"Lead");
        Link<SiteBooking,SiteBooking>(b,"ParentId");
        Link<SiteBooking,UsersRow>(b,"ClearedBy");
        b.Entity<ReservationCell>().ToTable("reservation_cells").HasIndex(x=>new{x.Resource,x.BookingId}).IsUnique();
        Link<ReservationCell,SiteBooking>(b,"BookingId");
        b.Entity<OccupancyEvent>().ToTable("occupancy_events").HasIndex(x=>new{x.BookingId,x.Edition}).IsUnique();
        Link<OccupancyEvent,SiteBooking>(b,"BookingId");
        Link<OccupancyEvent,UsersRow>(b,"ActorId");
        b.Entity<PermitPolicy>().ToTable("permit_policies").HasIndex(x=>new{x.OrderId}).IsUnique();
        Link<PermitPolicy,WorkOrder>(b,"OrderId");
        Link<PermitPolicy,Party>(b,"IssuerId");
        Link<PermitPolicy,UsersRow>(b,"Lead");
        Link<PermitPolicy,UsersRow>(b,"Officer");
        Link<PermitPolicy,AccessGrant>(b,"GrantId");
        b.Entity<SitePermit>().ToTable("site_permits",t=>t.HasCheckConstraint("CK_site_permits","[Start]<[End] AND [Opens]<>[Closes]")).HasIndex(x=>new{x.IssuerId,x.Reference,x.Edition}).IsUnique();
        Link<SitePermit,ProjectsRow>(b,"ProjectId");
        Link<SitePermit,Party>(b,"IssuerId");
        Link<SitePermit,SitePermit>(b,"PreviousId");
        Link<SitePermit,VendorsRow>(b,"VendorId");
        Link<SitePermit,UsersRow>(b,"Lead");
        Link<SitePermit,UsersRow>(b,"Coordinator");
        Link<SitePermit,UsersRow>(b,"Verifier");
        Link<SitePermit,AccessGrant>(b,"GrantId");
        Link<SitePermit,PermitDocument>(b,"DocumentId");
        b.Entity<PermitDocument>().ToTable("permit_documents").HasIndex(x=>new{x.Source,x.Digest}).IsUnique();
        b.Entity<PermitScope>().ToTable("permit_scopes").HasIndex(x=>new{x.PermitId,x.OrderId,x.SegmentId}).IsUnique();
        Link<PermitScope,SitePermit>(b,"PermitId");
        Link<PermitScope,WorkOrder>(b,"OrderId");
        Link<PermitScope,ExtentRevision>(b,"ExtentId");
        Link<PermitScope,ExtentSegment>(b,"SegmentId");
        b.Entity<PermitUse>().ToTable("permit_uses").HasIndex(x=>new{x.EventId,x.PermitId}).IsUnique();
        Link<PermitUse,OccupancyEvent>(b,"EventId");
        Link<PermitUse,SitePermit>(b,"PermitId");
        b.Entity<EmergencyLog>().ToTable("emergency_events",t=>t.HasCheckConstraint("CK_emergency_events","Incident<Until"));
        Link<EmergencyLog,SiteBooking>(b,"BookingId");
        Link<EmergencyLog,ExtentSegment>(b,"SegmentId");
        Link<EmergencyLog,Party>(b,"Authority");
        Link<EmergencyLog,UsersRow>(b,"Officer");
        Link<EmergencyLog,UsersRow>(b,"ReassessedBy");
        b.Entity<SiteTask>().ToTable("site_response_tasks").HasIndex(x=>new{x.BookingId,x.Trigger}).IsUnique();
        Link<SiteTask,SiteBooking>(b,"BookingId");
        Link<SiteTask,SiteBooking>(b,"RelatedId");
        Link<SiteTask,UsersRow>(b,"Owner");
        Link<SiteTask,UsersRow>(b,"ActorId");
        b.Entity<BookingAlert>().ToTable("reservation_notices").HasIndex(x=>new{x.BookingId,x.Recipient,x.Edition}).IsUnique();
        Link<BookingAlert,SiteBooking>(b,"BookingId");
        Link<BookingAlert,UsersRow>(b,"Recipient");
        b.Entity<SiteBooking>().HasIndex(x=>new{x.Status,x.Start,x.End});
        b.Entity<SiteBooking>().HasIndex(x=>new{x.ProjectId,x.VendorId,x.Status});
        b.Entity<SitePermit>().HasIndex(x=>new{x.Status,x.End});
        b.Entity<SitePermit>().HasIndex(x=>x.PreviousId).IsUnique().HasFilter("[PreviousId] IS NOT NULL");
        b.Entity<PermitScope>().HasIndex(x=>new{x.OrderId,x.SegmentId,x.MapRevision});
        b.Entity<SiteTask>().HasIndex(x=>new{x.Owner,x.Status,x.Due});
    }
}
