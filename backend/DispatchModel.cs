using Microsoft.EntityFrameworkCore;
using System.ComponentModel.DataAnnotations;

// A segment release is tied to a single package and map edition. A missing gate never grants access.
public class SitePackage {
    [MaxLength(36)] public string Id {get;set;} = null!;
    public string ProjectId {get;set;} = null!;
    public string VendorId {get;set;} = null!;
    public string DepartmentId {get;set;} = null!;
    public string Activity {get;set;} = null!;
    public string Drawing {get;set;} = null!;
    public string Specification {get;set;} = null!;
    [Precision(19,2)] public decimal Amount {get;set;}
    public string Unit {get;set;} = "m";
}
public class DispatchItem {
    [MaxLength(36)] public string Id {get;set;} = null!;
    public string PackageId {get;set;} = null!;
    public string ZoneId {get;set;} = null!;
    public string? AssignmentId {get;set;}
    public string? OrderId {get;set;}
    public string? PermitRef {get;set;}
    public string? MapDigest {get;set;}
    public DateTimeOffset From {get;set;}
    public DateTimeOffset Until {get;set;}
    public DateTimeOffset? PermitFrom {get;set;}
    public DateTimeOffset? PermitUntil {get;set;}
    public string? Booking {get;set;}
    public string? Conflict {get;set;}
    public string? Hold {get;set;}
    public string? AcceptedBy {get;set;}
    public DateTimeOffset? Started {get;set;}
    public bool Paused {get;set;}
    [Precision(12,2)] public decimal Quantity {get;set;}
    [ConcurrencyCheck] public int Version {get;set;}=1;
}
public class StageGate {
    public bool? Withdrawn {get;set;}
    public string ItemId {get;set;}=null!;
    public string PriorId {get;set;}=null!;
}
public class SiteMilestone {
    public int Id {get;set;}
    public string ItemId {get;set;}=null!;
    public string Check {get;set;}=null!;
    public DateTimeOffset Due {get;set;}
}
public class CrewShift {
    public DateOnly? WorkDay {get;set;}
    public int? Edition {get;set;}
    public DateTimeOffset? Opened {get;set;}
    public DateTimeOffset? Closed {get;set;}
    [MaxLength(36)] public string Id {get;set;}=null!;
    public string ItemId {get;set;}=null!;
    public string AuthorId {get;set;}=null!;
    public string? PriorId {get;set;}
    public string? CorrectsId {get;set;}
    public string? SupervisorId {get;set;}
    public string? Feedback {get;set;}
    public DateTimeOffset? Reviewed {get;set;}
    public DateTimeOffset At {get;set;}
    public string State {get;set;}="Submitted";
    [Precision(12,2)] public decimal Quantity {get;set;}
    public string Crew {get;set;}=null!;
    public string Plant {get;set;}=null!;
    public string Batch {get;set;}=null!;
    public string Weather {get;set;}=null!;
    public string Obstruction {get;set;}=null!;
    public string Handover {get;set;}=null!;
    public int IdleMinutes {get;set;}
}
public class ScopeChange {
    public int Id {get;set;}
    public string ItemId {get;set;}=null!;
    public string AuthorId {get;set;}=null!;
    public int Revision {get;set;}
    [Precision(12,2)] public decimal Extra {get;set;}
    public string Reason {get;set;}=null!;
    public string? OfficerId {get;set;}
    public string? Instruction {get;set;}
    public string State {get;set;}="Pending";
}
public class SiteEvent {
    public long Id {get;set;}
    public string? ItemId {get;set;}
    public string ActorId {get;set;}=null!;
    public string GrantId {get;set;}=null!;
    public int GrantRevision {get;set;}
    public string Subject {get;set;}=null!;
    [MaxLength(72)] public string Operation {get;set;}=null!;
    public string Digest {get;set;}=null!;
    public string Reference {get;set;}=null!;
    public string Action {get;set;}=null!;
    public string Detail {get;set;}=null!;
    public int Version {get;set;}
    public int Status {get;set;}
    public DateTimeOffset At {get;set;}
}
public class SiteNotice {
    public long Id {get;set;}
    public SiteEvent Event {get;set;}=null!;
    public long EventId {get;set;}
    public string RecipientId {get;set;}=null!;
    public DateTimeOffset? ReadAt {get;set;}
    public DateTimeOffset? ResolvedAt {get;set;}
}
public class ContractorProfile {
    public string VendorId {get;set;}=null!;
    public string Trade {get;set;}=null!;
    public int Years {get;set;}
    public int Workforce {get;set;}
    public string Equipment {get;set;}=null!;
    [ConcurrencyCheck] public int Version {get;set;}=1;
}
public class PlantUnit {
    [MaxLength(36)] public string Id {get;set;}=null!;
    public string VendorId {get;set;}=null!;
    public string Name {get;set;}=null!;
}
public class SiteDelivery {
    [MaxLength(36)] public string Id {get;set;}=null!;
    public string ItemId {get;set;}=null!;
    public string Material {get;set;}=null!;
    public string Batch {get;set;}=null!;
    public string Unit {get;set;}=null!;
    [Precision(12,2)] public decimal Quantity {get;set;}
    public DateTimeOffset Received {get;set;}
    public string ReceiverId {get;set;}=null!;
}
public sealed partial class InfraDb {
    void DispatchModel(ModelBuilder b){
        PhotoModel(b);
        ExecutionModel(b);
        b.Entity<PlantUnit>().ToTable("plant_units").HasOne<VendorsRow>().WithMany().HasForeignKey(u=>u.VendorId).OnDelete(DeleteBehavior.Restrict);
        var delivery=b.Entity<SiteDelivery>().ToTable("site_deliveries");
        delivery.HasOne<DispatchItem>().WithMany().HasForeignKey(x=>x.ItemId).OnDelete(DeleteBehavior.Restrict);
        delivery.HasOne<UsersRow>().WithMany().HasForeignKey(x=>x.ReceiverId).OnDelete(DeleteBehavior.Restrict);
        delivery.Property(x=>x.Batch).HasMaxLength(100);
        delivery.HasIndex(x=>new{x.ItemId,x.Batch}).IsUnique();
        var p=b.Entity<SitePackage>().ToTable("site_packages");
        p.HasOne<ProjectsRow>().WithMany().HasForeignKey(x=>x.ProjectId);
        p.HasOne<Party>().WithMany().HasForeignKey(x=>x.DepartmentId);
        p.HasOne<VendorsRow>().WithMany().HasForeignKey(x=>x.VendorId);
        var d=b.Entity<DispatchItem>().ToTable("dispatch_items");
        d.HasOne<SitePackage>().WithMany().HasForeignKey(x=>x.PackageId);
        d.HasOne<WorkZonesRow>().WithMany().HasForeignKey(x=>x.ZoneId);
        d.HasOne<WorkAssignmentsRow>().WithMany().HasForeignKey(x=>x.AssignmentId);
        d.HasOne<WorkOrder>().WithMany().HasForeignKey(x=>x.OrderId);
        d.HasOne<UsersRow>().WithMany().HasForeignKey(x=>x.AcceptedBy);
        d.HasIndex(x=>x.AssignmentId).IsUnique();
        d.HasIndex(x=>new{x.PackageId,x.ZoneId}).IsUnique();
        var g=b.Entity<StageGate>().ToTable("stage_gates");
        g.HasKey(x=>new{x.ItemId,x.PriorId});
        g.HasQueryFilter(x=>x.Withdrawn!=true);
        g.HasOne<DispatchItem>().WithMany().HasForeignKey(x=>x.PriorId);
        g.HasOne<DispatchItem>().WithMany().HasForeignKey(x=>x.ItemId);
        b.Entity<SiteMilestone>().ToTable("site_milestones").HasOne<DispatchItem>().WithMany().HasForeignKey(x=>x.ItemId);
        var s=b.Entity<CrewShift>().ToTable("crew_shifts");
        s.HasOne<DispatchItem>().WithMany().HasForeignKey(x=>x.ItemId);
        s.HasOne<UsersRow>().WithMany().HasForeignKey(x=>x.AuthorId);
        s.HasOne<UsersRow>().WithMany().HasForeignKey(x=>x.SupervisorId);
        s.HasOne<CrewShift>().WithMany().HasForeignKey(x=>x.PriorId);
        s.HasOne<CrewShift>().WithMany().HasForeignKey(x=>x.CorrectsId);
        s.HasIndex(x=>x.CorrectsId).IsUnique();
        var c=b.Entity<ScopeChange>().ToTable("scope_changes");
        c.HasOne<DispatchItem>().WithMany().HasForeignKey(x=>x.ItemId);
        c.HasOne<UsersRow>().WithMany().HasForeignKey(x=>x.AuthorId);
        c.HasOne<UsersRow>().WithMany().HasForeignKey(x=>x.OfficerId);
        c.HasIndex(x=>new{x.ItemId,x.Revision}).IsUnique();
        var e=b.Entity<SiteEvent>().ToTable("site_events",t=>t.UseSqlOutputClause(false));
        e.HasOne<DispatchItem>().WithMany().HasForeignKey(x=>x.ItemId);
        e.HasOne<UsersRow>().WithMany().HasForeignKey(x=>x.ActorId);
        e.HasOne<AccessGrant>().WithMany().HasForeignKey(x=>x.GrantId);
        e.HasIndex(x=>new{x.ActorId,x.Operation}).IsUnique();
        var n=b.Entity<SiteNotice>().ToTable("site_notices");
        n.HasOne<UsersRow>().WithMany().HasForeignKey(x=>x.RecipientId);
        n.HasIndex(x=>new{x.EventId,x.RecipientId}).IsUnique();
        var v=b.Entity<ContractorProfile>().ToTable("contractor_profiles");
        v.HasKey(x=>x.VendorId);
        v.HasOne<VendorsRow>().WithMany().HasForeignKey(x=>x.VendorId);
        foreach(var type in new[]{typeof(SitePackage),typeof(DispatchItem),typeof(StageGate),typeof(SiteMilestone),
            typeof(CrewShift),typeof(ScopeChange),typeof(SiteEvent),typeof(SiteNotice),typeof(ContractorProfile)})
            foreach(var fk in b.Entity(type).Metadata.GetForeignKeys()) fk.DeleteBehavior=DeleteBehavior.Restrict;
    }
}
