using System.ComponentModel.DataAnnotations;
using Microsoft.EntityFrameworkCore;

public class TermSource:CapitalRow
{
    public string ProjectId {get;set;}=null!;
    public string AwardId {get;set;}=null!;
    public string IssuerId {get;set;}=null!;
    public string VendorId {get;set;}=null!;
    public string DocumentId {get;set;}=null!;
    public string? DrawingId {get;set;}
    public string AgreementVersionId {get;set;}=null!;
    public string AgreementId {get;set;}=null!;
    public string AuthorId {get;set;}=null!;
    public string? PreviousId {get;set;}
    public int Edition {get;set;}
    public string Kind {get;set;}=null!;
    public string Digest {get;set;}=null!;
    public string? DrawingDigest {get;set;}
    public string Status {get;set;}=null!;
    public DateOnly Start {get;set;}
    public DateOnly End {get;set;}
    public string? Parser {get;set;}
    public string? Mapping {get;set;}
    public string? Outcome {get;set;}
    public string? ReviewerId {get;set;}
    public string? ApprovalGrant {get;set;}
    public int ApprovalVersion {get;set;}
}
public class TermClause:CapitalRow
{
    public string SourceId {get;set;}=null!;
    public int Page {get;set;}
    public int Start {get;set;}
    public int End {get;set;}
    public string Passage {get;set;}=null!;
    public string Title {get;set;}=null!;
    public string Kind {get;set;}=null!;
    public string? Unit {get;set;}
    public string? Proposed {get;set;}
    public string? Rate {get;set;}
    public string? Tolerance {get;set;}
    public string? Method {get;set;}
    public string Uncertainty {get;set;}=null!;
    public string Status {get;set;}=null!;
    public string? Correction {get;set;}
}
public class ClauseReview:CapitalRow
{
    public string SourceId {get;set;}=null!;
    public string? ClauseId {get;set;}
    public string ReviewerId {get;set;}=null!;
    public string GrantId {get;set;}=null!;
    public string Decision {get;set;}=null!;
    public string Reason {get;set;}=null!;
    public string? Evidence {get;set;}
    public int Edition {get;set;}
}
public class ImpactHold:CapitalRow
{
    public string ReviewId {get;set;}=null!;
    public string OrderId {get;set;}=null!;
    [MaxLength(36)] public string Kind {get;set;}=null!;
    [MaxLength(36)] public string Target {get;set;}=null!;
    public string Owner {get;set;}=null!;
    public string? ConfirmedBy {get;set;}
    public string? Reason {get;set;}
}
public class WorkOrder:CapitalRow
{
    public string ProjectId {get;set;}=null!;
    public string PackageId {get;set;}=null!;
    public string AwardId {get;set;}=null!;
    public string BuyerId {get;set;}=null!;
    public string VendorId {get;set;}=null!;
    public string SourceId {get;set;}=null!;
    public string SegmentId {get;set;}=null!;
    public string ExtentId {get;set;}=null!;
    public int MapRevision {get;set;}
    public string AuthorId {get;set;}=null!;
    public string? IssuerId {get;set;}
    public string? GrantId {get;set;}
    public int GrantVersion {get;set;}
    [MaxLength(64)] public string Code {get;set;}=null!;
    public int Edition {get;set;}
    public string? PreviousId {get;set;}
    public string Scope {get;set;}=null!;
    public string Activity {get;set;}=null!;
    public DateOnly Start {get;set;}
    public DateOnly End {get;set;}
    public string Pricing {get;set;}=null!;
    public string Currency {get;set;}=null!;
    public string Status {get;set;}=null!;
    public string? Snapshot {get;set;}
    [Precision(19,4)] public decimal Total {get;set;}
    public string? CommitmentId {get;set;}
}
public class BoqLine:CapitalRow
{
    public string OrderId {get;set;}=null!;
    [MaxLength(64)] public string Ref {get;set;}=null!;
    public string Description {get;set;}=null!;
    public string Unit {get;set;}=null!;
    [Precision(19,6)] public decimal Quantity {get;set;}
    [Precision(19,4)] public decimal Rate {get;set;}
    public string Currency {get;set;}=null!;
    public string Method {get;set;}=null!;
    [Precision(19,6)] public decimal Tolerance {get;set;}
    public string ClauseId {get;set;}=null!;
    public string MilestoneId {get;set;}=null!;
    [Precision(19,4)] public decimal Amount {get;set;}
}
public class StagePlan:CapitalRow
{
    public string OrderId {get;set;}=null!;
    public int Sequence {get;set;}
    public string Activity {get;set;}=null!;
    public string Views {get;set;}=null!;
    public string Check {get;set;}=null!;
    public string? Method {get;set;}
    [Precision(19,6)] public decimal? Minimum {get;set;}
    [Precision(19,6)] public decimal? Maximum {get;set;}
    public string? Unit {get;set;}
    public string? Sampling {get;set;}
    public string? Lab {get;set;}
    public string? Witness {get;set;}
    public string EngineerId {get;set;}=null!;
    public int? Predecessor {get;set;}
    public bool Conceal {get;set;}
    public string Correction {get;set;}=null!;
    public string MilestoneId {get;set;}=null!;
    public string? NotApplicable {get;set;}
}
public class PlanApproval:CapitalRow
{
    public string OrderId {get;set;}=null!;
    public string EngineerId {get;set;}=null!;
    public string GrantId {get;set;}=null!;
    public int GrantVersion {get;set;}
    public string Digest {get;set;}=null!;
    public string Reason {get;set;}=null!;
    public string Decision {get;set;}=null!;
}
public class OrderLink:CapitalRow
{
    public string OrderId {get;set;}=null!;
    public string AssignmentId {get;set;}=null!;
}
public class OrderMilestone:CapitalRow
{
    public string OrderId {get;set;}=null!;
    public string MilestoneId {get;set;}=null!;
    public string ApprovalId {get;set;}=null!;
}
public class OrderReply:CapitalRow
{
    public string OrderId {get;set;}=null!;
    public string ActorId {get;set;}=null!;
    public string GrantId {get;set;}=null!;
    public int GrantVersion {get;set;}
    [MaxLength(32)] public string Decision {get;set;}=null!;
    public string Reason {get;set;}=null!;
    public int Edition {get;set;}
}
public class SpecialistGrant:CapitalRow
{
    public string OrderId {get;set;}=null!;
    public string ParentId {get;set;}=null!;
    public string ChildId {get;set;}=null!;
    public string QualificationId {get;set;}=null!;
    public string ActorId {get;set;}=null!;
    public DateTimeOffset Start {get;set;}
    public DateTimeOffset End {get;set;}
    public string Work {get;set;}=null!;
    public string SegmentId {get;set;}=null!;
    [Precision(19,4)] public decimal Amount {get;set;}
}
public sealed partial class InfraDb
{
    public DbSet<TermSource> Terms=>Set<TermSource>();
    public DbSet<TermClause> Clauses=>Set<TermClause>();
    public DbSet<ClauseReview> ClauseReviews=>Set<ClauseReview>();
    public DbSet<ImpactHold> TermHolds=>Set<ImpactHold>();
    public DbSet<WorkOrder> Orders=>Set<WorkOrder>();
    public DbSet<BoqLine> Boq=>Set<BoqLine>();
    public DbSet<StagePlan> Plans=>Set<StagePlan>();
    public DbSet<PlanApproval> PlanApprovals=>Set<PlanApproval>();
    public DbSet<OrderLink> OrderLinks=>Set<OrderLink>();
    public DbSet<OrderMilestone> OrderMilestones=>Set<OrderMilestone>();
    public DbSet<OrderReply> Replies=>Set<OrderReply>();
    public DbSet<SpecialistGrant> Specialists=>Set<SpecialistGrant>();
    void OrderModel(ModelBuilder b){
        b.Entity<TermSource>().ToTable("term_sources",t=>t.HasCheckConstraint("CK_term_sources","[Start]<=[End] AND Edition>=1")).HasIndex(x=>new{x.AwardId,x.Edition}).IsUnique();
        Link<TermSource,ProjectsRow>(b,"ProjectId");
        Link<TermSource,AwardRecord>(b,"AwardId");
        Link<TermSource,Party>(b,"IssuerId");
        Link<TermSource,VendorsRow>(b,"VendorId");
        Link<TermSource,ContractDocumentsRow>(b,"DocumentId");
        Link<TermSource,ContractDocumentsRow>(b,"DrawingId");
        Link<TermSource,VendorAgreementVersionsRow>(b,"AgreementVersionId");
        Link<TermSource,VendorAgreementsRow>(b,"AgreementId");
        Link<TermSource,UsersRow>(b,"AuthorId");
        Link<TermSource,TermSource>(b,"PreviousId");
        Link<TermSource,UsersRow>(b,"ReviewerId");
        Link<TermSource,AccessGrant>(b,"ApprovalGrant");
        b.Entity<TermClause>().ToTable("term_clauses",t=>t.HasCheckConstraint("CK_term_clauses","[Start]>=0 AND [End]>[Start]")).HasIndex(x=>new{x.SourceId,x.Start,x.End}).IsUnique();
        Link<TermClause,TermSource>(b,"SourceId");
        b.Entity<ClauseReview>().ToTable("clause_reviews").HasIndex(x=>new{x.SourceId,x.Edition}).IsUnique();
        Link<ClauseReview,TermSource>(b,"SourceId");
        Link<ClauseReview,TermClause>(b,"ClauseId");
        Link<ClauseReview,UsersRow>(b,"ReviewerId");
        Link<ClauseReview,AccessGrant>(b,"GrantId");
        b.Entity<ImpactHold>().ToTable("impact_holds").HasIndex(x=>new{x.ReviewId,x.OrderId,x.Kind,x.Target}).IsUnique();
        Link<ImpactHold,ClauseReview>(b,"ReviewId");
        Link<ImpactHold,WorkOrder>(b,"OrderId");
        Link<ImpactHold,UsersRow>(b,"ConfirmedBy");
        b.Entity<WorkOrder>().ToTable("work_orders",t=>t.HasCheckConstraint("CK_work_orders","[Start]<=[End] AND Edition>=1 AND Total>=0")).HasIndex(x=>new{x.ProjectId,x.Code,x.Edition}).IsUnique();
        Link<WorkOrder,ProjectsRow>(b,"ProjectId");
        Link<WorkOrder,ProjectPackage>(b,"PackageId");
        Link<WorkOrder,AwardRecord>(b,"AwardId");
        Link<WorkOrder,Party>(b,"BuyerId");
        Link<WorkOrder,VendorsRow>(b,"VendorId");
        Link<WorkOrder,TermSource>(b,"SourceId");
        Link<WorkOrder,ExtentSegment>(b,"SegmentId");
        Link<WorkOrder,ExtentRevision>(b,"ExtentId");
        Link<WorkOrder,UsersRow>(b,"AuthorId");
        Link<WorkOrder,UsersRow>(b,"IssuerId");
        Link<WorkOrder,AccessGrant>(b,"GrantId");
        Link<WorkOrder,WorkOrder>(b,"PreviousId");
        Link<WorkOrder,BudgetEntry>(b,"CommitmentId");
        b.Entity<BoqLine>().ToTable("boq_lines",t=>t.HasCheckConstraint("CK_boq_lines","Quantity>0 AND Rate>=0 AND Tolerance>=0")).HasIndex(x=>new{x.OrderId,x.Ref}).IsUnique();
        Link<BoqLine,WorkOrder>(b,"OrderId");
        Link<BoqLine,TermClause>(b,"ClauseId");
        Link<BoqLine,MeasuredStage>(b,"MilestoneId");
        b.Entity<StagePlan>().ToTable("stage_plans",t=>t.HasCheckConstraint("CK_stage_plans","Sequence>0")).HasIndex(x=>new{x.OrderId,x.Sequence}).IsUnique();
        Link<StagePlan,WorkOrder>(b,"OrderId");
        Link<StagePlan,UsersRow>(b,"EngineerId");
        Link<StagePlan,MeasuredStage>(b,"MilestoneId");
        b.Entity<PlanApproval>().ToTable("plan_approvals").HasIndex(x=>new{x.OrderId}).IsUnique();
        Link<PlanApproval,WorkOrder>(b,"OrderId");
        Link<PlanApproval,UsersRow>(b,"EngineerId");
        Link<PlanApproval,AccessGrant>(b,"GrantId");
        b.Entity<OrderLink>().ToTable("order_links").HasIndex(x=>new{x.OrderId,x.AssignmentId}).IsUnique();
        Link<OrderLink,WorkOrder>(b,"OrderId");
        Link<OrderLink,WorkAssignmentsRow>(b,"AssignmentId");
        b.Entity<OrderMilestone>().ToTable("order_milestones").HasIndex(x=>new{x.OrderId,x.MilestoneId}).IsUnique();
        Link<OrderMilestone,WorkOrder>(b,"OrderId");
        Link<OrderMilestone,MeasuredStage>(b,"MilestoneId");
        Link<OrderMilestone,PlanApproval>(b,"ApprovalId");
        b.Entity<OrderReply>().ToTable("order_replies").HasIndex(x=>new{x.OrderId,x.Edition}).IsUnique();
        Link<OrderReply,WorkOrder>(b,"OrderId");
        Link<OrderReply,UsersRow>(b,"ActorId");
        Link<OrderReply,AccessGrant>(b,"GrantId");
        b.Entity<SpecialistGrant>().ToTable("specialist_scopes",t=>t.HasCheckConstraint("CK_specialist_scopes","Amount>0 AND [Start]<[End]")).HasIndex(x=>new{x.OrderId,x.ChildId,x.SegmentId}).IsUnique();
        Link<SpecialistGrant,WorkOrder>(b,"OrderId");
        Link<SpecialistGrant,Party>(b,"ParentId");
        Link<SpecialistGrant,Party>(b,"ChildId");
        Link<SpecialistGrant,Qualification>(b,"QualificationId");
        Link<SpecialistGrant,UsersRow>(b,"ActorId");
        Link<SpecialistGrant,ExtentSegment>(b,"SegmentId");
        b.Entity<TermSource>().HasIndex(x=>x.DocumentId).IsUnique();
        b.Entity<TermSource>().HasIndex(x=>x.AgreementVersionId).IsUnique();
        b.Entity<TermSource>().HasIndex(x=>new{x.ProjectId,x.VendorId});
        b.Entity<WorkOrder>().HasIndex(x=>new{x.ProjectId,x.VendorId});
        b.Entity<WorkOrder>().HasIndex(x=>x.PreviousId).IsUnique().HasFilter("[PreviousId] IS NOT NULL");
        b.Entity<TermSource>().HasQueryFilter(x=>!Scoped||ProjectKeys.Contains(x.ProjectId)&&(VendorKey==null?x.IssuerId==PartyKey:x.VendorId==VendorKey));
        b.Entity<WorkOrder>().HasQueryFilter(x=>!Scoped||ProjectKeys.Contains(x.ProjectId)&&(VendorKey==null?x.BuyerId==PartyKey:x.VendorId==VendorKey));
    }
}
