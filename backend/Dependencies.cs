using Microsoft.AspNetCore.Mvc;
using Microsoft.AspNetCore.Authorization;
using Microsoft.EntityFrameworkCore;
using System.Security.Claims;
using System.ComponentModel.DataAnnotations;

public record RuleInput(string? ProjectId, string? PredecessorWorkType, string? SuccessorWorkType, string? RequiredPredecessorStatus, bool? RequiresReleaseApproval, bool? IsActive, int? Priority, string? Description);
public record AssignmentValidationRequest(
 [Required(ErrorMessage = "Project ID is mandatory")] string ProjectId,
 [Required(ErrorMessage = "Work Zone ID is mandatory")] string WorkZoneId,
 [Required(ErrorMessage = "Work type is mandatory")] string WorkType, string? VendorId, DateOnly? PlannedStartDate, DateOnly? TargetEndDate);
public record Blocked(string PredecessorWorkType, string PredecessorWorkTypeDisplayName, string? AssignmentCode, string? AssignmentStatus, string? ReleaseStatus, string WorkZoneId, string WorkZoneName, string? AssignedVendorName, string Reason, string RequiredAction);
public record Conflict(string ConflictType, string AssignmentCode, string WorkType, string WorkTypeDisplayName, string AssignmentStatus, string? VendorName, DateOnly PlannedStartDate, DateOnly TargetEndDate, string Reason);

public sealed class SchedulingService(InfraDb db)
{
    public static string Name(string code) => code switch
    {
        "TRENCHING" => "Trenching",
        "UNDERGROUND_CABLE_INSTALLATION" => "Underground Cable Installation",
        "BACKFILLING" => "Backfilling",
        "ROAD_RESURFACING" => "Road Resurfacing",
        "FINAL_INSPECTION" => "Final Inspection",
        _ => throw new ApiFailure("Malformed JSON request payload or unreadable input")
    };
    public IQueryable<WorkTypeDependenciesRow> Applicable(string? project) => db.WorkTypeDependencies.Where(d => d.IsActive && (d.ProjectId == null || d.ProjectId == project)).OrderBy(d => d.Priority);
    public async Task<(List<Blocked>, List<Conflict>)> Evaluate(WorkZonesRow zone, string type, DateOnly? start, DateOnly? end, string? exclude = null,bool physical=false)
    {
        var all = await Applicable(zone.ProjectId).ToListAsync();
        var chain = new List<WorkTypeDependenciesRow>();
        var visited = new HashSet<string>();
        void Traverse(string successor)
        {
            if (!visited.Add(successor))
                return;
            foreach (var rule in all.Where(x => x.SuccessorWorkType == successor))
            {
                chain.Add(rule);
                Traverse(rule.PredecessorWorkType);
            }
        }
        Traverse(type);
        var assignments = await db.WorkAssignments.IgnoreQueryFilters().Where(a => a.ProjectId == zone.ProjectId && a.WorkZoneId == zone.Id && a.Status!="CANCELLED" && a.Status!="REJECTED" && (physical||db.VendorKey==null||db.VendorKey==a.VendorId)).ToListAsync();
        var bound=physical?await db.Set<DispatchItem>().Where(i=>i.ZoneId==zone.Id&&i.AssignmentId!=null).Select(i=>i.AssignmentId).ToArrayAsync():[];
        var ids = assignments.Select(x => x.VendorId).Distinct().ToArray();
        var vendors = await db.Vendors.Where(v => ids.Contains(v.Id)).ToDictionaryAsync(v => v.Id, v => v.CompanyName);
        var blocked = new List<Blocked>();
        var conflicts = new List<Conflict>();
        foreach (var rule in chain.DistinctBy(x => x.Id))
        {
            string pred = rule.PredecessorWorkType, name = Name(pred);
            var prior=assignments.Where(x=>x.WorkType==pred).ToList();
            var a=prior.FirstOrDefault(x=>x.Status!=rule.RequiredPredecessorStatus||rule.RequiresReleaseApproval&&x.ReleaseStatus!="RELEASED")??prior.FirstOrDefault();
            void Block(string reason, string action) => blocked.Add(new(pred, name, a?.AssignmentCode, a?.Status, a?.ReleaseStatus, zone.Id, zone.ZoneName, a == null ? null : vendors.GetValueOrDefault(a.VendorId), reason, action));
            if (a == null)
                Block($"Required prerequisite {name} has not been assigned in this work zone.", $"Assign, complete, and obtain authorized release clearance for {name}.");
            else if (a.Status != rule.RequiredPredecessorStatus)
                Block($"Required prerequisite {name} ({a.AssignmentCode}) is currently {a.Status}, but required status is {rule.RequiredPredecessorStatus}.", "Vendor must complete the assignment and an authorized engineer must release it.");
            else if (rule.RequiresReleaseApproval && a.ReleaseStatus != "RELEASED")
            {
                if (a.ReleaseStatus == "REJECTED")
                    Block($"Prerequisite {name} ({a.AssignmentCode}) release clearance was REJECTED: {a.ReleaseNotes ?? "No notes provided."}", "Rework must be completed and authorized release clearance must be granted.");
                else
                    Block($"Prerequisite {name} ({a.AssignmentCode}) is completed but awaiting authorized operational clearance (PENDING_RELEASE).", "An authorized Field Engineer or Project Manager must review and record a release approval.");
            }
        }
        foreach (var a in assignments.Where(x => x.Id != exclude).OrderBy(x => x.Status == "COMPLETED"))
        {
            // Scheduled items are compared by exact instants and approved geometry by SpatialDecision.
            if(physical&&bound.Contains(a.Id))continue;
            var name = Name(a.WorkType);
            var vendor = vendors.GetValueOrDefault(a.VendorId);
            void Add(string kind, string reason) => conflicts.Add(new(kind, a.AssignmentCode, a.WorkType, name, a.Status, vendor, a.PlannedStartDate, a.TargetEndDate, reason));
            if (a.Status == "COMPLETED" && a.WorkType == type)
                Add("DUPLICATE_ACTIVITY", $"Duplicate activity: {name} has already been completed in this work zone under assignment {a.AssignmentCode}.");
            if (a.Status is not ("ASSIGNED" or "ACCEPTED" or "IN_PROGRESS" or "SUBMITTED_FOR_REVIEW"))
                continue;
            if (a.WorkType == type)
                Add("DUPLICATE_ACTIVITY", $"Duplicate activity: An active assignment for {name} ({a.AssignmentCode}) is already in progress in this work zone (Status: {a.Status}).");
            else if (zone.IsExclusiveLockEnabled)
                Add("EXCLUSIVE_ZONE_LOCK_VIOLATION", $"Exclusive spatial lock active: Work zone has exclusive multi-vendor locking enabled. Active assignment {a.AssignmentCode} ({name}) is currently active with {vendor ?? "another vendor"}. Concurrent work is prohibited until the current assignment is completed and released.");
            else if (start <= a.TargetEndDate && end >= a.PlannedStartDate)
                Add("OVERLAPPING_INCOMPATIBLE_WORK", $"Scheduling conflict: Active assignment {a.AssignmentCode} ({name}) occupies this work zone from {a.PlannedStartDate:yyyy-MM-dd} to {a.TargetEndDate:yyyy-MM-dd}, overlapping with the requested schedule.");
        }
        return (blocked, conflicts);
    }
}
[ApiController, Authorize, Route("api/v1/work-dependencies")]
public class WorkDependencyController(InfraDb db, SchedulingService schedule, AuditService audit) : ControllerBase
{
    string Actor => User.FindFirstValue(ClaimTypes.NameIdentifier)!;
    static object Dto(WorkTypeDependenciesRow d, string? project) => new
    {
        d.Id,
        d.ProjectId,
        projectName = project ?? "Global (All Projects)",
        d.PredecessorWorkType,
        predecessorWorkTypeDisplayName = SchedulingService.Name(d.PredecessorWorkType),
        d.SuccessorWorkType,
        successorWorkTypeDisplayName = SchedulingService.Name(d.SuccessorWorkType),
        d.RequiredPredecessorStatus,
        d.RequiresReleaseApproval,
        d.IsActive,
        d.Priority,
        d.Description,
        d.CreatedAt,
        d.UpdatedAt
    };
    IQueryable<object> View(IQueryable<WorkTypeDependenciesRow> q) => q.Select(d => Dto(d, db.Projects.Where(p => p.Id == d.ProjectId).Select(p => p.ProjectName).FirstOrDefault()));
    async Task<WorkTypeDependenciesRow> Find(string id) => await db.WorkTypeDependencies.FindAsync(id) ?? throw new ApiFailure("Dependency rule not found: " + id, 404);
    [HttpGet, Authorize(Policy = "DEPENDENCY_VIEW")]
    public Task<Envelope> List(string? projectId, bool? isActive, int page = 0, int size = 20, string sort = "priority,asc")
    {
        var q = db.WorkTypeDependencies.AsQueryable();
        if (!string.IsNullOrWhiteSpace(projectId))
            q = q.Where(x => x.ProjectId == projectId);
        else if (isActive.HasValue)
            q = q.Where(x => x.IsActive == isActive);
        return Pages.Of(View(sort.EndsWith(",desc") ? q.OrderByDescending(d => d.Priority) : q.OrderBy(d => d.Priority)), page, size);
    }
    [HttpGet("work-type/{workType}"), Authorize(Policy = "DEPENDENCY_VIEW")]
    public async Task<Envelope> Applicable(string workType, string? projectId)
    {
        SchedulingService.Name(workType);
        return Envelope.Ok(await View(schedule.Applicable(projectId).Where(x => x.SuccessorWorkType == workType)).ToListAsync());
    }
    [HttpGet("{id}"), Authorize(Policy = "DEPENDENCY_VIEW")]
    public async Task<Envelope> Get(string id)
    {
        var rule = await Find(id);
        return Envelope.Ok(Dto(rule, rule.ProjectId == null ? null : (await db.Projects.FindAsync(rule.ProjectId))?.ProjectName));
    }
    async Task<Envelope> Save(WorkTypeDependenciesRow d, string action, string summary, string reason, string message)
    {
        if (d.RequiredPredecessorStatus is not ("DRAFT" or "ASSIGNED" or "ACCEPTED" or "IN_PROGRESS" or "SUBMITTED_FOR_REVIEW" or "COMPLETED" or "REJECTED" or "CANCELLED"))
            throw new ApiFailure("Malformed JSON request payload or unreadable input");
        await using var tx = db.Database.CurrentTransaction == null ? await db.Database.BeginTransactionAsync() : null;
        await db.SaveChangesAsync();
        await audit.Record((await db.Users.FindAsync(Actor))!, new()
        {
            EventType = "DEPENDENCY_RULE_" + action,
            EventCategory = "SYSTEM",
            EntityType = "WORK_TYPE_DEPENDENCY",
            EntityId = d.Id,
            Summary = summary,
            Reason = reason
        });
        if(tx!=null) await tx.CommitAsync();
        return Envelope.Ok((await Get(d.Id)).Data, message);
    }
    async Task ValidateRule(WorkTypeDependenciesRow rule){
        if(!rule.IsActive)return;
        if(rule.RequiredPredecessorStatus!="COMPLETED")throw new ApiFailure("A mandatory predecessor requires completion.",422);
        var list=await db.WorkTypeDependencies.IgnoreQueryFilters().Where(r=>r.Id!=rule.Id&&r.IsActive).ToListAsync();
        foreach(var project in rule.ProjectId==null?list.Select(x=>x.ProjectId).Append(null).Distinct():new[]{rule.ProjectId}){
            var graph=list.Where(x=>x.ProjectId==null||x.ProjectId==project).ToLookup(x=>x.PredecessorWorkType,x=>x.SuccessorWorkType);
            if(graph[rule.PredecessorWorkType].Contains(rule.SuccessorWorkType))throw new ApiFailure("Duplicate active dependency.",409);
            if(Reachable(rule.SuccessorWorkType,rule.PredecessorWorkType,graph))throw new ApiFailure("Dependency cycle.",422);
        }
    }
    internal static bool Reachable(string start,string goal,ILookup<string,string> graph){
        var seen=new HashSet<string>();var stack=new Stack<string>();stack.Push(start);
        while(stack.TryPop(out var at)){
            if(at==goal)return true;
            if(seen.Add(at))foreach(var child in graph[at])stack.Push(child);
        }
        return false;
    }
    [HttpPost, Authorize(Policy = "DEPENDENCY_MANAGE")]
    public async Task<IActionResult> Create(RuleInput input)
    {
        var errors = new Dictionary<string, string>();
        if (input.PredecessorWorkType == null)
            errors["predecessorWorkType"] = "Predecessor work type is mandatory";
        if (input.SuccessorWorkType == null)
            errors["successorWorkType"] = "Successor work type is mandatory";
        if (errors.Count > 0)
            return BadRequest(Envelope.Error("Validation failed", errors));
        var pred = input.PredecessorWorkType!;
        var succ = input.SuccessorWorkType!;
        SchedulingService.Name(pred);
        SchedulingService.Name(succ);
        var project = string.IsNullOrWhiteSpace(input.ProjectId) ? null : input.ProjectId;
        if (project != null && !await db.Projects.AnyAsync(p => p.Id == project))
            throw new ApiFailure("Project not found: " + project, 404);
        if (pred == succ)
            throw new ApiFailure("Predecessor and successor work types cannot be the same.");
        if (await db.WorkTypeDependencies.AnyAsync(x => x.ProjectId == project && x.SuccessorWorkType == succ && x.PredecessorWorkType == pred))
            throw new ApiFailure("A dependency rule already exists between these work types for this scope.", 409);
        var d = new WorkTypeDependenciesRow { Id = Guid.NewGuid().ToString(), ProjectId = project, PredecessorWorkType = pred, SuccessorWorkType = succ, RequiredPredecessorStatus = input.RequiredPredecessorStatus ?? "COMPLETED", RequiresReleaseApproval = input.RequiresReleaseApproval ?? true, IsActive = input.IsActive ?? true, Priority = input.Priority ?? 1, Description = input.Description, CreatedAt = DateTimeOffset.UtcNow, UpdatedAt = DateTimeOffset.UtcNow };
        await Reconciliation.Lock(db);await ValidateRule(d);
        db.WorkTypeDependencies.Add(d);
        return StatusCode(201, await Save(d, "CREATED", $"Created dependency rule: {pred} -> {succ}", "Initial setup by administrator", "Dependency rule created successfully"));
    }
    [HttpPut("{id}"), Authorize(Policy = "DEPENDENCY_MANAGE")]
    public async Task<Envelope> Update(string id, RuleInput input)
    {
        await Reconciliation.Lock(db);
        var d = await Find(id);
        d.RequiredPredecessorStatus = input.RequiredPredecessorStatus ?? d.RequiredPredecessorStatus;
        d.RequiresReleaseApproval = input.RequiresReleaseApproval ?? d.RequiresReleaseApproval;
        d.IsActive = input.IsActive ?? d.IsActive;
        d.Priority = input.Priority ?? d.Priority;
        d.Description = input.Description ?? d.Description;
        await ValidateRule(d);
        return await Save(d, "UPDATED", $"Updated dependency rule: {d.PredecessorWorkType} -> {d.SuccessorWorkType}", "Modified by administrator", "Dependency rule updated successfully");
    }
    [HttpPatch("{id}/status"), Authorize(Policy = "DEPENDENCY_MANAGE")]
    public async Task<Envelope> Toggle(string id, Dictionary<string, bool> body)
    {
        await Reconciliation.Lock(db);
        var d = await Find(id);
        d.IsActive = body.GetValueOrDefault("isActive", true);
        await ValidateRule(d);
        return await Save(d, d.IsActive ? "ACTIVATED" : "DEACTIVATED", $"Rule {id} active status set to: {d.IsActive.ToString().ToLowerInvariant()}", "Status toggle", "Dependency rule status updated successfully");
    }
    [HttpPost("/api/v1/work-assignments/validate"), Authorize(Policy = "ValidateAssignment")]
    public async Task<IActionResult> Validate(AssignmentValidationRequest input)
    {
        var name = SchedulingService.Name(input.WorkType);
        var project = await db.Projects.FindAsync(input.ProjectId);
        if (project == null)
            return NotFound(Envelope.Error("Project not found with ID: " + input.ProjectId, new
            {
                projectId = "Project does not exist"
            }));
        if (User.IsInRole("PROJECT_MANAGER") && project.ProjectManagerId != Actor)
            return StatusCode(403, Envelope.Error("Access denied: You are not the assigned Project Manager for project: " + project.ProjectName, new
            {
                projectId = "User is not assigned to this project"
            }));
        if (!User.IsInRole("PROJECT_MANAGER") && !User.IsInRole("PLATFORM_ADMIN"))
            return StatusCode(403, Envelope.Error("Access denied: Insufficient permissions to manage work assignments for this project.", new
            {
                role = "User role " + User.FindFirstValue(ClaimTypes.Role) + " cannot allocate work"
            }));
        var zone = await db.WorkZones.FindAsync(input.WorkZoneId);
        if (zone == null)
            return NotFound(Envelope.Error("Work zone not found with ID: " + input.WorkZoneId, new
            {
                workZoneId = "Work zone does not exist"
            }));
        if (zone.ProjectId != project.Id)
            return BadRequest(Envelope.Error("Work zone does not belong to the selected project.", new
            {
                workZoneId = "Work zone " + zone.ZoneCode + " belongs to a different project"
            }));
        if (zone.Status == "INACTIVE")
            return BadRequest(Envelope.Error("Work zone is currently inactive and cannot receive new work assignments.", new
            {
                workZoneId = "Work zone status is INACTIVE"
            }));
        var (blockedDependencies, conflicts) = await schedule.Evaluate(zone, input.WorkType, input.PlannedStartDate, input.TargetEndDate);
        var query=from b in db.Bookings join w in db.Orders on b.OrderId equals w.Id join l in db.Boq on w.Id equals l.OrderId
            where b.Status=="RESERVED"&&b.ZoneId==zone.Id&&b.VendorId==input.VendorId&&b.Activity==input.WorkType&&
            b.ProjectId==project.Id&&w.Revision==b.OrderRevision&&w.Status=="ACCEPTED"&&!db.Executions.Any(e=>e.BookingId==b.Id)
            select new{bookingId=b.Id,b.OrderId,lineId=l.Id,b.Start,b.End,b.Revision,w.Code};
        var now=HttpContext.RequestServices.GetRequiredService<SiteClock>().Now;
        var reservations=(await query.ToArrayAsync()).Where(b=>b.End>now&&
            input.PlannedStartDate==DateOnly.FromDateTime(SiteClock.Local(b.Start))&&
            input.TargetEndDate==DateOnly.FromDateTime(SiteClock.Local(b.End.AddTicks(-1)))).ToArray();
        if(reservations.Length==1)return Ok(Envelope.Ok(new{eligible=true,dependencyEligible=blockedDependencies.Count==0,
            code="RESERVATION_FOUND",reservations,message="Reserved order "+reservations[0].Code+". Verify permits and dependencies again before starting.",
            blockedDependencies,conflicts,hasDuplicate=false}));
        var code = blockedDependencies.Count > 0 ? "BLOCKED" : conflicts.Count > 0 ? "CONFLICT" : "READY";
        var message = code switch
        {
            "BLOCKED" => name + " cannot be assigned because prerequisite work has not been completed and released.",
            "CONFLICT" => "Operational conflict detected in work zone: " + zone.ZoneName + ".",
            _ => reservations.Length>1?"Select an exact slot in Dispatch and daily progress.":SpatialDecision.Legacy
        };
        var duplicateAssignmentCode = conflicts.FirstOrDefault(c => c.ConflictType == "DUPLICATE_ACTIVITY")?.AssignmentCode;
        return Ok(Envelope.Ok(new
        {
            eligible = false,
            dependencyEligible = code == "READY",
            siteHold = SpatialDecision.Legacy,
            code=code=="READY"?"SITE_REVIEW":code,
            message,
            blockedDependencies,
            conflicts,
            hasDuplicate = duplicateAssignmentCode != null,
            duplicateAssignmentCode
        }, "Assignment dependency and scheduling validation completed"));
    }
}