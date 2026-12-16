using System.ComponentModel.DataAnnotations;
using Microsoft.EntityFrameworkCore;

public abstract class CapitalRow
{
    [MaxLength(36)] public string Id {get;set;}=Guid.NewGuid().ToString();
    public DateTimeOffset CreatedAt {get;set;}=DateTimeOffset.UtcNow;
    [ConcurrencyCheck] public int Revision {get;set;}=1;
}
public class Corridor:CapitalRow
{
    [MaxLength(90)] public string Code {get;set;}="";
    public string AuthorityId {get;set;}="";
    public string? PartnerId {get;set;}
    public DateOnly Start {get;set;}
    public DateOnly End {get;set;}
}
public class Programme:CapitalRow
{
    public string ProjectId {get;set;}="";
    public string AuthorityId {get;set;}="";
    public string ManagerId {get;set;}="";
    public string? SponsorId {get;set;}
    public string CorridorId {get;set;}="";
    public string Status {get;set;}="DRAFT";
    public string Objective {get;set;}="";
    public string Sanction {get;set;}="";
    public string Currency {get;set;}="";
    [Precision(19,4)] public decimal Proposed {get;set;}
    [Precision(19,4)] public decimal Approved {get;set;}
    public string? Cancellation {get;set;}
    public DateOnly Start {get;set;}
    public DateOnly End {get;set;}
}
public class ProjectPackage:CapitalRow
{
    public string ProjectId {get;set;}="";
    public string CorridorId {get;set;}="";
    public string OwnerId {get;set;}="";
    [MaxLength(80)] public string Code {get;set;}="";
    public string Measure {get;set;}="";
    public string Category {get;set;}="";
    public DateOnly Start {get;set;}
    public DateOnly End {get;set;}
    [Precision(19,4)] public decimal Limit {get;set;}
}
public class MeasuredStage:CapitalRow
{
    public string PackageId {get;set;}="";
    public int Edition {get;set;}
    [MaxLength(100)] public string Activity {get;set;}="";
    public string Measure {get;set;}="";
    public DateOnly Due {get;set;}
    [Precision(19,4)] public decimal Amount {get;set;}
}
public class PackageLink:CapitalRow
{
    public string PackageId {get;set;}="";
    public int Edition {get;set;}
    public string PredecessorId {get;set;}="";
}
public class BudgetEntry:CapitalRow
{
    public string ProjectId {get;set;}="";
    public string PackageId {get;set;}="";
    [MaxLength(96)] public string Source {get;set;}="";
    public string ActorId {get;set;}="";
    public string? AdjustmentOf {get;set;}
    public string Status {get;set;}="";
    public string Reason {get;set;}="";
    [Precision(19,4)] public decimal Amount {get;set;}
    [Precision(19,4)] public decimal Excess {get;set;}
    public int FundingRevision {get;set;}
}
public class ObligationTransfer:CapitalRow
{
    public string AssignmentId {get;set;}="";
    public string ReceiverId {get;set;}="";
    public string Scope {get;set;}="";
    public string SourceVersion {get;set;}="";
    public string SignerId {get;set;}="";
    public DateTimeOffset EffectiveAt {get;set;}
}
public class CommandReceipt:CapitalRow
{
    public string ProjectId {get;set;}="";
    public string ActorId {get;set;}="";
    public string GrantId {get;set;}="";
    public int GrantVersion {get;set;}
    [MaxLength(36)] public string Operation {get;set;}="";
    public string Kind {get;set;}="";
    public string Target {get;set;}="";
    public string Reason {get;set;}="";
    public int Prior {get;set;}
    public string Result {get;set;}="";
    public string Snapshot {get;set;}="";
}
public sealed partial class InfraDb
{
    public DbSet<Corridor> Corridors=>Set<Corridor>();
    public DbSet<Programme> Programmes=>Set<Programme>();
    public DbSet<ProjectPackage> Packages=>Set<ProjectPackage>();
    public DbSet<MeasuredStage> Stages=>Set<MeasuredStage>();
    public DbSet<PackageLink> Links=>Set<PackageLink>();
    public DbSet<BudgetEntry> Journal=>Set<BudgetEntry>();
    public DbSet<ObligationTransfer> Transfers=>Set<ObligationTransfer>();
    public DbSet<CommandReceipt> Receipts=>Set<CommandReceipt>();
    static void Link<T,U>(ModelBuilder b,string key) where T:class where U:class =>
        b.Entity<T>().HasOne<U>().WithMany().HasForeignKey(key).OnDelete(DeleteBehavior.Restrict);
    void CapitalModel(ModelBuilder b)
    {
        RegisterModel(b);
        OrderModel(b);
        SiteModel(b);
        b.Entity<Corridor>().ToTable("corridors").HasIndex(x=>x.Code).IsUnique();
        Link<Corridor,Party>(b,"AuthorityId");Link<Corridor,Party>(b,"PartnerId");
        b.Entity<Programme>().ToTable("funding_programmes",t=>t.HasCheckConstraint("CK_capital","Approved>=0 AND Proposed>=0")).HasIndex(x=>x.ProjectId).IsUnique();
        Link<Programme,ProjectsRow>(b,"ProjectId");Link<Programme,Corridor>(b,"CorridorId");
        Link<Programme,UsersRow>(b,"ManagerId");Link<Programme,UsersRow>(b,"SponsorId");Link<Programme,Party>(b,"AuthorityId");
        b.Entity<ProjectPackage>().ToTable("project_packages",t=>t.HasCheckConstraint("CK_package_dates","[Start]<=[End] AND [Limit]>0")).HasIndex(x=>new{x.ProjectId,x.Code}).IsUnique();
        Link<ProjectPackage,ProjectsRow>(b,"ProjectId");Link<ProjectPackage,Corridor>(b,"CorridorId");Link<ProjectPackage,UsersRow>(b,"OwnerId");
        b.Entity<MeasuredStage>().ToTable("measured_stages").HasIndex(x=>new{x.PackageId,x.Edition,x.Activity}).IsUnique();
        Link<MeasuredStage,ProjectPackage>(b,"PackageId");
        b.Entity<PackageLink>().ToTable("package_dependencies").HasIndex(x=>new{x.PackageId,x.Edition,x.PredecessorId}).IsUnique();
        Link<PackageLink,ProjectPackage>(b,"PackageId");Link<PackageLink,ProjectPackage>(b,"PredecessorId");
        b.Entity<BudgetEntry>().ToTable("budget_entries").HasIndex(x=>new{x.ProjectId,x.Source}).IsUnique();
        Link<BudgetEntry,ProjectPackage>(b,"PackageId");Link<BudgetEntry,ProjectsRow>(b,"ProjectId");
        Link<BudgetEntry,UsersRow>(b,"ActorId");Link<BudgetEntry,BudgetEntry>(b,"AdjustmentOf");
        b.Entity<ObligationTransfer>().ToTable("obligation_transfers").HasIndex(x=>new{x.AssignmentId,x.SourceVersion}).IsUnique();
        Link<ObligationTransfer,WorkAssignmentsRow>(b,"AssignmentId");Link<ObligationTransfer,Party>(b,"ReceiverId");Link<ObligationTransfer,UsersRow>(b,"SignerId");
        b.Entity<CommandReceipt>().ToTable("controlled_history",t=>t.UseSqlOutputClause(false)).HasIndex(x=>new{x.ActorId,x.Operation}).IsUnique();
        Link<CommandReceipt,ProjectsRow>(b,"ProjectId");Link<CommandReceipt,AccessGrant>(b,"GrantId");Link<CommandReceipt,UsersRow>(b,"ActorId");
        b.Entity<Programme>().HasQueryFilter(x=>!Scoped || (VendorKey==null && x.AuthorityId==PartyKey && ProjectKeys.Contains(x.ProjectId)));
        b.Entity<ProjectPackage>().HasQueryFilter(x=>!Scoped || (VendorKey==null && ProjectKeys.Contains(x.ProjectId)));
        b.Entity<BudgetEntry>().HasQueryFilter(x=>!Scoped || (VendorKey==null && ProjectKeys.Contains(x.ProjectId)));
        b.Entity<CommandReceipt>().HasQueryFilter(x=>!Scoped || ProjectKeys.Contains(x.ProjectId) && (VendorKey==null || x.ActorId==Actor));
    }
}
