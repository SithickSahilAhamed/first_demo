using System.ComponentModel.DataAnnotations;
using Microsoft.EntityFrameworkCore;

public partial class Party
{
    [MaxLength(36)] public string Id {get;set;} = null!;
    [MaxLength(120)] public string Name {get;set;} = null!;
    public string? VendorId {get;set;}
    public bool Active {get;set;} = true;
}
public class AccessGrant
{
    [MaxLength(36)] public string Id {get;set;} = Guid.NewGuid().ToString();
    [MaxLength(20)] public string? Duty {get;set;}
    public bool AuditOnly {get;set;}
    public string UserId {get;set;} = null!;
    public string PartyId {get;set;} = null!;
    public string? ProjectId {get;set;}
    [MaxLength(16)] public string Scope {get;set;}="PROJECT";
    [MaxLength(32)] public string Role {get;set;} = null!;
    [MaxLength(20)] public string Action {get;set;} = null!;
    public DateTimeOffset ValidFrom {get;set;}
    public DateTimeOffset ValidTo {get;set;}
    public string? AlternateId {get;set;}
    public string IssuerId {get;set;} = null!;
    [MaxLength(128)] public string ApprovalRef {get;set;} = null!;
    [ConcurrencyCheck] public int Revision {get;set;}=1;
    [MaxLength(16)] public string Status {get;set;}="ACTIVE";
    public DateTimeOffset? RevokedAt {get;set;}
    public string? RevokerId {get;set;}
    [MaxLength(400)] public string? Reason {get;set;}
}
public class GrantEvent
{
    public long Id {get;set;}
    public string GrantId {get;set;}=null!;
    public string ActorId {get;set;}=null!;
    [MaxLength(96)] public string OperationId {get;set;}=null!;
    [MaxLength(64)] public string Digest {get;set;}=null!;
    public int Revision {get;set;}
    public string Kind {get;set;}=null!;
    public string Reason {get;set;}=null!;
    public string Reference {get;set;}=null!;
    public DateTimeOffset At {get;set;}=DateTimeOffset.UtcNow;
}
public class DecisionTask
{
    [MaxLength(36)] public string Id {get;set;}=Guid.NewGuid().ToString();
    public string EvidenceId {get;set;}=null!;
    public string GrantId {get;set;}=null!;
    public int GrantRevision {get;set;}
    public string? SignedBy {get;set;}
    public DateTimeOffset? SignedAt {get;set;}
    public string Status {get;set;}="PENDING";
    [ConcurrencyCheck] public int Revision {get;set;}=1;
}
public class DecisionProof
{
    [MaxLength(64)] public string Id {get;set;}=null!;
    public string SessionId {get;set;}=null!;
    public string GrantId {get;set;}=null!;
    public string Binding {get;set;}=null!;
    public DateTimeOffset ExpiresAt {get;set;}
    [ConcurrencyCheck] public bool Used {get;set;}
}
public sealed partial class InfraDb
{
    public DbSet<Party> Parties => Set<Party>();
    public DbSet<AccessGrant> Grants => Set<AccessGrant>();
    public DbSet<GrantEvent> GrantEvents => Set<GrantEvent>();
    public DbSet<DecisionTask> Tasks => Set<DecisionTask>();
    public DbSet<DecisionProof> Proofs => Set<DecisionProof>();

    void AccessModel(ModelBuilder b)
    {
        PartyModel(b);
        AssuranceModel(b);
        CapitalModel(b);
        DispatchModel(b);
        var p=b.Entity<Party>().ToTable("access_parties");
        p.HasOne<VendorsRow>().WithMany().HasForeignKey(x=>x.VendorId);
        p.HasIndex(x=>x.VendorId).IsUnique();
        var g=b.Entity<AccessGrant>().ToTable("access_grants",t=>{
            t.HasCheckConstraint("CK_grant_interval","[ValidFrom]<[ValidTo]");
            t.HasCheckConstraint("CK_grant_scope","([Scope]='PLATFORM' AND [ProjectId] IS NULL AND [Action]='ADMIN') OR ([Scope]='PROJECT' AND [ProjectId] IS NOT NULL AND [Action] IN ('MANAGE','REVIEW','SUBMIT','FINANCE'))");
        });
        g.HasOne<Party>().WithMany().HasForeignKey(x=>x.PartyId).OnDelete(DeleteBehavior.Restrict);
        g.HasOne<ProjectsRow>().WithMany().HasForeignKey(x=>x.ProjectId);
        g.HasOne<UsersRow>().WithMany().HasForeignKey(x=>x.UserId).OnDelete(DeleteBehavior.Restrict);
        g.HasOne<UsersRow>().WithMany().HasForeignKey(x=>x.IssuerId).OnDelete(DeleteBehavior.Restrict);
        g.HasOne<UsersRow>().WithMany().HasForeignKey(x=>x.AlternateId);
        g.HasOne<UsersRow>().WithMany().HasForeignKey(x=>x.RevokerId);
        g.HasIndex(x=>new{x.UserId,x.PartyId,x.ProjectId,x.Action,x.ValidFrom}).IsUnique().HasFilter("[Status]='ACTIVE'");
        g.HasIndex(x=>new{x.Status,x.ValidTo});
        var e=b.Entity<GrantEvent>().ToTable("grant_events",t=>t.UseSqlOutputClause(false));
        e.HasOne<AccessGrant>().WithMany().HasForeignKey(x=>x.GrantId).OnDelete(DeleteBehavior.Restrict);
        e.HasOne<UsersRow>().WithMany().HasForeignKey(x=>x.ActorId).OnDelete(DeleteBehavior.Restrict);
        e.HasIndex(x=>new{x.ActorId,x.OperationId}).IsUnique();
        var d=b.Entity<DecisionTask>().ToTable("delegated_tasks",t=>t.UseSqlOutputClause(false));
        d.HasOne<AccessGrant>().WithMany().HasForeignKey(x=>x.GrantId).OnDelete(DeleteBehavior.Restrict);
        d.HasOne<WorkEvidenceRow>().WithMany().HasForeignKey(x=>x.EvidenceId).OnDelete(DeleteBehavior.Restrict);
        d.HasOne<UsersRow>().WithMany().HasForeignKey(x=>x.SignedBy);
        d.HasIndex(x=>x.EvidenceId).IsUnique();
        var proof=b.Entity<DecisionProof>().ToTable("decision_proofs");
        proof.HasOne<AccessGrant>().WithMany().HasForeignKey(x=>x.GrantId).OnDelete(DeleteBehavior.Restrict);
        proof.HasOne<RefreshTokensRow>().WithMany().HasForeignKey(x=>x.SessionId).OnDelete(DeleteBehavior.Restrict);
        b.Entity<AnalyticsReportJobsRow>().Property(x=>x.ScopeDigest).HasMaxLength(64);
    }
}
