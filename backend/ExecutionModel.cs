using Microsoft.EntityFrameworkCore;

// Only items with a binding may use a real reservation. The legacy demo has none.
public sealed class ExecutionBinding:CapitalRow {
    public string BookingId {get;set;}=null!;
    public string LineId {get;set;}=null!;
    public string ProjectId {get;set;}=null!;
    public string VendorId {get;set;}=null!;
    public string ManagerGrant {get;set;}=null!;
    public int GrantRevision {get;set;}
    public DateTimeOffset? Ended {get;set;}
    public string? LastReason {get;set;}
}
public sealed class WorkInterval:CapitalRow {
    public string ItemId {get;set;}=null!;
    public string ActorId {get;set;}=null!;
    public DateTimeOffset BeginAt {get;set;}
    public DateTimeOffset? StopAt {get;set;}
    public string StartReason {get;set;}=null!;
    public string? StopReason {get;set;}
}
public sealed partial class InfraDb {
    public DbSet<ExecutionBinding> Executions=>Set<ExecutionBinding>();
    public DbSet<WorkInterval> Intervals=>Set<WorkInterval>();
    void ExecutionModel(ModelBuilder b){
        DeliveryModel(b);
        var a=b.Entity<ExecutionBinding>().ToTable("execution_bindings");
        a.HasOne<DispatchItem>().WithOne().HasForeignKey<ExecutionBinding>(x=>x.Id).OnDelete(DeleteBehavior.Restrict);
        a.HasIndex(x=>x.BookingId).IsUnique();a.HasIndex(x=>new{x.ProjectId,x.VendorId});
        Link<ExecutionBinding,SiteBooking>(b,"BookingId");
        Link<ExecutionBinding,BoqLine>(b,"LineId");
        Link<ExecutionBinding,ProjectsRow>(b,"ProjectId");
        Link<ExecutionBinding,VendorsRow>(b,"VendorId");
        Link<ExecutionBinding,AccessGrant>(b,"ManagerGrant");
        a.HasQueryFilter(x=>!Scoped||ProjectKeys.Contains(x.ProjectId)&&(VendorKey==null||VendorKey==x.VendorId));
        var i=b.Entity<WorkInterval>().ToTable("work_intervals",t=>t.HasCheckConstraint("CK_work_interval","StopAt IS NULL OR StopAt>=BeginAt"));
        Link<WorkInterval,ExecutionBinding>(b,"ItemId");Link<WorkInterval,UsersRow>(b,"ActorId");
        i.HasIndex(x=>x.ItemId).IsUnique().HasFilter("[StopAt] IS NULL");
        i.HasIndex(x=>new{x.ItemId,x.BeginAt});
        b.Entity<CrewShift>().HasIndex(x=>new{x.ItemId,x.WorkDay,x.Edition}).IsUnique().HasFilter("[WorkDay] IS NOT NULL");
        b.Entity<CrewShift>().ToTable("crew_shifts",t=>t.HasCheckConstraint("CK_shift_report","WorkDay IS NULL OR (Edition IS NOT NULL AND Edition>0 AND Quantity>=0 AND IdleMinutes>=0 AND Opened IS NOT NULL AND Closed IS NOT NULL AND Closed>=Opened)"));
    }
}
