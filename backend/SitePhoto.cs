using Microsoft.EntityFrameworkCore;
using System.ComponentModel.DataAnnotations;

public sealed class SitePhoto {
    public Guid Id { get; set; } = Guid.NewGuid();
    public required string ItemId { get; set; }
    public required string AuthorId { get; set; }
    public required string AssignmentId { get; set; }
    public required string MapDigest { get; set; }
    public int ItemVersion { get; set; }
    [MaxLength(8)] public required string Stage { get; set; }
    public int Revision { get; set; }
    public DateTimeOffset Submitted { get; set; }
    [MaxLength(64)] public required string Sha256 { get; set; }
    [MaxLength(16)] public required string PerceptualHash { get; set; }
    public required byte[] Original { get; set; }
    public required string MediaType { get; set; }
    public required string Analysis { get; set; }
    public bool NeedsRetake { get; set; }
    public PhotoReview? Review { get; set; }
}

public sealed class PhotoReview {
    [Key] public Guid PhotoId { get; set; }
    public required string InspectorId { get; set; }
    public DateTimeOffset Reviewed { get; set; }
    [MaxLength(12)] public required string Decision { get; set; }
    [MaxLength(500)] public required string Comment { get; set; }
}

public sealed partial class InfraDb {
    static void PhotoModel(ModelBuilder builder) {
        var p=builder.Entity<SitePhoto>().ToTable("site_photos",t=>t.UseSqlOutputClause(false));
        p.HasIndex(x=>new{x.ItemId,x.Stage,x.Revision}).IsUnique();
        p.HasIndex(x=>x.Sha256).IsUnique();
        p.HasOne<DispatchItem>().WithMany().HasForeignKey(x=>x.ItemId).OnDelete(DeleteBehavior.Restrict);
        p.HasOne<WorkAssignmentsRow>().WithMany().HasForeignKey(x=>x.AssignmentId).OnDelete(DeleteBehavior.Restrict);
        p.HasOne<UsersRow>().WithMany().HasForeignKey(x=>x.AuthorId).OnDelete(DeleteBehavior.Restrict);
        var r=builder.Entity<PhotoReview>().ToTable("site_photo_reviews",t=>t.UseSqlOutputClause(false));
        r.HasOne<SitePhoto>().WithOne(x=>x.Review).HasForeignKey<PhotoReview>(x=>x.PhotoId).OnDelete(DeleteBehavior.Restrict);
        r.HasOne<UsersRow>().WithMany().HasForeignKey(x=>x.InspectorId).OnDelete(DeleteBehavior.Restrict);
    }
}
