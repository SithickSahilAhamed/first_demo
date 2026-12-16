using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;

public record Eligibility(string MilestoneId, string MilestoneCode, string MilestoneName, bool Eligible, string Reason, List<string> BlockingConditions, Dictionary<string, bool> Checklist, decimal MilestoneValue, decimal RemainingPayableAmount, string Currency);
public abstract class MilestoneOps(InfraDb context, AuditService recorder) : CommercialOps(context, recorder)
{
    protected IQueryable<WorkAssignmentsRow> Linked(string id) => db.WorkAssignments.Where(a => db.MilestoneWorkAssignments.Any(x => x.MilestoneId == id && x.AssignmentId == a.Id));
    protected async Task<Eligibility> Evaluate(ProjectMilestonesRow m)
    {
        var g = await Agreement(m.AgreementId);
        var p = await Project(m.ProjectId);
        var balance = m.MilestoneValue - await Authorized(m.Id);
        Dictionary<string, bool> checks = [];
        List<string> blocks = [];
        void Check(string key, bool ok, string reason)
        {
            checks[key] = ok;
            if (!ok)
                blocks.Add(reason);
        }
        Check("COMMERCIAL_AGREEMENT_ACTIVE", g.Status == "ACTIVE", $"Vendor commercial agreement is not in ACTIVE status ({g.Status})");
        Check("COMMERCIAL_AGREEMENT_NOT_EXPIRED", DateOnly.FromDateTime(DateTime.Now) <= g.EndDate, $"Vendor commercial agreement has expired (ended on {g.EndDate:yyyy-MM-dd})");
        Check("VENDOR_ACTIVE_IN_PROJECT", await Active(p.Id, m.VendorId), "Vendor is not actively associated with project " + p.ProjectName);
        Check("PREDECESSOR_MILESTONES_SATISFIED", !await db.ProjectMilestones.AnyAsync(x => x.AgreementId == m.AgreementId && x.SequenceNumber < m.SequenceNumber && x.Status != "PAID" && x.Status != "PAYMENT_APPROVED"), "Predecessor milestones in agreement schedule must be paid or approved before this milestone");
        Check("OUTSTANDING_BALANCE_AVAILABLE", balance > 0 && m.Status != "PAID", "Milestone has zero payable balance remaining or is already marked PAID");
        var assignments = await Linked(m.Id).ToListAsync();
        var any = assignments.Count > 0;
        Check("ASSIGNMENTS_ASSOCIATED", any, "Milestone does not have any work assignments associated with it");
        bool completed = any, quality = any, human = any, measurements = true, actions = true;
        foreach (var a in assignments)
        {
            var label = "Assignment " + a.AssignmentCode;
            if (a.VendorId != m.VendorId)
                blocks.Add(label + " does not belong to milestone vendor");
            if (a.Status != "COMPLETED")
            {
                completed = false;
                blocks.Add($"{label} is in status {a.Status} (COMPLETED status required)");
            }
            if (a.ReleaseStatus != "RELEASED")
            {
                completed = false;
                blocks.Add($"{label} has release status {a.ReleaseStatus} (RELEASED status required)");
            }
            var q = await db.QualityAssessments.Where(q => q.AssignmentId == a.Id).OrderByDescending(q => q.CreatedAt).FirstOrDefaultAsync();
            if (q == null)
            {
                quality = false;
                blocks.Add(label + " is missing mandatory Stage 10 Quality Assessment");
                continue;
            }
            if (q.TotalCriteriaEvaluated > 0 || q.EvidenceCompletenessScore > 0)
            {
                var threshold = (double)((await db.QualityInspectionTemplates.FindAsync(q.TemplateId))?.PassingScoreThreshold ?? 85);
                if (q.EvidenceCompletenessScore < threshold)
                    blocks.Add($"{label} quality compliance score ({q.EvidenceCompletenessScore:F1}%) does not meet contract policy threshold ({threshold:F1}%)");
            }
            else if (q.Status != "PASS")
                blocks.Add($"{label} quality assessment status is {q.Status} (PASS required)");
            var decision = await db.HumanInspectionDecisions.Where(d => d.AssignmentId == a.Id).OrderByDescending(d => d.DecidedAt).Select(d => d.DecisionType).FirstOrDefaultAsync() ?? "PENDING";
            if (decision != "APPROVED")
            {
                human = false;
                blocks.Add($"{label} human inspection approval is missing or not APPROVED (current: {decision})");
            }
            foreach (var pm in await db.PhysicalMeasurements.Where(x => x.AssessmentId == q.Id && x.VerificationStatus != "VERIFIED_PASS").OrderByDescending(x => x.MeasuredAt).ToListAsync())
            {
                measurements = false;
                blocks.Add($"Physical measurement {pm.MeasurementCode} ({pm.MeasurementType}) is {pm.VerificationStatus} (VERIFIED_PASS required)");
            }
            foreach (var c in await db.CorrectiveActions.Where(c => c.AssignmentId == a.Id).OrderByDescending(c => c.CreatedAt).ToListAsync())
            {
                if (c.Status is "OPEN" or "ASSIGNED" or "IN_PROGRESS" or "SUBMITTED_FOR_VERIFICATION" or "VERIFICATION_FAILED")
                {
                    actions = false;
                    blocks.Add($"Corrective action {c.ActionCode} remains in active status: {c.Status}");
                }
            }
        }
        checks["ALL_WORK_COMPLETED_AND_RELEASED"] = completed;
        checks["STAGE10_QUALITY_ASSESSMENTS_PRESENT"] = quality;
        checks["STAGE11_HUMAN_INSPECTION_APPROVED"] = human;
        checks["PHYSICAL_MEASUREMENTS_VERIFIED"] = measurements;
        checks["MANDATORY_CORRECTIVE_ACTIONS_CLOSED"] = actions;
        var status = await (from e in db.ContractRequirementEvidence join r in db.ContractRequirements on e.RequirementId equals r.Id where r.ProjectId == p.Id select e.Status).ToListAsync();
        if (status.Count > 0)
        {
            int compliant = status.Count(s => s is "VERIFIED" or "WAIVED_WITH_AUTHORIZATION");
            Check("CONTRACT_INTELLIGENCE_REQUIREMENTS_COMPLIANT", compliant == status.Count, $"Contract intelligence requirements incomplete: {compliant}/{status.Count} compliant (VERIFIED or WAIVED)");
        }
        var alerts = await db.ProjectRiskAlerts.CountAsync(x => x.ProjectId == p.Id && x.RiskLevel == "CRITICAL" && x.AlertStatus == "ACTIVE");
        Check("NO_CRITICAL_PREDICTIVE_RISK_ALERTS", alerts == 0, $"Milestone blocked by {alerts} unaddressed CRITICAL predictive risk alert(s)");
        var ok = blocks.Count == 0;
        var reason = ok ? "All contractual, quality, human inspection, and corrective action conditions are satisfied." : $"Milestone is blocked by {blocks.Count} condition(s): {blocks[0]}";
        if (ok && m.Status is "DRAFT" or "SCHEDULED" or "IN_PROGRESS" or "PENDING_VERIFICATION" or "VERIFICATION_FAILED")
        {
            m.Status = "ELIGIBLE_FOR_PAYMENT";
            m.UpdatedAt = DateTimeOffset.UtcNow;
        }
        if (!ok && m.Status is "PENDING_VERIFICATION" or "IN_PROGRESS")
        {
            m.Status = "VERIFICATION_FAILED";
            m.UpdatedAt = DateTimeOffset.UtcNow;
        }
        db.Add(new MilestoneVerificationsRow { Id = NewId(), MilestoneId = m.Id, VerificationStatus = ok ? "ELIGIBLE" : "INELIGIBLE", EligibilityResult = ok, Reason = reason, BlockingConditions = System.Text.Json.JsonSerializer.Serialize(blocks), VerifiedBy = Actor, VerifiedAt = DateTimeOffset.UtcNow });
        await Save(ok ? "MILESTONE_ELIGIBILITY_CONFIRMED" : "MILESTONE_ELIGIBILITY_BLOCKED", "MILESTONE", m.Id, $"Evaluated eligibility for milestone {m.MilestoneCode}: {(ok ? "ELIGIBLE" : "BLOCKED")}", reason);
        return new(m.Id, m.MilestoneCode, m.Name, ok, reason, blocks, checks, m.MilestoneValue, Math.Max(balance, 0), m.Currency);
    }
}
[Route("api/v1/milestones")]
public class ProjectMilestoneController(InfraDb context, AuditService recorder) : MilestoneOps(context, recorder)
{
    async Task<object> Dto(ProjectMilestonesRow m)
    {
        var p = await Project(m.ProjectId);
        var g = await Agreement(m.AgreementId);
        var v = await Vendor(m.VendorId);
        var authorizedAmount = await Authorized(m.Id);
        var remainingBalance = Math.Max(m.MilestoneValue - authorizedAmount, 0);
        var assignments = await (from a in Linked(m.Id) join z in db.WorkZones on a.WorkZoneId equals z.Id select new { a.Id, a.AssignmentCode, a.Title, workType = SchedulingService.Name(a.WorkType), z.ZoneName, a.Status, a.ReleaseStatus }).ToListAsync();
        return new
        {
            m.Id,
            m.MilestoneCode,
            m.ProjectId,
            p.ProjectName,
            m.AgreementId,
            g.AgreementCode,
            m.VendorId,
            v.VendorCode,
            vendorName = v.CompanyName,
            m.Name,
            m.Description,
            m.SequenceNumber,
            m.MilestoneType,
            m.MilestoneValue,
            m.Currency,
            m.PercentageOfContract,
            m.PlannedStartDate,
            m.PlannedEndDate,
            m.ActualCompletionDate,
            m.Status,
            m.PaymentPolicy,
            authorizedAmount,
            settledAmount = await Settled(m.Id),
            remainingBalance,
            eligibleForPayment = m.Status == "ELIGIBLE_FOR_PAYMENT" || m.Status == "PARTIALLY_PAID" && remainingBalance > 0,
            assignmentCount = assignments.Count,
            assignments,
            createdById = m.CreatedBy,
            createdByName = (await db.Users.FindAsync(m.CreatedBy))?.FullName,
            m.CreatedAt,
            m.UpdatedAt
        };
    }
    async Task<List<object>> ListOf(IQueryable<ProjectMilestonesRow> source)
    {
        List<object> list = [];
        foreach (var m in await source.ToListAsync())
            list.Add(await Dto(m));
        return list;
    }
    async Task Link(string id, string[] ids)
    {
        foreach (var key in ids.Distinct())
        {
            if (!await db.WorkAssignments.AnyAsync(a => a.Id == key))
                throw new ApiFailure("Assignment not found with id: " + key, 404);
            if (!await db.MilestoneWorkAssignments.AnyAsync(x => x.MilestoneId == id && x.AssignmentId == key))
                db.Add(new MilestoneWorkAssignmentsRow { Id = NewId(), MilestoneId = id, AssignmentId = key, CreatedAt = DateTimeOffset.UtcNow });
        }
    }
    [HttpPost, Authorize("MANAGE_MILESTONES")]
    public async Task<IActionResult> Create(CreateMilestoneRequest x)
    {
        var p = await Project(x.ProjectId);
        var g = await Agreement(x.AgreementId);
        if(await db.Terms.AnyAsync(t=>t.AgreementId==g.Id)) throw new ApiFailure("Use the approved plan. Measurement and payment release require separate decisions.",422);
        var v = await Vendor(x.VendorId);
        if (g.Status is "TERMINATED" or "EXPIRED")
            throw new ApiFailure("Cannot create milestones for agreement in status: " + g.Status);
        if (g.VendorId != v.Id)
            throw new ApiFailure("Agreement does not belong to vendor: " + v.CompanyName);
        if (g.ProjectId != p.Id)
            throw new ApiFailure("Agreement does not belong to project: " + p.ProjectName);
        var value = x.MilestoneValue!.Value;
        var m = new ProjectMilestonesRow { Id = NewId(), MilestoneCode = $"MLS-{await Number("MLS"):D4}", ProjectId = p.Id, VendorId = v.Id, AgreementId = g.Id, Name = x.Name, Description = x.Description, SequenceNumber = x.SequenceNumber ?? 1, MilestoneType = x.MilestoneType, MilestoneValue = value, Currency = x.Currency ?? "USD", PercentageOfContract = x.PercentageOfContract ?? (g.ContractValue > 0 ? Rounded(value * 100 / g.ContractValue) : null), PlannedStartDate = x.PlannedStartDate, PlannedEndDate = x.PlannedEndDate, Status = "DRAFT", PaymentPolicy = x.PaymentPolicy ?? "SINGLE_PAYMENT", CreatedBy = Actor, CreatedAt = DateTimeOffset.UtcNow, UpdatedAt = DateTimeOffset.UtcNow };
        db.Add(m);
        await Link(m.Id, x.AssignmentIds ?? []);
        await Save("MILESTONE_CREATED", "MILESTONE", m.Id, $"Created milestone {m.MilestoneCode} ({m.Name})", $"Value: {m.Currency} {value}");
        return StatusCode(201, Envelope.Ok(await Dto(m), "Project milestone created successfully"));
    }
    [HttpPut("{milestoneId}"), Authorize("MANAGE_MILESTONES")]
    public async Task<Envelope> Update(string milestoneId, UpdateMilestoneRequest x)
    {
        var m = await Milestone(milestoneId);
        if (m.Status == "PAID")
            throw new ApiFailure("Cannot edit already PAID milestone");
        m.Name = x.Name;
        m.Description = x.Description ?? m.Description;
        m.SequenceNumber = x.SequenceNumber ?? 1;
        m.MilestoneType = x.MilestoneType ?? m.MilestoneType;
        m.MilestoneValue = x.MilestoneValue!.Value;
        m.PercentageOfContract = x.PercentageOfContract ?? m.PercentageOfContract;
        m.PlannedStartDate = x.PlannedStartDate ?? m.PlannedStartDate;
        m.PlannedEndDate = x.PlannedEndDate ?? m.PlannedEndDate;
        m.ActualCompletionDate = x.ActualCompletionDate ?? m.ActualCompletionDate;
        m.Status = x.Status ?? m.Status;
        m.PaymentPolicy = x.PaymentPolicy ?? m.PaymentPolicy;
        m.UpdatedAt = DateTimeOffset.UtcNow;
        await Save("MILESTONE_UPDATED", "MILESTONE", m.Id, "Updated milestone " + m.MilestoneCode, "Status: " + m.Status);
        return Envelope.Ok(await Dto(m), "Project milestone updated successfully");
    }
    [HttpGet("{milestoneId}"), Authorize("VIEW_MILESTONES")]
    public async Task<Envelope> Get(string milestoneId) => Envelope.Ok(await Dto(await Milestone(milestoneId)), "Milestone retrieved successfully");
    [HttpGet, Authorize("VIEW_MILESTONES")]
    public async Task<Envelope> List(string? projectId, int page = 0, int size = 20, string sort = "sequenceNumber,asc") => await Pages.Map(db.ProjectMilestones.Where(m => (projectId == null || m.ProjectId == projectId) && (Role != "VENDOR" || db.Vendors.Any(v => v.Id == m.VendorId && v.UserId == Actor))).Sort(sort), page, size, Dto, "Milestones retrieved successfully");
    [HttpGet("project/{projectId}"), Authorize("VIEW_MILESTONES")]
    public async Task<Envelope> ByProject(string projectId) => Envelope.Ok(await ListOf(db.ProjectMilestones.Where(m => m.ProjectId == projectId).OrderBy(m => m.SequenceNumber)), "Project milestones retrieved successfully");
    [HttpGet("vendor/me"), Authorize(Roles = "VENDOR,PLATFORM_ADMIN")]
    public async Task<Envelope> Mine() => Envelope.Ok(await ListOf(db.ProjectMilestones.Where(m => Role == "VENDOR" && db.Vendors.Any(v => v.Id == m.VendorId && v.UserId == Actor))), "Vendor milestones retrieved successfully");
    [HttpPost("{milestoneId}/assignments"), Authorize("MANAGE_MILESTONES")]
    public async Task<Envelope> Associate(string milestoneId, AssociateMilestoneAssignmentsRequest x)
    {
        var m = await Milestone(milestoneId);
        await Link(m.Id, x.AssignmentIds);
        await Save("MILESTONE_ASSIGNMENTS_UPDATED", "MILESTONE", m.Id, $"Associated {x.AssignmentIds.Length} assignments with milestone {m.MilestoneCode}");
        return Envelope.Ok(await Dto(m), "Assignments associated with milestone successfully");
    }
    [HttpDelete("{milestoneId}/assignments/{assignmentId}"), Authorize("MANAGE_MILESTONES")]
    public async Task<Envelope> Remove(string milestoneId, string assignmentId)
    {
        var m = await Milestone(milestoneId);
        db.MilestoneWorkAssignments.RemoveRange(await db.MilestoneWorkAssignments.Where(x => x.MilestoneId == m.Id && x.AssignmentId == assignmentId).ToListAsync());
        await Save("MILESTONE_ASSIGNMENT_REMOVED", "MILESTONE", m.Id, $"Removed assignment {assignmentId} from milestone {m.MilestoneCode}");
        return Envelope.Ok(await Dto(m), "Assignment removed from milestone successfully");
    }
    [HttpGet("{milestoneId}/eligibility"), HttpPost("{milestoneId}/evaluate-eligibility"), Authorize("VIEW_MILESTONES")]
    public async Task<Envelope> Check(string milestoneId) => Envelope.Ok(await Evaluate(await Milestone(milestoneId)), HttpMethods.IsGet(Request.Method) ? "Milestone eligibility evaluated successfully" : "Milestone eligibility evaluation completed");
}
