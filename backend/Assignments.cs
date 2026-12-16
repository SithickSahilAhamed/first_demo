using Microsoft.EntityFrameworkCore;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using System.ComponentModel.DataAnnotations;

public record ReleaseRequest([Required(ErrorMessage = "Release decision is mandatory (RELEASED or REJECTED)")] string Decision, [Required(ErrorMessage = "Review note / justification is mandatory")] string Notes);
[Route("api/v1/work-assignments")]
public class WorkAssignmentController(InfraDb context, AuditService logger, SchedulingService schedule) : Operations(context, logger)
{
    async Task RequireOrder(string? assignment=null,string? project=null,string? zone=null,string? vendor=null,string? activity=null){
        // A date-only legacy request never identifies a signed line, exact booking or grant revision.
        var binding=assignment==null?null:await (from i in db.Set<DispatchItem>() join r in db.Executions on i.Id equals r.Id
            join b in db.Bookings on r.BookingId equals b.Id where i.AssignmentId==assignment select new{r.Id,b.Status}).SingleOrDefaultAsync();
        if(binding!=null)throw new ApiFailure("Open Dispatch and daily progress. Check current permits, holds and releases with the site lead.",422,
            new{executionId=binding.Id,booking=binding.Status,next="/operations/execution",owner="Site lead"});
        var candidate=project!=null&&await db.Bookings.AnyAsync(b=>b.ProjectId==project&&b.ZoneId==zone&&b.VendorId==vendor&&b.Activity==activity&&
            b.Status=="RESERVED"&&db.Orders.Any(w=>w.Id==b.OrderId&&w.Status=="ACCEPTED"&&w.Revision==b.OrderRevision));
        throw new ApiFailure(candidate?"Select the signed BOQ line and reservation in Dispatch.":SpatialDecision.Legacy,422,
            new{order="BR-06 order required",next=candidate?"/operations/execution":"/operations/orders"});
    }
    static readonly Dictionary<string, string[]> Transitions = new()
    {
        ["DRAFT"] = ["ASSIGNED", "CANCELLED"],
        ["ASSIGNED"] = ["ACCEPTED", "REJECTED", "CANCELLED"],
        ["ACCEPTED"] = ["IN_PROGRESS", "CANCELLED"],
        ["IN_PROGRESS"] = ["SUBMITTED_FOR_REVIEW", "CANCELLED"],
        ["SUBMITTED_FOR_REVIEW"] = ["COMPLETED", "REJECTED", "CANCELLED"],
        ["REJECTED"] = ["ASSIGNED", "CANCELLED"],
        ["COMPLETED"] = [],
        ["CANCELLED"] = []
    };
    IQueryable<WorkAssignmentsRow> Accessible()
    {
        var q = db.WorkAssignments.AsQueryable();
        if (Role == "VENDOR")
            return q.Where(a => db.Vendors.Any(v => v.Id == a.VendorId && v.UserId == Actor));
        if (Role == "PROJECT_MANAGER")
            return q.Where(a => db.Projects.Any(p => p.Id == a.ProjectId && p.ProjectManagerId == Actor));
        return q;
    }
    IQueryable<object> View(IQueryable<WorkAssignmentsRow> items) => items.Select(a => new
    {
        a.Id,
        a.AssignmentCode,
        executionId=db.Set<DispatchItem>().Where(i=>i.AssignmentId==a.Id&&db.Executions.Any(e=>e.Id==i.Id)).Select(i=>i.Id).FirstOrDefault(),
        a.ProjectId,
        projectCode = db.Projects.Where(p => p.Id == a.ProjectId).Select(p => p.ProjectCode).FirstOrDefault(),
        projectName = db.Projects.Where(p => p.Id == a.ProjectId).Select(p => p.ProjectName).FirstOrDefault(),
        a.WorkZoneId,
        zoneCode = db.WorkZones.Where(z => z.Id == a.WorkZoneId).Select(z => z.ZoneCode).FirstOrDefault(),
        zoneName = db.WorkZones.Where(z => z.Id == a.WorkZoneId).Select(z => z.ZoneName).FirstOrDefault(),
        pincode = db.WorkZones.Where(z => z.Id == a.WorkZoneId).Select(z => z.Pincode).FirstOrDefault(),
        locality = db.WorkZones.Where(z => z.Id == a.WorkZoneId).Select(z => z.Locality).FirstOrDefault(),
        a.VendorId,
        vendorCode = db.Vendors.Where(v => v.Id == a.VendorId).Select(v => v.VendorCode).FirstOrDefault(),
        vendorCompanyName = db.Vendors.Where(v => v.Id == a.VendorId).Select(v => v.CompanyName).FirstOrDefault(),
        a.WorkType,
        workTypeDisplayName = SchedulingService.Name(a.WorkType),
        a.Title,
        a.Description,
        a.PlannedStartDate,
        a.TargetEndDate,
        a.ActualStartDate,
        a.ActualEndDate,
        a.Priority,
        a.Status,
        a.Instructions,
        a.CancellationReason,
        a.RejectionReason,
        a.ReleaseStatus,
        releasedBy = db.Users.Where(u => u.Id == a.ReleasedBy).Select(u => new { u.Id, u.FullName, u.Email, u.Role }).FirstOrDefault(),
        a.ReleasedAt,
        a.ReleaseNotes,
        createdBy = db.Users.Where(u => u.Id == a.CreatedBy).Select(u => new { u.Id, u.FullName, u.Email, u.Role }).FirstOrDefault(),
        a.CreatedAt,
        a.UpdatedAt
    });
    Task<object> Dto(string id) => View(db.WorkAssignments.Where(a => a.Id == id)).SingleAsync();
    async Task<WorkAssignmentsRow> Find(string id) => await db.WorkAssignments.FindAsync(id) ?? throw new ApiFailure("Work assignment not found with ID: " + id, 404, new { id = "Assignment does not exist" });
    async Task Manage(string id)
    {
        var p = await db.Projects.FindAsync(id) ?? throw new ApiFailure("Project not found with ID: " + id, 404, new
        {
            projectId = "Project does not exist"
        });
        if (Manages(p))
            return;
        if (Role == "PROJECT_MANAGER")
            throw new ApiFailure("Access denied: You are not the assigned Project Manager for project: " + p.ProjectName, 403, new
            {
                projectId = "User is not assigned to this project"
            });
        throw new ApiFailure("Access denied: Insufficient permissions to manage work assignments for this project.", 403, new
        {
            role = "User role " + Role + " cannot allocate work"
        });
    }
    static void Dates(DateOnly? start, DateOnly? end)
    {
        if (end < start)
            throw new ApiFailure("Target completion date must not be before the planned start date.", 400, new
            {
                targetEndDate = "Target completion date must not be before planned start date"
            });
    }
    [HttpGet, Authorize(Policy = "AssignmentRead")]
    public Task<Envelope> List(string? projectId, string? workZoneId, string? pincode, string? vendorId, string? workType, string? status, string? priority, DateOnly? startDateFrom, DateOnly? startDateTo, string? search, int page = 0, int size = 10, string sort = "createdAt,desc")
    {
        var q = Accessible();
        if (!string.IsNullOrWhiteSpace(projectId) && !projectId.Equals("ALL", StringComparison.OrdinalIgnoreCase))
            q = q.Where(a => a.ProjectId == projectId);
        if (!string.IsNullOrWhiteSpace(workZoneId))
            q = q.Where(a => a.WorkZoneId == workZoneId);
        if (!string.IsNullOrWhiteSpace(pincode))
            q = q.Where(a => db.WorkZones.Any(z => z.Id == a.WorkZoneId && z.Pincode == pincode.Trim()));
        if (!string.IsNullOrWhiteSpace(vendorId))
            q = q.Where(a => a.VendorId == vendorId);
        if (workType != null)
            q = q.Where(a => a.WorkType == workType);
        if (status != null)
            q = q.Where(a => a.Status == status);
        if (priority != null)
            q = q.Where(a => a.Priority == priority);
        if (startDateFrom != null)
            q = q.Where(a => a.PlannedStartDate >= startDateFrom);
        if (startDateTo != null)
            q = q.Where(a => a.PlannedStartDate <= startDateTo);
        if (!string.IsNullOrWhiteSpace(search))
        {
            var term = "%" + search.Trim() + "%";
            q = q.Where(a => EF.Functions.Like(a.AssignmentCode, term) || EF.Functions.Like(a.Title, term) || db.WorkZones.Any(z => z.Id == a.WorkZoneId && (EF.Functions.Like(z.ZoneName, term) || EF.Functions.Like(z.Pincode, term))) || db.Vendors.Any(v => v.Id == a.VendorId && EF.Functions.Like(v.CompanyName, term)));
        }
        return Pages.Of(View(q.Sort(sort)), page, size);
    }
    [HttpGet("/api/v1/vendors/me/work-assignments"), Authorize(Roles = "VENDOR")]
    public async Task<Envelope> Mine(int page = 0, int size = 10, string sort = "createdAt,desc")
    {
        if (!await db.Vendors.AnyAsync(v => v.UserId == Actor))
            throw new ApiFailure("No registered vendor profile is associated with your user account. Please contact an administrator.", 403, new
            {
                user = "User is not mapped to a vendor record"
            });
        return await Pages.Of(View(Accessible().Sort(sort)), page, size);
    }
    [HttpGet("{id}"), Authorize(Policy = "AssignmentRead")]
    public async Task<Envelope> Detail(string id)
    {
        await Find(id);
        if (!await Accessible().AnyAsync(a => a.Id == id))
            throw new ApiFailure("Access denied: You do not have permission to view this work assignment.", 403, new
            {
                assignmentId = "Access restricted"
            });
        return Envelope.Ok(await Dto(id));
    }
    [HttpPost, Authorize(Policy = "AssignmentCreate")]
    public async Task<IActionResult> Create(CreateWorkAssignmentRequest r)
    {
        await using var tx = db.Database.CurrentTransaction == null ? await db.Database.BeginTransactionAsync() : null;
        await Reconciliation.Lock(db);
        await Manage(r.ProjectId);
        var z = await db.WorkZones.FromSqlInterpolated($"SELECT * FROM work_zones WITH (UPDLOCK,HOLDLOCK) WHERE id={r.WorkZoneId}").SingleOrDefaultAsync() ?? throw new ApiFailure("Work zone not found with ID: " + r.WorkZoneId, 404, new
        {
            workZoneId = "Work zone does not exist"
        });
        if (z.ProjectId != r.ProjectId)
            throw new ApiFailure("Work zone does not belong to the selected project.", 400, new
            {
                workZoneId = "Work zone " + z.ZoneCode + " belongs to a different project"
            });
        if (z.Status == "INACTIVE")
            throw new ApiFailure("Work zone is currently inactive and cannot receive new work assignments.", 400, new
            {
                workZoneId = "Work zone status is INACTIVE"
            });
        var v = await db.Vendors.FindAsync(r.VendorId) ?? throw new ApiFailure("Vendor not found with ID: " + r.VendorId, 404, new
        {
            vendorId = "Vendor does not exist"
        });
        if (v.Status != "ACTIVE")
            throw new ApiFailure($"Selected vendor is not active (Status: {v.Status}). Only active verified vendors can receive work allocations.", 400, new
            {
                vendorId = "Vendor is not ACTIVE"
            });
        if (!await db.ProjectVendors.AnyAsync(a => a.ProjectId == r.ProjectId && a.VendorId == v.Id && a.AssociationStatus == "ACTIVE"))
            throw new ApiFailure("The selected vendor is not associated with this project. Please associate the vendor first in Project Management.", 400, new
            {
                vendorId = "The selected vendor is not associated with this project."
            });
        await PartyEligibility.Allocation(db,r.ProjectId,v.Id,z.Pincode!,r.WorkType);
        await RequireOrder(null,r.ProjectId,z.Id,v.Id,r.WorkType);
        var name = SchedulingService.Name(r.WorkType);
        if (!await db.VendorServiceCategories.AnyAsync(c => c.VendorId == v.Id && c.ServiceCategory == r.WorkType))
            throw new ApiFailure($"Vendor '{v.CompanyName}' is not qualified for work category: {name}", 400, new
            {
                workType = "Vendor lacks service qualification: " + r.WorkType
            });
        Dates(r.PlannedStartDate, r.TargetEndDate);
        var (blocked, conflicts) = await schedule.Evaluate(z, r.WorkType, r.PlannedStartDate, r.TargetEndDate);
        var actor = await Current();
        if (blocked.Count != 0 || conflicts.Count != 0)
        {
            bool b = blocked.Count != 0;
            await audit.Record(actor, new()
            {
                EventCategory = b ? "WORK_ALLOCATION" : "SYSTEM",
                EventType = b ? "ASSIGNMENT_VALIDATION_BLOCKED" : "SCHEDULING_CONFLICT_DETECTED",
                EntityType = "WORK_ZONE",
                EntityId = z.Id,
                Summary = (b ? "Validation blocked" : "Conflict detected") + $" for {name} in zone {z.ZoneCode}",
                Reason = b ? "Prerequisites not completed/released" : conflicts[0].Reason
            });
            return BadRequest(new
            {
                success = false,
                code = b ? "DEPENDENCY_NOT_SATISFIED" : "SCHEDULING_CONFLICT",
                message = b ? name + " cannot be assigned because prerequisite work has not been released." : "Assignment cannot be created due to scheduling or activity conflicts in work zone: " + z.ZoneName,
                blockedDependencies = blocked,
                schedulingConflicts = b ? new List<Conflict>() : conflicts,
                timestamp = DateTime.UtcNow
            });
        }
        var n = (await db.Database.SqlQueryRaw<long>("SELECT NEXT VALUE FOR work_assignment_seq AS [Value]").ToListAsync()).Single();
        string assignmentCode = $"INF-WA-{DateTime.Now.Year}-{n:D6}";
        for (int i = 0; i < 10 && await db.WorkAssignments.AnyAsync(x => x.AssignmentCode == assignmentCode); i++)
            assignmentCode = $"INF-WA-{DateTime.Now.Year}-{Random.Shared.Next(100000, 1000000)}";
        var a = new WorkAssignmentsRow { Id = NewId(), ProjectId = r.ProjectId, WorkZoneId = z.Id, VendorId = v.Id, AssignmentCode = assignmentCode, WorkType = r.WorkType, Title = r.Title.Trim(), Description = r.Description, PlannedStartDate = r.PlannedStartDate!.Value, TargetEndDate = r.TargetEndDate!.Value, Priority = r.Priority ?? "MEDIUM", Status = "ASSIGNED", Instructions = r.Instructions, ReleaseStatus = "PENDING_RELEASE", CreatedBy = Actor, CreatedAt = DateTimeOffset.UtcNow, UpdatedAt = DateTimeOffset.UtcNow };
        db.WorkAssignments.Add(a);
        if (z.Status == "AVAILABLE")
        {
            z.Status = "ACTIVE";
            z.UpdatedAt = DateTimeOffset.UtcNow;
        }
        await db.SaveChangesAsync();
        await audit.Record(actor, new()
        {
            EventCategory = "WORK_ALLOCATION",
            EventType = "WORK_ASSIGNMENT_CREATED",
            EntityType = "WORK_ASSIGNMENT",
            EntityId = a.Id,
            Summary = $"Allocated {name} ({assignmentCode}) to {v.CompanyName} in zone {z.ZoneCode}",
            Reason = "Passed all dependency and conflict validations"
        });
        if(tx!=null) await tx.CommitAsync();
        return StatusCode(201, Envelope.Ok(await Dto(a.Id), "Work assignment created successfully"));
    }
    [HttpPut("{id}"), Authorize(Policy = "WORK_ASSIGNMENT_UPDATE")]
    public async Task<Envelope> Update(string id, UpdateWorkAssignmentRequest r)
    {
        var a = await Find(id);
        await Manage(a.ProjectId);
        if(await db.OrderLinks.AnyAsync(l=>l.AssignmentId==id)||await db.Set<DispatchItem>().AnyAsync(i=>i.AssignmentId==id)) await RequireOrder(id);
        if (a.Status is "COMPLETED" or "CANCELLED")
            throw new ApiFailure("Cannot modify an assignment that is in terminal status: " + a.Status, 400, new
            {
                status = "Assignment is " + a.Status
            });
        Dates(r.PlannedStartDate, r.TargetEndDate);
        a.Title = r.Title.Trim();
        a.Description = r.Description;
        a.PlannedStartDate = r.PlannedStartDate!.Value;
        a.TargetEndDate = r.TargetEndDate!.Value;
        a.Priority = r.Priority;
        a.Instructions = r.Instructions;
        a.UpdatedAt = DateTimeOffset.UtcNow;
        await Save("WORK_ASSIGNMENT_UPDATED", "WORK_ASSIGNMENT", id, "Updated work assignment details for " + a.AssignmentCode);
        return Envelope.Ok(await Dto(id), "Work assignment updated successfully");
    }
    [HttpPatch("{id}/status"), Authorize(Policy = "AssignmentStatus")]
    public async Task<Envelope> Status(string id, UpdateAssignmentStatusRequest r)
    {
        var a = await Find(id);
        var old = a.Status;
        var next = r.Status;
        if(old!=next && (await db.OrderLinks.AnyAsync(l=>l.AssignmentId==id)||await db.Set<DispatchItem>().AnyAsync(i=>i.AssignmentId==id))) await RequireOrder(id);
        if(old!=next && next is "ASSIGNED" or "ACCEPTED" or "IN_PROGRESS" or "COMPLETED"){
            if(await db.Impacts.AnyAsync(i=>i.AssignmentId==id && i.Action=="HOLD"))
                throw new ApiFailure("Revised boundary. Revalidate the planned work before starting.",422,new{map="On hold"});
            await RequireOrder(id);
        }
        var today = DateOnly.FromDateTime(DateTime.Now);
        if (old != next && !Transitions[old].Contains(next))
            throw new ApiFailure($"Invalid status transition from {old} to {next}. Allowed transitions: [{string.Join(", ", Transitions[old])}]", 400, new
            {
                status = $"Cannot transition from {old} to {next}"
            });
        if (Role == "VENDOR")
        {
            if (!await db.Vendors.AnyAsync(v => v.Id == a.VendorId && v.UserId == Actor))
                throw new ApiFailure("Access denied: Vendors can only update the status of their own work assignments.", 403, new
                {
                    vendorId = "Vendor does not own this assignment"
                });
            var error = new
            {
                status = "Current status is " + old
            };
            switch (next)
            {
                case "ACCEPTED":
                    if (old != "ASSIGNED")
                        throw new ApiFailure("Only newly assigned work packages can be accepted.", 400, error);
                    break;
                case "REJECTED":
                    if (old != "ASSIGNED")
                        throw new ApiFailure("Only assigned packages can be rejected.", 400, error);
                    if (string.IsNullOrWhiteSpace(r.Reason))
                        throw new ApiFailure("A reason must be provided when rejecting an assignment.", 400, new
                        {
                            reason = "Rejection reason is required"
                        });
                    a.RejectionReason = r.Reason.Trim();
                    break;
                case "IN_PROGRESS":
                    if (old != "ACCEPTED")
                        throw new ApiFailure("Work can only be started on an accepted assignment.", 400, new
                        {
                            status = "Assignment is not in ACCEPTED status"
                        });
                    a.ActualStartDate = today;
                    break;
                case "SUBMITTED_FOR_REVIEW":
                    if (old != "IN_PROGRESS")
                        throw new ApiFailure("Only work currently in progress can be submitted for completion review.", 400, error);
                    a.ActualEndDate = today;
                    a.ReleaseStatus = "PENDING_RELEASE";
                    break;
                default:
                    throw new ApiFailure($"Vendors cannot directly set assignment status to {next}. Please use the completion review workflow.", 403, new
                    {
                        status = "Unauthorized status change for vendor"
                    });
            }
        }
        else
        {
            await Manage(a.ProjectId);
        if(await db.OrderLinks.AnyAsync(l=>l.AssignmentId==id)||await db.Set<DispatchItem>().AnyAsync(i=>i.AssignmentId==id)) await RequireOrder(id);
            if (next == "IN_PROGRESS")
                a.ActualStartDate ??= today;
            if (next == "COMPLETED")
                a.ActualEndDate = today;
        }
        if(next=="ASSIGNED"){
            await Reconciliation.Lock(db);
            var pin=await db.WorkZones.Where(z=>z.Id==a.WorkZoneId).Select(z=>z.Pincode).SingleAsync();
            await PartyEligibility.Allocation(db,a.ProjectId!,a.VendorId!,pin!,a.WorkType);
        }
        a.Status = next;
        a.UpdatedAt = DateTimeOffset.UtcNow;
        var type = next switch
        {
            "ACCEPTED" => "VENDOR_ACCEPTED_ASSIGNMENT",
            "REJECTED" => "VENDOR_REJECTED_ASSIGNMENT",
            "IN_PROGRESS" => "WORK_STARTED",
            "SUBMITTED_FOR_REVIEW" => "PREREQUISITE_WORK_SUBMITTED_FOR_COMPLETION",
            _ => "WORK_ASSIGNMENT_STATUS_CHANGED"
        };
        await Save(type, "WORK_ASSIGNMENT", id, $"Changed assignment {a.AssignmentCode} status from {old} to {next}", r.Reason);
        return Envelope.Ok(await Dto(id), "Assignment status updated successfully");
    }
    [HttpPost("{id}/cancel"), Authorize(Policy = "WORK_ASSIGNMENT_CANCEL")]
    public async Task<Envelope> Cancel(string id, CancelAssignmentRequest r)
    {
        var a = await Find(id);
        await Manage(a.ProjectId);
        if(await db.OrderLinks.AnyAsync(l=>l.AssignmentId==id)||await db.Set<DispatchItem>().AnyAsync(i=>i.AssignmentId==id)) await RequireOrder(id);
        var old = a.Status;
        if (old == "COMPLETED")
            throw new ApiFailure("Cannot cancel an assignment that has already been completed.", 400, new
            {
                status = "Assignment is COMPLETED"
            });
        a.Status = "CANCELLED";
        a.CancellationReason = r.Reason.Trim();
        a.UpdatedAt = DateTimeOffset.UtcNow;
        await Save("WORK_ASSIGNMENT_CANCELLED", "WORK_ASSIGNMENT", id, $"Cancelled assignment {a.AssignmentCode} (Previous status: {old})", r.Reason);
        return Envelope.Ok(await Dto(id), "Work assignment cancelled successfully");
    }
    [HttpPost("{id}/release"), Authorize(Policy = "WORK_ASSIGNMENT_RELEASE")]
    public async Task<Envelope> Release(string id, ReleaseRequest r)
    {
        var a = await Find(id);
        if (Role == "VENDOR")
            throw new ApiFailure("Access denied: Vendors are strictly forbidden from approving or releasing prerequisite work.", 403, new
            {
                role = "Vendors cannot release prerequisite work"
            });
        if (await db.Vendors.AnyAsync(v => v.Id == a.VendorId && v.UserId == Actor))
            throw new ApiFailure("Access denied: Operational clearance cannot be granted by the executing vendor.", 403, new
            {
                vendor = "Vendor cannot self-approve work"
            });
        if (Role == "PROJECT_MANAGER" && !await db.Projects.AnyAsync(p => p.Id == a.ProjectId && p.ProjectManagerId == Actor))
            throw new ApiFailure("Access denied: You are not the assigned Project Manager for this project.", 403, new
            {
                projectId = "Cannot release assignments in unauthorized projects"
            });
        if (r.Decision is not ("RELEASED" or "REJECTED"))
            throw new ApiFailure("Release decision must be either RELEASED or REJECTED.", 400, new
            {
                decision = "Invalid release decision"
            });
        if(r.Decision=="RELEASED"||await db.Set<DispatchItem>().AnyAsync(i=>i.AssignmentId==id)) await RequireOrder(id);
        a.ReleaseStatus = r.Decision;
        a.ReleasedBy = Actor;
        a.ReleasedAt = DateTimeOffset.UtcNow;
        a.ReleaseNotes = r.Notes.Trim();
        a.UpdatedAt = a.ReleasedAt;
        if (r.Decision == "RELEASED" && a.Status != "COMPLETED")
        {
            a.Status = "COMPLETED";
            a.ActualEndDate ??= DateOnly.FromDateTime(DateTime.Now);
        }
        await Save(r.Decision == "RELEASED" ? "PREREQUISITE_RELEASE_APPROVED" : "PREREQUISITE_RELEASE_REJECTED", "WORK_ASSIGNMENT", id, $"Prerequisite release decision: {r.Decision} for {a.AssignmentCode} ({SchedulingService.Name(a.WorkType)})", a.ReleaseNotes);
        return Envelope.Ok(await Dto(id), "Prerequisite release decision recorded successfully");
    }
}