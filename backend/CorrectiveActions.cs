using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;

[Route("api/v1")]
public class CorrectiveActionController(InfraDb context, AuditService recorder,SpatialDecision site) : ReviewOps(context, recorder)
{
    async Task<CorrectiveActionsRow> Find(string id) => await db.CorrectiveActions.FindAsync(id) ?? throw new ApiFailure("CorrectiveAction not found: " + id, 404);
    async Task<object> ViewAction(string id) => await Actions(db.CorrectiveActions.Where(x => x.Id == id)).SingleAsync();
    async Task<bool> Owns(CorrectiveActionsRow c) => Role != "VENDOR" || await db.Vendors.AnyAsync(v => v.Id == c.VendorId && v.UserId == Actor);
    async Task<Envelope> Update(CorrectiveActionsRow c, string eventName, string summary, string message)
    {
        c.UpdatedAt = DateTimeOffset.UtcNow;
        await Save(eventName, "CorrectiveAction", c.Id, summary);
        return Envelope.Ok(await ViewAction(c.Id), message);
    }
    [HttpGet("corrective-actions"), Authorize("Inspect")]
    public async Task<Envelope> Queue(string? vendorId, string? status, string? priority, string? projectId, int page = 0, int size = 20, string sort = "createdAt,desc")
    {
        var query = db.CorrectiveActions.Where(c => (vendorId == null || c.VendorId == vendorId) && (status == null || c.Status == status) && (priority == null || c.Priority == priority) && (projectId == null || db.WorkAssignments.Any(a => a.Id == c.AssignmentId && a.ProjectId == projectId)));
        return (await Pages.Of(Actions(query.Sort(sort)), page, size)) with
        {
            Message = "Corrective actions retrieved"
        };
    }
    [HttpGet("corrective-actions/{actionId}"), Authorize("Rework")]
    public async Task<Envelope> Detail(string actionId)
    {
        if (!await Owns(await Find(actionId)))
            throw new ApiFailure("Access denied to corrective action", 403);
        return Envelope.Ok(await ViewAction(actionId), "Corrective action details retrieved");
    }
    [HttpGet("quality/assessments/{assessmentId}/corrective-actions"), Authorize("Inspect")]
    public async Task<Envelope> List(string assessmentId) => Envelope.Ok(await ActionList(assessmentId), "Assessment corrective actions retrieved");
    [HttpGet("vendors/me/corrective-actions"), HttpGet("corrective-actions/my-actions"), Authorize("SUBMIT_EVIDENCE")]
    public async Task<Envelope> Mine()
    {
        var v = await db.Vendors.FirstOrDefaultAsync(v => v.UserId == Actor) ?? throw new ApiFailure("Authenticated user is not linked to any vendor profile", 403);
        return Envelope.Ok(await Actions(db.CorrectiveActions.Where(c => c.VendorId == v.Id).OrderByDescending(c => c.CreatedAt)).ToListAsync(), "Vendor corrective actions retrieved");
    }
    [HttpPost("quality/assessments/{assessmentId}/corrective-actions"), Authorize("Inspect")]
    public async Task<IActionResult> Create(string assessmentId, CreateCorrectiveActionRequest x)
    {
        var q = await FindAssessment(assessmentId);
        var a = await db.WorkAssignments.FindAsync(q.AssignmentId) ?? throw new ApiFailure("Assessment is not linked to any WorkAssignment");
        var f = await Finding(x.FindingId);
        var c = new CorrectiveActionsRow { Id = NewId(), ActionCode = $"CA-{await Next("corrective_action_seq"):D5}", AssessmentId = q.Id, AssignmentId = a.Id, FindingId = f?.Id, VendorId = a.VendorId, ActionType = x.ActionType, Description = x.Description, Priority = x.Priority ?? "MEDIUM", Severity = x.Severity ?? "HIGH", Status = "OPEN", DueAt = x.DueAt, CreatedBy = Actor, CreatedAt = DateTimeOffset.UtcNow };
        await Reconciliation.Lock(db);
        db.Add(c);
        var active=await (from i in db.Set<DispatchItem>() join r in db.Executions on i.Id equals r.Id join b in db.Bookings on r.BookingId equals b.Id
            where i.AssignmentId==a.Id&&b.OccupiedAt!=null&&b.ClearedAt==null select b).SingleOrDefaultAsync();
        if(active!=null)await site.TaskFor(active,"REWORK","action/"+c.Id);
        return StatusCode(201, await Update(c, "CORRECTIVE_ACTION_CREATED", $"Created corrective action {c.ActionCode} for assignment {a.AssignmentCode}, vendor {(await db.Vendors.FindAsync(a.VendorId))?.CompanyName ?? "N/A"}", "Corrective action opened successfully: " + c.ActionCode));
    }
    [HttpPost("corrective-actions/{actionId}/assign"), HttpPatch("corrective-actions/{actionId}/assign"), Authorize("APPROVE_QUALITY_REVIEW")]
    public async Task<Envelope> Assign(string actionId, string? inspectorId, [FromBody] Dictionary<string, string>? body)
    {
        var c = await Find(actionId);
        if (string.IsNullOrWhiteSpace(inspectorId))
            inspectorId = body?.GetValueOrDefault("inspectorId");
        var inspector = await db.Users.FindAsync(inspectorId) ?? throw new ApiFailure("Inspector user not found: " + inspectorId, 404);
        c.AssignedInspectorId = inspector.Id;
        return await Update(c, "CORRECTIVE_ACTION_ASSIGNED", $"Assigned inspector {inspector.FullName} to action {c.ActionCode}", "Inspector assigned to corrective action");
    }
    [HttpPost("corrective-actions/{actionId}/status"), HttpPatch("corrective-actions/{actionId}/status"), Authorize("Rework")]
    public async Task<Envelope> Change(string actionId, Dictionary<string, string> body)
    {
        var status = body.GetValueOrDefault("status");
        var notes = body.GetValueOrDefault("notes");
        if (status is not ("OPEN" or "ASSIGNED" or "IN_PROGRESS" or "SUBMITTED_FOR_VERIFICATION" or "VERIFICATION_FAILED" or "VERIFIED" or "CLOSED" or "CANCELLED"))
            throw new ApiFailure("Malformed JSON request payload or unreadable input");
        if (Role == "VENDOR" && status != "IN_PROGRESS")
            throw new ApiFailure("Vendors cannot modify corrective action status to " + status, 403);
        var c = await Find(actionId);
        if (!await Owns(c))
            throw new ApiFailure("Access denied to corrective action", 403);
        c.Status = status;
        if (!string.IsNullOrWhiteSpace(notes))
            c.ReviewerRemarks = Append(c.ReviewerRemarks, notes, "\n");
        return await Update(c, "CORRECTIVE_ACTION_STATUS_UPDATED", $"Updated status to {status} for action {c.ActionCode}", "Corrective action status updated");
    }
    [HttpPost("corrective-actions/{actionId}/submit"), Authorize("SUBMIT_EVIDENCE")]
    public async Task<Envelope> Submit(string actionId, SubmitCorrectiveEvidenceRequest x)
    {
        var c = await Find(actionId);
        if (c.Status is "CLOSED" or "CANCELLED")
            throw new ApiFailure("Cannot submit evidence for closed or cancelled action");
        if (!await Owns(c))
            throw new ApiFailure("You are not authorized to submit evidence for this action", 403);
        var e = await db.WorkEvidence.FindAsync(x.EvidenceId) ?? throw new ApiFailure("Evidence not found: " + x.EvidenceId, 404);
        if (Role == "VENDOR" && e.VendorId != c.VendorId)
            throw new ApiFailure("Access denied to corrective action", 403);
        db.Add(new CorrectiveActionEvidenceRow { Id = NewId(), CorrectiveActionId = c.Id, EvidenceId = e.Id, SubmittedBy = Actor, SubmissionType = x.SubmissionType ?? "REWORK_COMPLETION", Remarks = x.Remarks, SubmittedAt = DateTimeOffset.UtcNow });
        if (!string.IsNullOrWhiteSpace(x.VendorNotes))
            c.VendorNotes = Append(c.VendorNotes, x.VendorNotes, "\n");
        c.SubmittedAt = DateTimeOffset.UtcNow;
        c.Status = "SUBMITTED_FOR_VERIFICATION";
        return await Update(c, "CORRECTIVE_ACTION_EVIDENCE_SUBMITTED", $"Vendor submitted rework evidence {e.EvidenceCode} for action {c.ActionCode}", "Rework evidence submitted for verification");
    }
    [HttpPost("corrective-actions/{actionId}/verify"), HttpPut("corrective-actions/{actionId}/verify"), HttpPatch("corrective-actions/{actionId}/verify"), Authorize("APPROVE_QUALITY_REVIEW")]
    public async Task<Envelope> Verify(string actionId, VerifyCorrectiveActionRequest x)
    {
        var c = await Find(actionId);
        c.ReviewerRemarks = Append(c.ReviewerRemarks, x.ReviewerRemarks, "\n");
        c.VerifiedAt = DateTimeOffset.UtcNow;
        c.AssignedInspectorId = Actor;
        c.Status = x.Status;
        if (x.Status is "VERIFIED" or "CLOSED")
        {
            c.Status = "CLOSED";
            c.ClosedAt = DateTimeOffset.UtcNow;
            if (c.FindingId != null)
                Pass((await Finding(c.FindingId))!, "Resolved via verified corrective action " + c.ActionCode);
        }
        return await Update(c, "CORRECTIVE_ACTION_VERIFIED", $"Corrective action {c.ActionCode} outcome: {c.Status} by {(await Current()).FullName}", "Corrective action verification updated: " + c.Status);
    }
}