using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;

using System.Text.Json;
using System.Security.Cryptography;

public abstract class IntelligenceOps(InfraDb context, AuditService recorder) : Operations(context, recorder)
{
    protected static DateTimeOffset Now => DateTimeOffset.UtcNow;
    protected static double Ratio(int n, int d) => d > 0 ? Math.Min(100, Math.Floor(n * 1000d / d + 0.5) / 10d) : 0d;
    protected static Dictionary<string, int> Counts(IEnumerable<string> values) => values.GroupBy(v => v).ToDictionary(g => g.Key, g => g.Count());
    protected async Task<ProjectsRow?> Pick(string? id) => string.IsNullOrWhiteSpace(id) ? await db.Projects.FirstOrDefaultAsync() : await db.Projects.FindAsync(id);
    protected async Task<ProjectsRow> Project(string id) => await db.Projects.FindAsync(id) ?? throw new ApiFailure("Project not found: " + id, 404);
    protected async Task<long> Seq(string kind)
    {
        var sql = kind switch
        {
            "CNT" => "SELECT NEXT VALUE FOR contract_code_seq AS [Value]",
            "REQ" => "SELECT NEXT VALUE FOR requirement_code_seq AS [Value]",
            "DEF" => "SELECT NEXT VALUE FOR defect_code_seq AS [Value]",
            "RSK" => "SELECT NEXT VALUE FOR risk_assessment_seq AS [Value]",
            _ => throw new ArgumentException(nameof(kind))
        };
        return (await db.Database.SqlQueryRaw<long>(sql).ToListAsync()).Single();
    }
    protected IQueryable<ContractRequirementEvidenceRow> Mappings(string project) => db.ContractRequirementEvidence.Where(e => db.ContractRequirements.Any(r => r.Id == e.RequirementId && r.ProjectId == project));
    protected Task<int> Verified(string project) => Mappings(project).CountAsync(e => e.Status == "VERIFIED" || e.Status == "WAIVED_WITH_AUTHORIZATION");
    protected static string? Preview(WorkEvidenceRow? e) => e?.PreviewStorageKey ?? e?.StorageKey;
}
[Route("api/v1/intelligence")]
public class ContractIntelligenceController(InfraDb context, AuditService recorder, IHttpClientFactory clients) : IntelligenceOps(context, recorder)
{
    async Task<ProjectContractsRow> Find(string id) => await db.ProjectContracts.FindAsync(id) ?? throw new ApiFailure("Contract not found: " + id, 404);
    async Task<ContractRequirementsRow> Requirement(string id) => await db.ContractRequirements.FindAsync(id) ?? throw new ApiFailure("Requirement not found: " + id, 404);
    async Task<ContractRequirementEvidenceRow> Mapping(string id) => await db.ContractRequirementEvidence.FindAsync(id) ?? throw new ApiFailure("Requirement evidence record not found: " + id, 404);
    async Task<object> Contract(ProjectContractsRow c)
    {
        var reqs = db.ContractRequirements.Where(r => r.ContractId == c.Id);
        var totalRequirements = await reqs.CountAsync();
        var verifiedRequirements = await Verified(c.ProjectId);
        return new
        {
            c.Id,
            c.ContractCode,
            c.ProjectId,
            (await Project(c.ProjectId)).ProjectName,
            c.Title,
            c.ContractorId,
            contractorName = (await db.Vendors.FindAsync(c.ContractorId))?.CompanyName ?? "Unassigned",
            c.ContractType,
            c.TotalValue,
            c.Status,
            c.VersionNumber,
            c.StartDate,
            c.EndDate,
            c.Description,
            totalRequirements,
            approvedRequirements = await reqs.CountAsync(r => r.ApprovalStatus == "APPROVED"),
            verifiedRequirements,
            compliancePercentage = Ratio(verifiedRequirements, totalRequirements),
            c.CreatedAt
        };
    }
    async Task<object> Spec(ContractRequirementsRow r) => new { r.Id, r.RequirementCode, r.ContractId, (await Find(r.ContractId)).ContractCode, r.ProjectId, (await Project(r.ProjectId)).ProjectName, r.WorkPackage, r.WorkZoneId, workZoneName = (await db.WorkZones.FindAsync(r.WorkZoneId))?.ZoneName ?? "All Zones", r.Title, r.Description, r.Category, r.AcceptanceCriteria, r.MeasurementUnit, r.RequiredValue, r.PermittedTolerance, r.Mandatory, r.RequiresHumanInspection, r.RequiresPhysicalMeasurement, r.VerificationMethod, r.ApprovalStatus, approvedById = r.ApprovedBy, approvedByName = (await db.Users.FindAsync(r.ApprovedBy))?.FullName, r.ApprovedAt, r.ApprovalNotes, linkedEvidenceCount = await db.ContractRequirementEvidence.CountAsync(e => e.RequirementId == r.Id), r.CreatedAt };
    async Task<object> Evidence(ContractRequirementEvidenceRow e)
    {
        var r = await Requirement(e.RequirementId);
        var file = await db.WorkEvidence.FindAsync(e.EvidenceId);
        return new
        {
            e.Id,
            e.RequirementId,
            r.RequirementCode,
            requirementTitle = r.Title,
            e.EvidenceId,
            evidenceCode = file?.EvidenceCode,
            evidenceThumbnailUrl = Preview(file),
            e.AssignmentId,
            assignmentCode = (await db.WorkAssignments.FindAsync(e.AssignmentId))?.AssignmentCode,
            e.Status,
            e.MeasuredValue,
            e.MeasurementUnit,
            e.PhysicalMeasurementTool,
            e.MeasurementNotes,
            measuredById = e.MeasuredBy,
            measuredByName = (await db.Users.FindAsync(e.MeasuredBy))?.FullName,
            e.MeasuredAt,
            e.WaiverReason,
            waivedById = e.WaivedBy,
            waivedByName = (await db.Users.FindAsync(e.WaivedBy))?.FullName,
            e.VerifiedAt,
            e.CreatedAt
        };
    }
    [HttpPost("contracts"), Authorize("CONTRACT_MANAGE")]
    public async Task<IActionResult> Create(CreateContractRequest x)
    {
        var p = await Project(x.ProjectId);
        var c = new ProjectContractsRow { Id = NewId(), ProjectId = p.Id, ContractCode = string.IsNullOrWhiteSpace(x.ContractCode) ? $"CNT-{DateTime.Now.Year}-{await Seq("CNT"):D4}" : x.ContractCode, Title = x.Title, ContractorId = (await db.Vendors.FindAsync(x.ContractorId))?.Id, ContractType = x.ContractType ?? "CIVIL_INFRASTRUCTURE", TotalValue = x.TotalValue ?? 0, Status = "ACTIVE", VersionNumber = 1, UploadedBy = Actor, StartDate = x.StartDate, EndDate = x.EndDate, Description = x.Description, CreatedAt = Now, UpdatedAt = Now };
        db.Add(c);
        await Save("CONTRACT_CREATED", "PROJECT_CONTRACT", c.Id, "Created project contract: " + c.ContractCode, "Initial creation");
        return StatusCode(201, Envelope.Ok(await Contract(c), "Contract registered successfully"));
    }
    [HttpGet("contracts/{id}"), Authorize("CONTRACT_VIEW")]
    public async Task<Envelope> Get(string id) => Envelope.Ok(await Contract(await Find(id)), "Contract details retrieved");
    [HttpGet("contracts"), Authorize("CONTRACT_VIEW")]
    public Task<Envelope> List(string? projectId, string? status, int page = 0, int size = 15)
    {
        var q = db.ProjectContracts.AsQueryable();
        if (!string.IsNullOrWhiteSpace(projectId))
            q = q.Where(c => c.ProjectId == projectId);
        else if (status != null)
            q = q.Where(c => c.Status == status);
        return Pages.Map(q, page, size, Contract, "Contracts listed");
    }
    async Task<ContractRequirementsRow> Draft(ProjectContractsRow c, CreateRequirementRequest x)
    {
        var r = new ContractRequirementsRow { Id = NewId(), RequirementCode = $"REQ-{DateTime.Now.Year}-{await Seq("REQ"):D5}", ContractId = c.Id, ProjectId = c.ProjectId, WorkPackage = x.WorkPackage, WorkZoneId = (await db.WorkZones.FindAsync(x.WorkZoneId))?.Id, Title = x.Title, Description = x.Description, Category = x.Category ?? "SPECIFICATION", AcceptanceCriteria = x.AcceptanceCriteria, MeasurementUnit = x.MeasurementUnit, RequiredValue = x.RequiredValue, PermittedTolerance = x.PermittedTolerance, Mandatory = x.Mandatory ?? true, RequiresHumanInspection = x.RequiresHumanInspection ?? true, RequiresPhysicalMeasurement = x.RequiresPhysicalMeasurement ?? false, VerificationMethod = x.VerificationMethod ?? "PHOTO_EVIDENCE", ApprovalStatus = "DRAFT", CreatedAt = Now, UpdatedAt = Now };
        db.Add(r);
        return r;
    }
    [HttpPost("contracts/{id}/documents"), Authorize("CONTRACT_MANAGE")]
    public async Task<Envelope> Upload(string id, [FromForm] IFormFile? file, [FromForm] string? textSpecification)
    {
        var c = await Find(id);
        if(file?.Length>ParsedTerms.Limit)throw new ApiFailure("Maximum 512 KiB.",422);
        var name = "contract_specs.txt";
        byte[] data;
        if (file?.Length > 0)
        {
            using var stream = new MemoryStream();
            await file.CopyToAsync(stream);
            data = stream.ToArray();
            name = file.FileName;
        }
        else if (!string.IsNullOrWhiteSpace(textSpecification))
            data = System.Text.Encoding.UTF8.GetBytes(textSpecification);
        else
            throw new ApiFailure("Either document file or text specification must be uploaded");
        var extension = Path.GetExtension(name).ToLowerInvariant();
        var d = new ContractDocumentsRow { Id = NewId(), ContractId = c.Id, FileName = name, FileType = extension switch { ".pdf" => "PDF", ".docx" or ".doc" => "DOCX", ".xlsx" or ".xls" => "XLSX", _ => "TXT" }, FileSizeBytes = data.LongLength, DocumentContent = data, StoragePath = $"sql/contracts/{c.Id}/{Path.GetFileName(name)}", Sha256Hash = Convert.ToHexStringLower(SHA256.HashData(data)), ExtractionStatus = "COMPLETED", Version = 1, UploadedAt = Now, UploadedBy = Actor };
        if(data.Length>ParsedTerms.Limit)throw new ApiFailure("Use a file up to 512 KiB.",422);
        if(await db.Terms.IgnoreQueryFilters().AnyAsync(t=>db.ContractDocuments.Any(doc=>doc.Id==t.DocumentId&&doc.ContractId==c.Id)))
            throw new ApiFailure("Upload a successor through the signed source register.",409);
        // Legacy drafts cannot activate or modify a controlled agreement.
        var parsed=await ParsedTerms.Extract(clients,data,Path.GetFileName(name),1,HttpContext.TraceIdentifier);
        await using var tx=await db.Database.BeginTransactionAsync();
        d.ExtractionStatus=parsed.Status;d.ExtractedRequirementsCount=parsed.Requirements.Length;
        db.Add(d);
        foreach(var row in parsed.Requirements)
            await Draft(c,new(row.Title,null,row.Title,row.Description,row.Category,row.Description,row.MeasurementUnit,
                row.RequiredValue,row.PermittedTolerance,true,true,row.VerificationMethod=="PHYSICAL_MEASUREMENT",row.VerificationMethod));
        await Save("CONTRACT_DOCUMENT_EXTRACTED","CONTRACT_DOCUMENT",d.Id,$"Proposed {parsed.Requirements.Length} requirements","Review required");
        await tx.CommitAsync();
        return Envelope.Ok(await Contract(c),parsed.Requirements.Length==0?ParsedTerms.Unmatched:"Drafts only. Publish through agreement review.");
    }
    [HttpPost("contracts/{id}/requirements"), Authorize("CONTRACT_MANAGE")]
    public async Task<IActionResult> CreateRequirement(string id, CreateRequirementRequest x)
    {
        var r = await Draft(await Find(id), x);
        await Save("REQUIREMENT_CREATED", "CONTRACT_REQUIREMENT", r.Id, "Created requirement: " + r.RequirementCode, "Manual creation");
        return StatusCode(201, Envelope.Ok(await Spec(r), "Contract requirement created"));
    }
    [HttpGet("contracts/{id}/requirements"), Authorize("CONTRACT_VIEW")]
    public async Task<Envelope> ForContract(string id)
    {
        List<object> result = [];
        foreach (var r in await db.ContractRequirements.Where(r => r.ContractId == id).ToListAsync())
            result.Add(await Spec(r));
        return Envelope.Ok(result, "Contract requirements retrieved");
    }
    [HttpGet("projects/{projectId}/requirements"), HttpGet("requirements"), Authorize("CONTRACT_VIEW")]
    public Task<Envelope> Requirements([FromRoute] string? projectId, [FromQuery(Name = "projectId")] string? query, string? category, string? status, int page = 0, int size = 20)
    {
        projectId ??= query;
        return Pages.Map(db.ContractRequirements.Where(r => (projectId == null || r.ProjectId == projectId) && (category == null || r.Category == category) && (status == null || r.ApprovalStatus == status)), page, size, Spec, "Project requirements retrieved");
    }
    [HttpPatch("requirements/{id}/approve"), HttpPatch("requirements/{id}/reject"), Authorize("CONTRACT_MANAGE")]
    public async Task<Envelope> Review(string id, string? notes, string? reason)
    {
        bool accept = Request.Path.Value!.EndsWith("/approve", StringComparison.OrdinalIgnoreCase);
        var r = await Requirement(id);
        if(accept)throw new ApiFailure("Use independent, source-linked agreement confirmation.",422);
        r.ApprovalStatus = accept ? "APPROVED" : "REJECTED";
        r.ApprovedBy = Actor;
        r.ApprovedAt = r.UpdatedAt = Now;
        r.ApprovalNotes = accept ? notes ?? "Approved for project work package by Project Manager" : "REJECTED: " + (reason ?? "Not applicable to scope");
        await Save("REQUIREMENT_" + r.ApprovalStatus, "CONTRACT_REQUIREMENT", r.Id, (accept ? "Approved" : "Rejected") + " requirement: " + r.RequirementCode, accept ? notes : reason);
        return Envelope.Ok(await Spec(r), accept ? "Requirement approved for active project verification" : "Requirement marked as rejected");
    }
    [HttpGet("requirements/{requirementId}/evidence"), Authorize("CONTRACT_VIEW")]
    public async Task<Envelope> EvidenceList(string requirementId)
    {
        List<object> result = [];
        foreach (var e in await db.ContractRequirementEvidence.Where(e => e.RequirementId == requirementId).ToListAsync())
            result.Add(await Evidence(e));
        return Envelope.Ok(result, "Evidence mappings retrieved");
    }
    [HttpPost("requirements/evidence/{id}/measurement"), Authorize("REVIEW_EVIDENCE")]
    public async Task<Envelope> Measure(string id, ContractMeasurementRequest x)
    {
        var e = await Mapping(id);
        var r = await Requirement(e.RequirementId);
        e.MeasuredValue = x.MeasuredValue;
        e.MeasurementUnit = x.MeasurementUnit ?? r.MeasurementUnit;
        e.PhysicalMeasurementTool = x.PhysicalMeasurementTool;
        e.MeasurementNotes = x.MeasurementNotes;
        e.MeasuredBy = Actor;
        e.MeasuredAt = e.VerifiedAt = e.UpdatedAt = Now;
        e.Status = "VERIFIED";
        await Save("PHYSICAL_MEASUREMENT_RECORDED", "CONTRACT_REQUIREMENT_EVIDENCE", id, $"Recorded measurement {x.MeasuredValue} for requirement {r.RequirementCode}", x.PhysicalMeasurementTool);
        return Envelope.Ok(await Evidence(e), "Physical measurement recorded and verified");
    }
    [HttpPost("requirements/evidence/{id}/waive"), Authorize("CONTRACT_MANAGE")]
    public Task<Envelope> Waive(string id, WaiverRequest x) =>
        throw new ApiFailure("Source-backed amendment and independent review required. Waiver unavailable.",422);
    [HttpGet("projects/{projectId}/compliance"), HttpGet("contracts/summary"), Authorize("CONTRACT_VIEW")]
    public async Task<Envelope> Summary([FromRoute] string? projectId, [FromQuery(Name = "projectId")] string? query)
    {
        var p = await Pick(projectId ?? query);
        var id = p?.Id ?? projectId ?? query ?? "none";
        var reqs = await db.ContractRequirements.Where(r => r.ProjectId == id).ToListAsync();
        var evidence = await Mappings(id).Select(e => e.Status).ToListAsync();
        var verified = await Verified(id);
        return Envelope.Ok(new
        {
            projectId = id,
            projectName = p?.ProjectName ?? "No Project Available",
            totalContracts = await db.ProjectContracts.CountAsync(c => c.ProjectId == id),
            totalRequirements = reqs.Count,
            approvedRequirements = reqs.Count(r => r.ApprovalStatus == "APPROVED"),
            draftRequirements = reqs.Count(r => r.ApprovalStatus == "DRAFT"),
            verifiedEvidenceRequirements = verified,
            pendingEvidenceRequirements = evidence.Count(s => s == "EVIDENCE_PENDING"),
            nonCompliantRequirements = evidence.Count(s => s == "NON_COMPLIANT"),
            physicalMeasurementRequiredCount = reqs.Count(r => r.RequiresPhysicalMeasurement),
            overallCompliancePercentage = reqs.Count > 0 ? Ratio(verified, evidence.Count) : 0,
            requirementsByCategory = Counts(reqs.Select(r => r.Category)),
            statusBreakdown = Counts(reqs.Select(r => r.ApprovalStatus))
        }, "Project contract compliance summary retrieved");
    }
}