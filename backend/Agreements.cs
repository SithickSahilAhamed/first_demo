using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;

public abstract class CommercialOps(InfraDb context, AuditService recorder) : Operations(context, recorder)
{
    protected async Task<long> Number(string key)
    {
        var sql = key switch
        {
            "AGR" => "SELECT NEXT VALUE FOR agreement_seq AS [Value]",
            "MLS" => "SELECT NEXT VALUE FOR milestone_seq AS [Value]",
            "REQ" => "SELECT NEXT VALUE FOR payment_request_seq AS [Value]",
            "PAY" => "SELECT NEXT VALUE FOR payment_auth_seq AS [Value]",
            "TXN" => "SELECT NEXT VALUE FOR financial_txn_seq AS [Value]",
            _ => throw new ArgumentException(nameof(key))
        };
        return (await db.Database.SqlQueryRaw<long>(sql).ToListAsync()).Single();
    }
    protected Task<bool> Active(string project, string vendor) => db.ProjectVendors.AnyAsync(a => a.ProjectId == project && a.VendorId == vendor && a.AssociationStatus == "ACTIVE");
    protected async Task<VendorAgreementsRow> Agreement(string id) => await db.VendorAgreements.FindAsync(id) ?? throw new ApiFailure("Agreement not found with id: " + id, 404);
    protected async Task<ProjectMilestonesRow> Milestone(string id) => await db.ProjectMilestones.FindAsync(id) ?? throw new ApiFailure("Milestone not found with id: " + id, 404);
    protected async Task<ProjectsRow> Project(string id) => await db.Projects.FindAsync(id) ?? throw new ApiFailure("Project not found with id: " + id, 404);
    protected async Task<VendorsRow> Vendor(string id) => await db.Vendors.FindAsync(id) ?? throw new ApiFailure("Vendor not found with id: " + id, 404);
    protected Task<decimal> Authorized(string id) => db.PaymentAuthorizations.Where(p => p.MilestoneId == id && (p.Status == "AUTHORIZED" || p.Status == "PROCESSING" || p.Status == "SETTLED_SIMULATED")).SumAsync(p => p.AuthorizedAmount);
    protected Task<decimal> Settled(string id) => db.PaymentAuthorizations.Where(p => p.MilestoneId == id && p.Status == "SETTLED_SIMULATED").SumAsync(p => p.AuthorizedAmount);
    protected static decimal Rounded(decimal amount) => Math.Round(amount, 2, MidpointRounding.AwayFromZero);
}
[Route("api/v1/vendor-agreements")]
public class VendorAgreementController(InfraDb context, AuditService recorder) : CommercialOps(context, recorder)
{
    IQueryable<object> View(IQueryable<VendorAgreementsRow> query) => query.Select(a => new { a.Id, a.AgreementCode, a.ProjectId, projectName = db.Projects.Where(p => p.Id == a.ProjectId).Select(p => p.ProjectName).FirstOrDefault(), a.VendorId, vendorCode = db.Vendors.Where(v => v.Id == a.VendorId).Select(v => v.VendorCode).FirstOrDefault(), vendorName = db.Vendors.Where(v => v.Id == a.VendorId).Select(v => v.CompanyName).FirstOrDefault(), a.ContractReference, a.ContractValue, a.Currency, a.PaymentTerms, a.RetentionPercentage, a.TaxPercentage, a.StartDate, a.EndDate, a.Status, a.CurrentVersion, a.SupportingDocumentUrl, createdById = a.CreatedBy, createdByName = db.Users.Where(u => u.Id == a.CreatedBy).Select(u => u.FullName).FirstOrDefault(), a.CreatedAt, a.UpdatedAt });
    async Task<object> AgreementView(string id) => await View(db.VendorAgreements.Where(a => a.Id == id)).SingleOrDefaultAsync() ?? throw new ApiFailure("Agreement not found with id: " + id, 404);
    void Version(VendorAgreementsRow a, string reason, UpdateAgreementRequest? x = null)
    {
        var snapshot = System.Text.Json.JsonSerializer.Serialize(new
        {
            contractValue = a.ContractValue,
            currency = a.Currency,
            retentionPercentage = a.RetentionPercentage,
            taxPercentage = a.TaxPercentage,
            paymentTerms = a.PaymentTerms ?? ""
        });
        db.Add(new VendorAgreementVersionsRow { Id = NewId(), AgreementId = a.Id, VersionNumber = a.CurrentVersion, ContractValue = x?.ContractValue ?? a.ContractValue, Currency = a.Currency, PaymentTerms = x == null ? a.PaymentTerms : x.PaymentTerms, RetentionPercentage = x == null ? a.RetentionPercentage : x.RetentionPercentage ?? 0, TaxPercentage = x == null ? a.TaxPercentage : x.TaxPercentage ?? 0, CommercialTermsSnapshot = snapshot, ChangeReason = reason, ChangedBy = Actor, ApprovedBy = Actor, CreatedAt = DateTimeOffset.UtcNow });
    }
    [HttpPost, Authorize("MANAGE_AGREEMENTS")]
    public async Task<IActionResult> Create(CreateAgreementRequest x)
    {
        var p = await Project(x.ProjectId);
        var v = await Vendor(x.VendorId);
        if (!await Active(p.Id, v.Id))
            throw new ApiFailure($"Vendor {v.CompanyName} is not actively associated with project {p.ProjectName}");
        if (x.StartDate > x.EndDate)
            throw new ApiFailure("Contract start date cannot be after end date");
        var a = new VendorAgreementsRow { Id = NewId(), AgreementCode = $"AGR-{await Number("AGR"):D4}", ProjectId = p.Id, VendorId = v.Id, ContractReference = x.ContractReference, ContractValue = x.ContractValue!.Value, Currency = x.Currency ?? "USD", PaymentTerms = x.PaymentTerms, RetentionPercentage = x.RetentionPercentage ?? 0, TaxPercentage = x.TaxPercentage ?? 0, StartDate = x.StartDate!.Value, EndDate = x.EndDate!.Value, Status = "ACTIVE", CurrentVersion = 1, SupportingDocumentUrl = x.SupportingDocumentUrl, CreatedBy = Actor, CreatedAt = DateTimeOffset.UtcNow, UpdatedAt = DateTimeOffset.UtcNow };
        db.Add(a);
        Version(a, "Initial Commercial Agreement Creation");
        await Save("AGREEMENT_CREATED", "VENDOR_AGREEMENT", a.Id, $"Created commercial agreement {a.AgreementCode} for vendor {v.CompanyName}", $"Contract value: {a.Currency} {a.ContractValue}");
        return StatusCode(201, Envelope.Ok(await AgreementView(a.Id), "Commercial agreement created successfully"));
    }
    [HttpPut("{agreementId}"), Authorize("MANAGE_AGREEMENTS")]
    public async Task<Envelope> Update(string agreementId, UpdateAgreementRequest x)
    {
        var a = await Agreement(agreementId);
        if(await db.Terms.IgnoreQueryFilters().AnyAsync(t=>t.AgreementId==a.Id))
            throw new ApiFailure("Create a linked source revision through agreement review.",409);
        if (a.Status is "TERMINATED" or "EXPIRED")
            throw new ApiFailure("Cannot modify an agreement with status: " + a.Status);
        var retention = x.RetentionPercentage ?? 0;
        var tax = x.TaxPercentage ?? 0;
        if (a.ContractValue != x.ContractValue || a.RetentionPercentage != retention || a.TaxPercentage != tax || x.PaymentTerms != null && x.PaymentTerms != a.PaymentTerms)
        {
            a.CurrentVersion++;
            Version(a, x.ChangeReason, x);
        }
        a.ContractReference = x.ContractReference;
        a.ContractValue = x.ContractValue!.Value;
        a.PaymentTerms = x.PaymentTerms ?? a.PaymentTerms;
        a.RetentionPercentage = retention;
        a.TaxPercentage = tax;
        a.StartDate = x.StartDate ?? a.StartDate;
        a.EndDate = x.EndDate ?? a.EndDate;
        a.Status = x.Status ?? a.Status;
        a.SupportingDocumentUrl = x.SupportingDocumentUrl ?? a.SupportingDocumentUrl;
        a.UpdatedAt = DateTimeOffset.UtcNow;
        await Save("AGREEMENT_MODIFIED", "VENDOR_AGREEMENT", a.Id, $"Updated commercial agreement {a.AgreementCode} to version {a.CurrentVersion}", x.ChangeReason);
        return Envelope.Ok(await AgreementView(a.Id), "Commercial agreement updated successfully");
    }
    [HttpGet("{agreementId}"), Authorize("VIEW_AGREEMENTS")]
    public async Task<Envelope> Get(string agreementId) => Envelope.Ok(await AgreementView(agreementId), "Agreement retrieved successfully");
    [HttpGet, Authorize("VIEW_AGREEMENTS")]
    public async Task<Envelope> List(int page = 0, int size = 20, string sort = "createdAt,desc") => (await Pages.Of(View(db.VendorAgreements.Sort(sort)), page, size)) with { Message = "Agreements retrieved successfully" };
    [HttpGet("{agreementId}/versions"), Authorize("VIEW_AGREEMENTS")]
    public async Task<Envelope> Versions(string agreementId) => Envelope.Ok(await db.VendorAgreementVersions.Where(v => v.AgreementId == agreementId).OrderByDescending(v => v.VersionNumber).Select(v => new { v.Id, v.AgreementId, v.VersionNumber, v.ContractValue, v.Currency, v.PaymentTerms, v.RetentionPercentage, v.TaxPercentage, v.CommercialTermsSnapshot, v.ChangeReason, changedById = v.ChangedBy, changedByName = db.Users.Where(u => u.Id == v.ChangedBy).Select(u => u.FullName).FirstOrDefault(), approvedById = v.ApprovedBy, approvedByName = db.Users.Where(u => u.Id == v.ApprovedBy).Select(u => u.FullName).FirstOrDefault(), v.CreatedAt }).ToListAsync(), "Agreement version history retrieved successfully");
}
