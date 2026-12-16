using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;

[Route("api/v1")]
public class HumanReviewController(InfraDb context, AuditService recorder) : ReviewOps(context, recorder)
{
    IQueryable<object> Summary(IQueryable<HumanInspectionReviewsRow> source) => from r in source
                                                                                join q in db.QualityAssessments on r.AssessmentId equals q.Id
                                                                                join t in db.QualityInspectionTemplates on q.TemplateId equals t.Id
                                                                                join a in db.WorkAssignments on r.AssignmentId equals a.Id
                                                                                join p in db.Projects on a.ProjectId equals p.Id
                                                                                join z in db.WorkZones on a.WorkZoneId equals z.Id
                                                                                join v in db.Vendors on a.VendorId equals v.Id
                                                                                select new
                                                                                {
                                                                                    r.Id,
                                                                                    r.ReviewCode,
                                                                                    r.AssessmentId,
                                                                                    q.AssessmentCode,
                                                                                    r.AssignmentId,
                                                                                    a.AssignmentCode,
                                                                                    a.Title,
                                                                                    a.WorkType,
                                                                                    a.ProjectId,
                                                                                    p.ProjectName,
                                                                                    p.ProjectCode,
                                                                                    a.WorkZoneId,
                                                                                    workZoneName = z.ZoneName,
                                                                                    workZoneCode = z.ZoneCode,
                                                                                    z.Pincode,
                                                                                    a.VendorId,
                                                                                    vendorName = v.CompanyName,
                                                                                    r.ReviewerId,
                                                                                    reviewerName = db.Users.Where(u => u.Id == r.ReviewerId).Select(u => u.FullName).FirstOrDefault(),
                                                                                    templateName = t.Name,
                                                                                    r.ReviewStatus,
                                                                                    r.Priority,
                                                                                    assessmentStatus = q.Status,
                                                                                    q.EvidenceCompletenessScore,
                                                                                    passedCount = q.PassedCriteriaCount,
                                                                                    q.FlaggedCriteriaCount,
                                                                                    q.FailedCriteriaCount,
                                                                                    q.FindingsCount,
                                                                                    openCorrectiveActionsCount = db.CorrectiveActions.Count(c => c.AssessmentId == q.Id && c.Status != "CLOSED" && c.Status != "CANCELLED"),
                                                                                    pendingMeasurementsCount = db.PhysicalMeasurements.Count(m => m.AssessmentId == q.Id && (m.VerificationStatus == "PENDING" || m.VerificationStatus == "SPECIFICATION_REQUIRED")),
                                                                                    latestDecision = db.HumanInspectionDecisions.Where(d => d.ReviewId == r.Id).OrderByDescending(d => d.DecidedAt).Select(d => d.DecisionType).FirstOrDefault(),
                                                                                    r.AssignedAt,
                                                                                    r.CreatedAt,
                                                                                    r.CompletedAt
                                                                                };
    IQueryable<object> Decisions(string? review = null, string? assessment = null, string? id = null) => from d in db.HumanInspectionDecisions
                                                                                                         join u in db.Users on d.ReviewerId equals u.Id
                                                                                                         where (review == null || d.ReviewId == review) && (assessment == null || d.AssessmentId == assessment) && (id == null || d.Id == id)
                                                                                                         orderby d.DecidedAt descending
                                                                                                         select new
                                                                                                         {
                                                                                                             d.Id,
                                                                                                             d.ReviewId,
                                                                                                             d.AssessmentId,
                                                                                                             d.AssignmentId,
                                                                                                             d.DecisionType,
                                                                                                             d.ReviewerId,
                                                                                                             reviewerName = u.FullName,
                                                                                                             d.ReviewerRole,
                                                                                                             d.Reason,
                                                                                                             d.Comments,
                                                                                                             d.PreviousDecisionId,
                                                                                                             d.DecidedAt
                                                                                                         };
    IQueryable<object> Escalations(string review, string? id = null) => from e in db.InspectionEscalations join u in db.Users on e.EscalatedBy equals u.Id where e.ReviewId == review && (id == null || e.Id == id) orderby e.CreatedAt descending select new { e.Id, e.AssessmentId, e.ReviewId, e.EscalationReason, e.Severity, escalatedById = e.EscalatedBy, escalatedByName = u.FullName, e.AssignedRole, e.AssignedReviewerId, assignedReviewerName = db.Users.Where(v => v.Id == e.AssignedReviewerId).Select(v => v.FullName).FirstOrDefault(), e.Status, e.ResolutionNotes, e.CreatedAt, e.ResolvedAt };
    async Task<HumanInspectionReviewsRow> Review(string id) => await db.HumanInspectionReviews.FindAsync(id) ?? throw new ApiFailure("Review not found: " + id, 404);
    [HttpGet("human-reviews"), Authorize("Inspect")]
    public async Task<Envelope> Queue(string? status, string? priority, string? reviewerId, string? projectId, string? vendorId, int page = 0, int size = 20, string sort = "createdAt,desc")
    {
        var query = db.HumanInspectionReviews.Where(r => (status == null || r.ReviewStatus == status) && (priority == null || r.Priority == priority) && (reviewerId == null || r.ReviewerId == reviewerId) && db.WorkAssignments.Any(a => a.Id == r.AssignmentId && (projectId == null || a.ProjectId == projectId) && (vendorId == null || a.VendorId == vendorId)));
        return (await Pages.Of(Summary(query.Sort(sort)), page, size)) with
        {
            Message = "Human review queue retrieved"
        };
    }
    async Task<object> Detail(HumanInspectionReviewsRow r)
    {
        var q = await FindAssessment(r.AssessmentId);
        var a = (await db.WorkAssignments.FindAsync(r.AssignmentId))!;
        var t = (await db.QualityInspectionTemplates.FindAsync(q.TemplateId))!;
        var p = (await db.Projects.FindAsync(a.ProjectId))!;
        var z = (await db.WorkZones.FindAsync(a.WorkZoneId))!;
        var vendorName = (await db.Vendors.FindAsync(a.VendorId))?.CompanyName;
        var assessment = await Assessment(q);
        var findings = System.Text.Json.JsonSerializer.SerializeToElement(assessment, new System.Text.Json.JsonSerializerOptions(System.Text.Json.JsonSerializerDefaults.Web) { DefaultIgnoreCondition = System.Text.Json.Serialization.JsonIgnoreCondition.WhenWritingNull }).GetProperty("findings");
        List<object> evidenceList = [];
        foreach (var e in await db.WorkEvidence.Where(e => e.AssignmentId == a.Id && !e.IsDeleted).ToListAsync())
        {
            var i = await db.AiInferences.Where(i => i.AssignmentId == a.Id && i.EvidenceId == e.Id).OrderByDescending(i => i.CreatedAt).FirstOrDefaultAsync();
            var iq = i == null ? null : await db.AiImageQuality.FirstOrDefaultAsync(j => j.InferenceId == i.Id);
            var detections = i == null ? [] : await db.AiDetections.Where(d => d.InferenceId == i.Id).Select(d => new { d.Id, d.ClassId, d.ClassLabel, d.Confidence, d.BoundingBoxJson }).ToListAsync();
            evidenceList.Add(new
            {
                e.Id,
                e.EvidenceCode,
                e.EvidenceCategory,
                fileName = e.OriginalFileName,
                e.FileSize,
                e.MimeType,
                previewUrl = $"/api/v1/evidence/{e.Id}/preview",
                fileUrl = $"/api/v1/evidence/{e.Id}/file",
                e.Latitude,
                e.Longitude,
                e.UploadedAt,
                submittedByName = (await db.Users.FindAsync(e.UploadedBy))?.FullName ?? "Vendor Staff",
                vendorName = vendorName ?? "Vendor",
                aiQualityStatus = i == null ? null : iq?.QualityStatus,
                aiClarityScore = i == null ? (double?)null : iq?.BlurScore,
                aiModelName = i?.ModelId,
                aiModelVersion = i?.ModelVersion,
                detections
            });
        }
        return new
        {
            r.Id,
            r.ChecklistJson,
            r.ReviewCode,
            r.ReviewStatus,
            r.Priority,
            r.ReviewerId,
            reviewerName = (await db.Users.FindAsync(r.ReviewerId))?.FullName,
            r.AssignedAt,
            r.StartedAt,
            r.CompletedAt,
            r.CreatedAt,
            r.UpdatedAt,
            r.AssessmentId,
            q.AssessmentCode,
            r.AssignmentId,
            a.AssignmentCode,
            a.Title,
            a.WorkType,
            a.ProjectId,
            p.ProjectName,
            p.ProjectCode,
            a.WorkZoneId,
            workZoneName = z.ZoneName,
            workZoneCode = z.ZoneCode,
            z.Pincode,
            a.VendorId,
            vendorName,
            q.TemplateId,
            t.TemplateCode,
            templateName = t.Name,
            q.TemplateVersion,
            q.EvidenceCompletenessScore,
            q.TotalCriteriaEvaluated,
            passedCount = q.PassedCriteriaCount,
            flaggedCount = q.FlaggedCriteriaCount,
            failedCount = q.FailedCriteriaCount,
            q.FindingsCount,
            q.EvaluationSummary,
            latestDecision = await db.HumanInspectionDecisions.Where(d => d.ReviewId == r.Id).OrderByDescending(d => d.DecidedAt).Select(d => d.DecisionType).FirstOrDefaultAsync(),
            assessment,
            findings,
            decisions = await Decisions(r.Id).ToListAsync(),
            physicalMeasurements = await Measurements(q.Id).ToListAsync(),
            correctiveActions = await ActionList(q.Id),
            escalations = await Escalations(r.Id).ToListAsync(),
            evidenceList
        };
    }
    [HttpPut("human-reviews/{reviewId}/checklist"), Authorize("APPROVE_QUALITY_REVIEW")]
    public async Task<Envelope> Checklist(string reviewId, [FromBody] Dictionary<string,bool> checks)
    {
        var review = await Review(reviewId);
        var findings = await db.QualityAssessmentFindings.Where(f => f.AssessmentId == review.AssessmentId).Select(f => f.Id).ToListAsync();
        if (!findings.ToHashSet().SetEquals(checks.Keys))
            throw new ApiFailure("Checklist no longer matches the assessment", 409);
        review.ChecklistJson = System.Text.Json.JsonSerializer.Serialize(checks);
        review.UpdatedAt = DateTimeOffset.UtcNow;
        await Save("INSPECTION_CHECKLIST_UPDATED", "HumanInspectionReview", review.Id, $"Checklist updated for {review.ReviewCode}");
        return Envelope.Ok(checks);
    }

    [HttpGet("human-reviews/{reviewId}"), Authorize("Inspect")]
    public async Task<Envelope> Get(string reviewId) => Envelope.Ok(await Detail(await db.HumanInspectionReviews.FindAsync(reviewId) ?? throw new ApiFailure("HumanInspectionReview not found: " + reviewId, 404)), "Review detail retrieved");
    [HttpGet("quality/assessments/{assessmentId}/review"), HttpGet("quality/assessments/{assessmentId}/human-review"), HttpGet("human-reviews/assessment/{assessmentId}"), HttpPost("quality/assessments/{assessmentId}/human-review"), Authorize("Inspect")]
    public async Task<Envelope> ByAssessment(string assessmentId)
    {
        var review = await Enqueue(await FindAssessment(assessmentId));
        await db.SaveChangesAsync();
        return Envelope.Ok(await Detail(review), "Assessment review detail retrieved");
    }
    [HttpPost("human-reviews/{reviewId}/assign"), HttpPatch("human-reviews/{reviewId}/assign"), Authorize("ManageDelegations")]
    public async Task<Envelope> Assign(string reviewId, string? reviewerId, [FromBody] Dictionary<string, string>? body)
    {
        var r = await Review(reviewId);
        if (string.IsNullOrWhiteSpace(reviewerId))
            reviewerId = body?.GetValueOrDefault("reviewerId");
        var u = await db.Users.FindAsync(reviewerId) ?? throw new ApiFailure("Reviewer user not found: " + reviewerId, 404);
        var assignment=await db.WorkAssignments.SingleAsync(a=>a.Id==r.AssignmentId);
        if(r.CompletedAt!=null || !await ScopePolicy.Live(db,DateTimeOffset.UtcNow).AnyAsync(g=>g.UserId==u.Id &&
            g.PartyId==db.PartyKey && g.ProjectId==assignment.ProjectId && g.Action=="REVIEW") ||
            await db.WorkEvidence.AnyAsync(e=>e.AssignmentId==r.AssignmentId && e.UploadedBy==u.Id))
            throw new ApiFailure("Eligible independent reviewer required",422);
        r.ReviewerId = u.Id;
        r.AssignedAt = r.UpdatedAt = DateTimeOffset.UtcNow;
        if (r.ReviewStatus == "PENDING")
        {
            r.ReviewStatus = "IN_REVIEW";
            r.StartedAt = r.AssignedAt;
        }
        await Save("HUMAN_REVIEW_ASSIGNED", "HumanInspectionReview", r.Id, $"Assigned reviewer {u.FullName} to review {r.ReviewCode}");
        return Envelope.Ok(await Summary(db.HumanInspectionReviews.Where(h => h.Id == reviewId)).SingleAsync(), "Reviewer assigned successfully");
    }
    [HttpGet("human-reviews/{reviewId}/decisions"), HttpGet("human-reviews/{reviewId}/decision-history"), Authorize("Inspect")]
    public async Task<Envelope> History(string reviewId) => Envelope.Ok(await Decisions(reviewId).ToListAsync(), "Review decisions retrieved");
    [HttpGet("quality/assessments/{assessmentId}/decisions"), HttpGet("quality/assessments/{assessmentId}/decision-history"), Authorize("Inspect")]
    public async Task<Envelope> Previous(string assessmentId) => Envelope.Ok(await Decisions(assessment: assessmentId).ToListAsync(), "Assessment decisions retrieved");
    async Task ValidateApproval(string id)
    {
        var measurements = await db.PhysicalMeasurements.Where(m => m.AssessmentId == id).ToListAsync();
        var resolved = await db.CorrectiveActions.Where(c => c.AssessmentId == id && (c.Status == "CLOSED" || c.Status == "VERIFIED")).ToListAsync();
        foreach (var f in await db.QualityAssessmentFindings.Where(f => f.AssessmentId == id).OrderBy(f => f.CreatedAt).ToListAsync())
        {
            if (f.Outcome == "REQUIRES_PHYSICAL_MEASUREMENT" && !measurements.Any(m => m.VerificationStatus == "VERIFIED_PASS"))
                throw new ApiFailure($"Cannot approve inspection: criterion '{f.CriterionName}' requires physical measurement verification against engineering specifications.");
            if (f.Severity != "CRITICAL")
                continue;
            if (f.Outcome == "FAIL" && !resolved.Any(c => c.FindingId == f.Id))
                throw new ApiFailure($"Cannot approve inspection: critical failure on '{f.CriterionName}' has not been resolved with a verified corrective action.");
            if (f.Outcome == "REQUIRES_HUMAN_REVIEW" && resolved.Count == 0 && measurements.Count == 0)
                throw new ApiFailure($"Cannot approve inspection: criterion '{f.CriterionName}' requires physical verification or resolution before approval.");
        }
    }
    [HttpPost("human-reviews/{reviewId}/decisions"), Authorize("APPROVE_QUALITY_REVIEW")]
    public async Task<IActionResult> Decide(string reviewId, RecordDecisionRequest x)
    {
        if (Role is "VENDOR" or "FINANCE_OFFICER")
            throw new ApiFailure($"User role {Role} is not authorized to record inspection decisions", 403);
        // This legacy decision also released the assignment. It cannot establish a field release.
        if (x.DecisionType == "APPROVED")
            throw new ApiFailure("Engineer must confirm pre-cover evidence and witness decisions. Officer spatial release and permits required.",422);
        var r = await Review(reviewId);
        var q = await FindAssessment(r.AssessmentId);
        var a = (await db.WorkAssignments.FindAsync(r.AssignmentId))!;
        if (r.ReviewerId!=Actor || await db.WorkEvidence.AnyAsync(e=>e.AssignmentId==a.Id && e.UploadedBy==Actor))
            throw new ApiFailure("Independent assigned reviewer required",403);
        if (x.DecisionType == "APPROVED")
            await ValidateApproval(q.Id);
        var now = DateTimeOffset.UtcNow;
        var d = new HumanInspectionDecisionsRow { Id = NewId(), ReviewId = r.Id, AssessmentId = q.Id, AssignmentId = a.Id, DecisionType = x.DecisionType, ReviewerId = Actor, ReviewerRole = Role, Reason = x.Reason, Comments = x.Comments, PreviousDecisionId = await db.HumanInspectionDecisions.Where(d => d.ReviewId == reviewId).OrderByDescending(d => d.DecidedAt).Select(d => d.Id).FirstOrDefaultAsync(), DecidedAt = now };
        db.Add(d);
        r.UpdatedAt = now;
        r.ReviewStatus = "IN_REVIEW";
        string summary;
        var suffix = x.DecisionType;
        switch (x.DecisionType)
        {
            case "APPROVED":
            case "REJECTED":
                r.ReviewStatus = "COMPLETED";
                r.CompletedAt = now;
                a.ReleasedBy = Actor;
                a.ReleasedAt = now;
                a.UpdatedAt = now;
                if (x.DecisionType == "APPROVED")
                {
                    q.Status = "PASS";
                    q.UpdatedAt = now;
                    a.ReleaseStatus = "RELEASED";
                    a.ReleaseNotes = $"Approved by human review {r.ReviewCode}: {x.Reason}";
                    if (a.Status is "SUBMITTED_FOR_REVIEW" or "IN_PROGRESS")
                        a.Status = "COMPLETED";
                    summary = $"Approved inspection for {a.AssignmentCode}, releaseStatus set to RELEASED";
                }
                else
                {
                    a.ReleaseStatus = "REJECTED";
                    a.ReleaseNotes = $"Rejected in inspection review {r.ReviewCode}: {x.Reason}";
                    summary = $"Rejected inspection for {a.AssignmentCode}, work blocked";
                }
                break;
            case "REWORK_REQUIRED":
                a.ReleaseStatus = "PENDING_RELEASE";
                a.UpdatedAt = now;
                summary = "Rework required for " + a.AssignmentCode;
                break;
            case "REQUEST_MORE_EVIDENCE":
                suffix = "MORE_EVIDENCE_REQUESTED";
                summary = "More evidence requested for " + a.AssignmentCode;
                break;
            case "NEEDS_PHYSICAL_INSPECTION":
                suffix = "NEEDS_PHYSICAL_MEASUREMENT";
                r.Priority = "HIGH";
                summary = "Physical onsite inspection requested for " + a.AssignmentCode;
                break;
            case "ESCALATED":
                r.ReviewStatus = "ESCALATED";
                summary = "Inspection review escalated for " + a.AssignmentCode;
                break;
            default:
                throw new ApiFailure("Malformed JSON request payload or unreadable input");
        }
        await Save("QUALITY_INSPECTION_" + suffix, "HumanInspectionDecision", d.Id, summary);
        return StatusCode(201, Envelope.Ok(await Decisions(id: d.Id).SingleAsync(), "Human inspection decision recorded: " + d.DecisionType));
    }
    [HttpPost("human-reviews/{reviewId}/escalate"), Authorize("Inspect")]
    public async Task<IActionResult> Escalate(string reviewId, CreateEscalationRequest x)
    {
        var r = await Review(reviewId);
        var e = new InspectionEscalationsRow { Id = NewId(), ReviewId = r.Id, AssessmentId = r.AssessmentId, EscalationReason = x.EscalationReason, Severity = x.Severity ?? "HIGH", EscalatedBy = Actor, AssignedRole = x.AssignedRole, AssignedReviewerId = (await db.Users.FindAsync(x.AssignedReviewerId))?.Id, Status = "OPEN", CreatedAt = DateTimeOffset.UtcNow };
        db.Add(e);
        r.ReviewStatus = "ESCALATED";
        r.Priority = "CRITICAL";
        r.UpdatedAt = e.CreatedAt;
        await Save("REVIEW_ESCALATED", "InspectionEscalation", e.Id, $"Escalated review {r.ReviewCode}: {e.EscalationReason}");
        return StatusCode(201, Envelope.Ok(await Escalations(r.Id, e.Id).SingleAsync(), "Inspection escalated successfully"));
    }
}