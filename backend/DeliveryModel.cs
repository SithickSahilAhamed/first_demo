using Microsoft.EntityFrameworkCore;
using System.ComponentModel.DataAnnotations;

// Ordered decisions with immutable inputs. No stored balance or live payment instruction.
public sealed class DeliveryEntry:CapitalRow {
    public string ItemId {get;set;}=null!;
    public string ActorId {get;set;}=null!;
    public string GrantId {get;set;}=null!;
    public int GrantRevision {get;set;}
    public string? PreviousId {get;set;}
    public Guid? PhotoId {get;set;}
    [MaxLength(36)] public string Kind {get;set;}=null!;
    [MaxLength(180)] public string? UniqueKey {get;set;}
    [MaxLength(120)] public string? Reference {get;set;}
    public string Reason {get;set;}=null!;
    public string Details {get;set;}=null!;
    public DateTimeOffset At {get;set;}
    [Precision(19,6)] public decimal? Quantity {get;set;}
    [Precision(19,4)] public decimal? Amount {get;set;}
}
public sealed class CaptureAttempt:CapitalRow {
    public string ActorId {get;set;}=null!;
    public string Operation {get;set;}=null!;
    public DateTimeOffset Received {get;set;}=DateTimeOffset.UtcNow;
    public bool Replay {get;set;}
}
public sealed class CommunityTicket:CapitalRow {
    [MaxLength(500)] public string? ResidentFeedback {get;set;}
    [MaxLength(120)] public string? ResponsibilityReview {get;set;}
    public string PublicationId {get;set;}=null!;
    [MaxLength(64)] public string LookupHash {get;set;}=null!;
    [MaxLength(500)] public string Description {get;set;}=null!;
    public string Status {get;set;}="OPEN";
    public double Longitude {get;set;}
    public double Latitude {get;set;}
}
public sealed partial class InfraDb {
    public DbSet<DeliveryEntry> Delivery=>Set<DeliveryEntry>();
    public DbSet<CommunityTicket> Tickets=>Set<CommunityTicket>();
    void DeliveryModel(ModelBuilder b){
        var attempts=b.Entity<CaptureAttempt>().ToTable("capture_attempts");
        attempts.HasIndex(a=>new{a.ActorId,a.Operation,a.Received});
        Link<CaptureAttempt,UsersRow>(b,"ActorId");
        var e=b.Entity<DeliveryEntry>().ToTable("delivery_journal",t=>{
            t.UseSqlOutputClause(false);
            t.HasCheckConstraint("CK_delivery_revision","Revision>0 AND ISJSON(Details)=1 AND GrantRevision>0");
        });
        Link<DeliveryEntry,ExecutionBinding>(b,"ItemId");
        Link<DeliveryEntry,UsersRow>(b,"ActorId");
        Link<DeliveryEntry,AccessGrant>(b,"GrantId");
        Link<DeliveryEntry,DeliveryEntry>(b,"PreviousId");
        e.HasOne<SitePhoto>().WithMany().HasForeignKey(x=>x.PhotoId).OnDelete(DeleteBehavior.Restrict);
        e.HasIndex(x=>new{x.ItemId,x.Revision}).IsUnique();
        e.HasIndex(x=>new{x.Kind,x.ItemId,x.At});
        e.HasIndex(x=>x.UniqueKey).IsUnique().HasFilter("[UniqueKey] IS NOT NULL");
        e.HasQueryFilter(x=>!Scoped||Executions.Any(a=>a.Id==x.ItemId));
        var t=b.Entity<CommunityTicket>().ToTable("community_tickets",q=>q.HasCheckConstraint("CK_ticket_coordinates","Longitude BETWEEN -180 AND 180 AND Latitude BETWEEN -90 AND 90"));
        Link<CommunityTicket,DeliveryEntry>(b,"PublicationId");
        t.HasIndex(x=>x.LookupHash).IsUnique();
    }
}
