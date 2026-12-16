using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Infrastructure;
using Microsoft.EntityFrameworkCore.Migrations;

internal static partial class QaFixture
{
    public static async Task RehearseNew(InfraDb db)
    {
        var prior=(await db.Database.GetAppliedMigrationsAsync()).Last();
        var pending=(await db.Database.GetPendingMigrationsAsync()).Single();
        var site=db.Database.GetDbConnection().Database==Bootstrap.SiteSandbox && (prior.EndsWith("_SpatialAccess") && pending.EndsWith("_SiteVision") || prior.EndsWith("_SiteVision") && pending.EndsWith("_ExecutionLinks") || prior.EndsWith("_ExecutionLinks") && pending.EndsWith("_DeliveryJournal") || prior.EndsWith("_DeliveryJournal") && pending.EndsWith("_FieldAssurance"));
        if(!site && !(prior.EndsWith("_ScopedDelegations") && pending.EndsWith("_LegalParties") ||
            prior.EndsWith("_LegalParties") && pending.EndsWith("_TransactionalAssurance") ||
            prior.EndsWith("_TransactionalAssurance") && pending.EndsWith("_CapitalNoticeExtents") ||
            prior.EndsWith("_CapitalNoticeExtents") && pending.EndsWith("_ReviewedOrders"))) throw new InvalidOperationException();
        if(!site && !await db.SystemMetadata.AnyAsync(x=>x.Key=="S01-v1")) throw new InvalidOperationException();
        await db.Database.MigrateAsync();
        await db.GetService<IMigrator>().MigrateAsync(prior);
        if((await db.Database.GetPendingMigrationsAsync()).Single()!=pending) throw new InvalidOperationException();
        await db.Database.MigrateAsync();
        if((await db.Database.GetAppliedMigrationsAsync()).Last()!=pending) throw new InvalidOperationException();
        Console.WriteLine($"PASS guarded apply, rollback to {prior}, reapply {pending}");
    }

    public static async Task Install(InfraDb db, bool rehearse)
    {
        var current = (await db.Database.GetAppliedMigrationsAsync()).ToList();
        if (rehearse && current.Count > 0) throw new InvalidOperationException("Fresh sandbox required");
        await db.Database.MigrateAsync();
        if (rehearse)
        {
            await db.GetService<IMigrator>().MigrateAsync("20261214095840_PersistReviewChecklist");
            if ((await db.Database.GetAppliedMigrationsAsync()).Count() != 4) throw new InvalidOperationException();
            await db.Database.MigrateAsync();
            Console.WriteLine("Rollback and reapply verified.");
        }
        await using var tx = await db.Database.BeginTransactionAsync(System.Data.IsolationLevel.Serializable);
        const string stamp = "S01-v1";
        if (await db.SystemMetadata.AnyAsync(x=>x.Key==stamp))
        {
            if (await db.Users.CountAsync(x=>x.Id.StartsWith("s01-")) < 9 ||
                !await db.WorkEvidence.AnyAsync(x=>x.Id=="s01-media-A")) throw new InvalidOperationException();
            Console.WriteLine("Preserved existing fixture and history.");
            return;
        }
        var now = DateTimeOffset.UtcNow;
        var date = DateOnly.FromDateTime(now.UtcDateTime);
        const string admin = "s01-admin", officer="s01-officer";
        foreach (var (name,role) in new Dictionary<string,string>{
            ["admin"]="PLATFORM_ADMIN", ["officer"]="PROJECT_MANAGER", ["finance"]="FINANCE_OFFICER",
            ["reviewer"]="FIELD_ENGINEER", ["alternate"]="FIELD_ENGINEER", ["disabled"]="FIELD_ENGINEER",
            ["submitter"]="PROJECT_MANAGER", ["vendorA"]="VENDOR", ["vendorB"]="VENDOR" })
        {
            var pass = Environment.GetEnvironmentVariable("S01_"+name) ?? throw new InvalidOperationException();
            db.Users.Add(new(){Id="s01-"+name, FullName="QA "+name, Email=name.ToLowerInvariant()+"@example.invalid",
                Status=name=="disabled"?"INACTIVE":"ACTIVE", Role=role, CreatedAt=now, UpdatedAt=now,
                PasswordHash=BCrypt.Net.BCrypt.HashPassword(pass,12)});
        }
        foreach(var project in new[]{"shared","A","B"})
            db.Projects.Add(new(){Id="s01-"+project,ProjectCode="QA-"+project, ProjectName="QA corridor "+project,
                ProjectType="UTILITY",ClientName="QA authority",Region="QA",District="QA",State="QA",PrimaryPincode="400001",
                StartDate=date,TargetEndDate=date.AddDays(90),Budget=100,Status="ACTIVE",ProjectManagerId=officer,
                CreatedBy=admin,CreatedAt=now,UpdatedAt=now});
        foreach(var suffix in new[]{"A","B"})
        {
            var v="s01-vendor"+suffix;
            db.Vendors.Add(new(){Id=v,UserId=v,VendorCode="QA-"+suffix,CompanyName="QA contractor "+suffix,ContactPerson="QA",
                Email="party"+suffix+"@example.invalid",PhoneNumber="000000000"+(suffix=="A"?"1":"2"),
                Pincode="400001",Status="ACTIVE",CreatedBy=admin,CreatedAt=now,UpdatedAt=now});
            foreach(var project in new[]{"shared",suffix})
                db.ProjectVendors.Add(new(){Id=v+project,VendorId=v,ProjectId="s01-"+project,AssociationStatus="ACTIVE",AssociatedBy=officer,AssociatedAt=now});
            var zone="s01-zone-"+suffix;
            const string shared="s01-shared";
            db.WorkZones.Add(new(){Id=zone,ProjectId=shared,ZoneCode=zone,ZoneName=zone,Pincode="400001",Locality="QA",
                District="QA",State="QA",Status="ACTIVE",GeofenceRadiusMeters=50,CreatedBy=officer,CreatedAt=now,UpdatedAt=now});
            var work="s01-work-"+suffix;
            db.WorkAssignments.Add(new(){Id=work,AssignmentCode=work,ProjectId=shared,WorkZoneId=zone,VendorId=v,
                WorkType="TRENCHING",Title="QA work "+suffix,PlannedStartDate=date,TargetEndDate=date.AddDays(7),Priority="HIGH",
                Status="SUBMITTED_FOR_REVIEW",CreatedBy=officer,ReleaseStatus="PENDING_RELEASE",CreatedAt=now,UpdatedAt=now});
            var bytes=Convert.FromBase64String("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=");
            db.WorkEvidence.Add(new(){Id="s01-media-"+suffix,EvidenceCode="QA-E-"+suffix,ProjectId=shared,WorkZoneId=zone,
                AssignmentId=work,VendorId=v,UploadedBy=suffix=="A"?"s01-submitter":v,EvidenceCategory="WORK_IN_PROGRESS",
                OriginalFileName="sample.png",StorageKey=work,StorageProvider="SQL_SERVER",FileSize=bytes.Length,FileContent=bytes,
                ChecksumSha256=EvidenceImages.Checksum(bytes),MimeType="image/png",ProcessingStatus="READY",ReviewStatus="PENDING_REVIEW",
                GeofenceStatus="UNVERIFIED_NO_GPS",DuplicateStatus="UNIQUE",DeviceIntegrityStatus="WEB_UNATTESTED",UploadedAt=now,CreatedAt=now,UpdatedAt=now});
        }
        db.SystemMetadata.Add(new(){Key=stamp,Value="QA"});
        await db.SaveChangesAsync();
        await SeedAccess(db, now);
        await tx.CommitAsync();
    }
}
