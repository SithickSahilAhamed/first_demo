using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;
using System.Security.Claims;

public record ChainReport(string ChainScope, string Status, int TotalEventsChecked, int ValidEventsCount, int InvalidEventsCount, string? LastVerifiedEventCode, string? LastVerifiedEventHash, DateTime VerifiedAt, List<string> Violations);
public sealed class AuditService(InfraDb db,IHttpContextAccessor http)
{
    static readonly string Genesis = new('0', 64);


    // Keep the original first-match order, including AUTH in authorization events.
    public static string DeduceCategory(string? eventType)
    {
        var upper = eventType?.ToUpperInvariant() ?? "";
        bool ContainsAny(params string[] words) => words.Any(upper.Contains);
        if (ContainsAny("LOGIN", "AUTH", "USER")) return "AUTHENTICATION";
        if (ContainsAny("PROJECT")) return "PROJECT_MANAGEMENT";
        if (ContainsAny("VENDOR", "AGREEMENT")) return "VENDOR_MANAGEMENT";
        if (ContainsAny("ASSIGNMENT", "ZONE", "ALLOCATION")) return "WORK_ALLOCATION";
        if (ContainsAny("EVIDENCE", "AI_")) return "EVIDENCE_AI";
        if (ContainsAny("INSPECTION", "REVIEW", "CORRECTIVE", "MEASUREMENT")) return "HUMAN_REVIEW";
        if (ContainsAny("PAYMENT", "MILESTONE", "INVOICE", "FINANCIAL")) return "FINANCIAL_WORKFLOW";
        return "SYSTEM";
    }

    public static string Hash(AuditEventsRow a) => IdentityService.Hash(string.Join("|", string.IsNullOrWhiteSpace(a.PreviousHash) ? Genesis : a.PreviousHash, a.EventCode, a.EventType, a.EntityType, a.EntityId, a.ActorId ?? "SYSTEM", a.Outcome ?? "SUCCESS", a.CreatedAt?.ToUnixTimeMilliseconds() ?? 0, a.EventPayload));
    static bool Equal(string? a, string? b) => string.Equals(a, b, StringComparison.OrdinalIgnoreCase);
    public async Task Record(UsersRow? actor, AuditEventsRow e, bool rich = true)
    {
        await using var tx = db.Database.CurrentTransaction==null ? await db.Database.BeginTransactionAsync() : null;
        var context=http.HttpContext;
        var grant=context?.Items["mandate"] as AccessGrant;
        if(actor==null&&(context!=null||db.Scoped))throw new InvalidOperationException();
        if(grant==null && db.Scoped&&actor!=null){
            var candidates=await ScopePolicy.Live(db,DateTimeOffset.UtcNow)
                .Where(g=>g.UserId==actor.Id && db.ProjectKeys.Contains(g.ProjectId!) && (e.ProjectId==null || g.ProjectId==e.ProjectId))
                .Take(2).ToListAsync();
            if(candidates.Count==1) grant=candidates[0];
        }
        e.ProjectId??=grant?.ProjectId;
        e.VendorId??=db.VendorKey;
        e.CorrelationId=context?.TraceIdentifier??Guid.NewGuid().ToString();
        var op=context?.Items["operation"] as string??Guid.NewGuid().ToString();
        var change=db.ChangeTracker.Entries().FirstOrDefault(x=>x.Metadata.FindProperty("Id")!=null && Equals(x.Property("Id").CurrentValue,e.EntityId));
        if(change!=null && change.Metadata.FindProperty("ProjectId")!=null)
            e.ProjectId=change.Property("ProjectId").CurrentValue as string??e.ProjectId;
        if(change!=null && change.Metadata.FindProperty("VendorId")!=null)
            e.VendorId=change.Property("VendorId").CurrentValue as string??e.VendorId;
        if(context!=null) context.Items["recorded"]=true;
        e.EventPayload=System.Text.Json.JsonSerializer.Serialize(new{version=2,operation=op,party=grant?.PartyId??db.PartyKey,
            grant=grant?.Id,grantRevision=grant?.Revision,e.ProjectId,e.VendorId,e.CorrelationId,e.BeforeState,e.AfterState,
            reason=IdentityService.Hash(e.Reason??e.Summary),digest=context?.Items["binding"] as string});
        var head = await db.AuditChainHeads.FromSqlRaw("SELECT * FROM audit_chain_heads WITH (UPDLOCK,HOLDLOCK) WHERE chain_scope='GLOBAL'").SingleAsync();
        e.Id = Guid.NewGuid().ToString();
        e.ActorId = actor?.Id;
        if (rich&&actor!=null)
        {
            e.ActorRole = actor.Role;
            e.ActorName = actor.FullName;
        }
        e.ChainScope = "GLOBAL";
        e.SequenceNumber = ++head.LastSequence;
        e.PreviousHash = head.LastEventHash;
        // The GLOBAL head is locked in this transaction, including across API restarts.
        e.EventCode = "AUD-" + checked(1000L + head.LastSequence);
        e.CreatedAt = DateTimeOffset.UtcNow;
        e.Action ??= e.EventType;
        e.Outcome ??= "SUCCESS";
        e.EventHash = Hash(e);
        head.LastEventHash = e.EventHash;
        head.UpdatedAt = e.CreatedAt;
        db.AuditEvents.Add(e);
        await db.SaveChangesAsync();
        if(tx!=null) await tx.CommitAsync();
    }
    public static async Task<ChainReport> Verify(InfraDb db, string scope)
    {
        if (string.IsNullOrWhiteSpace(scope))
            scope = "GLOBAL";
        var time = DateTime.UtcNow;
        await using var check=db.Database.CurrentTransaction==null?await db.Database.BeginTransactionAsync():null;
        var head=await db.AuditChainHeads.FromSqlInterpolated($"SELECT * FROM audit_chain_heads WITH (HOLDLOCK) WHERE chain_scope={scope}").SingleOrDefaultAsync();
        var rows = await db.AuditEvents.IgnoreQueryFilters().AsNoTracking().Where(e => e.ChainScope == scope).OrderBy(e => e.SequenceNumber).ToListAsync();
        int invalid = 0;
        List<string> violations = [];
        for (int i = 0; i < rows.Count; i++)
        {
            var c = rows[i];
            if (i > 0)
            {
                var p = rows[i - 1];
                if (p.SequenceNumber == null || c.SequenceNumber != p.SequenceNumber + 1)
                    violations.Add($"Sequence discontinuity between event {p.EventCode} (seq {p.SequenceNumber}) and event {c.EventCode} (seq {c.SequenceNumber})");
                if (!Equal(p.EventHash, c.PreviousHash))
                    violations.Add($"Broken chain link at index {i}: expected previousHash={p.EventHash} from event {p.EventCode}, found={c.PreviousHash} (event={c.EventCode})");
            }
            else if (c.SequenceNumber == 1 && !Equal(Genesis, c.PreviousHash))
                violations.Add($"Broken genesis link at event {c.EventCode}: expected {Genesis}, found {c.PreviousHash}");
            var hash = Hash(c);
            if (!Equal(hash, c.EventHash))
            {
                invalid++;
                violations.Add($"Tampered event content detected at event={c.Id} (code={c.EventCode}): calculated hash={hash}, recorded hash={c.EventHash}");
            }
        }
        if(head==null || head.LastSequence!=rows.Count || !Equal(head.LastEventHash,rows.LastOrDefault()?.EventHash??Genesis))
            violations.Add("Chain head mismatch");
        if(check!=null)await check.CommitAsync();
        if(db.Scoped){
            var count=await db.AuditEvents.CountAsync(e=>e.ChainScope==scope);
            var ok=violations.Count==0;
            return new(scope,ok?"VALID":"INVALID",count,ok?count:0,ok?0:invalid,null,null,time,ok?[]:["Integrity check failed. Contact the records officer."]);
        }
        return new(scope, invalid > 0 ? "INVALID" : violations.Count > 0 ? "BROKEN_CHAIN" : "VALID", rows.Count, rows.Count - invalid, invalid, rows.LastOrDefault()?.EventCode, rows.LastOrDefault()?.EventHash, time, violations);
    }
}
public static class Pages
{
    public static async Task<Envelope> Map<T>(IQueryable<T> source, int page, int size, Func<T, Task<object>> map, string message)
    {
        size = size <= 0 ? 20 : Math.Min(size, 2000);
        page = Math.Max(0, page);
        long offset = (long)page * size;
        var totalElements = await source.CountAsync();
        var totalPages = (int)Math.Ceiling((double)totalElements / size);
        List<object> content = [];
        if (offset < totalElements)
        foreach (var row in await source.Skip((int)offset).Take(size).ToListAsync())
            content.Add(await map(row));
        var sort = new
        {
            empty = false,
            sorted = true,
            unsorted = false
        };
        return Envelope.Ok(new
        {
            content,
            pageable = new
            {
                pageNumber = page,
                pageSize = size,
                sort,
                offset,
                paged = true,
                unpaged = false
            },
            last = page + 1 >= totalPages,
            totalPages,
            totalElements,
            size,
            number = page,
            sort,
            first = page == 0,
            numberOfElements = content.Count,
            empty = content.Count == 0
        }, message);
    }
    public static async Task<Envelope> Of<T>(IQueryable<T> query, int page, int size)
    {
        size = size <= 0 ? 20 : Math.Min(size, 2000);
        page = Math.Max(0, page);
        long offset = (long)page * size;
        var totalElements = await query.CountAsync();
        var totalPages = (int)Math.Ceiling((double)totalElements / size);
        var content = offset >= totalElements ? new List<T>() : await query.Skip((int)offset).Take(size).ToListAsync();
        var sort = new
        {
            empty = false,
            sorted = true,
            unsorted = false
        };
        return Envelope.Ok(new
        {
            content,
            pageable = new
            {
                pageNumber = page,
                pageSize = size,
                sort,
                offset,
                paged = true,
                unpaged = false
            },
            last = page + 1 >= totalPages,
            totalPages,
            totalElements,
            size,
            number = page,
            sort,
            first = page == 0,
            numberOfElements = content.Count,
            empty = content.Count == 0
        });
    }
}
[ApiController, Authorize, Route("api/v1")]
public class AuditController(InfraDb db, AuditService audit) : ControllerBase
{
    string Actor => User.FindFirstValue(ClaimTypes.NameIdentifier)!;
    bool Can(string name) => User.HasClaim("permission", name);
    IQueryable<AuditEventsRow> All => db.AuditEvents.AsNoTracking().OrderByDescending(a => a.CreatedAt);
    [HttpGet("audit-events"), Authorize(Policy = "VIEW_AUDIT_TRAIL")]
    public Task<Envelope> Search(string? search, string? category, string? eventType, string? actorId, string? projectId, string? vendorId, string? entityType, string? outcome, DateOnly? startDate, DateOnly? endDate, int page = 0, int size = 20)
    {
        var q = All;
        if (category != null)
            q = q.Where(a => a.EventCategory == category);
        if (!string.IsNullOrWhiteSpace(eventType))
            q = q.Where(a => a.EventType == eventType);
        if (!string.IsNullOrWhiteSpace(actorId))
            q = q.Where(a => a.ActorId == actorId);
        if (!string.IsNullOrWhiteSpace(projectId))
            q = q.Where(a => a.ProjectId == projectId);
        if (!string.IsNullOrWhiteSpace(vendorId))
            q = q.Where(a => a.VendorId == vendorId);
        if (!string.IsNullOrWhiteSpace(entityType))
            q = q.Where(a => a.EntityType == entityType);
        if (outcome != null)
            q = q.Where(a => a.Outcome == outcome);
        if (startDate != null)
        {
            var t = startDate.Value.ToDateTime(TimeOnly.MinValue, DateTimeKind.Utc);
            q = q.Where(a => a.CreatedAt >= t);
        }
        if (endDate != null)
        {
            var t = endDate.Value.AddDays(1).ToDateTime(TimeOnly.MinValue, DateTimeKind.Utc);
            q = q.Where(a => a.CreatedAt <= t);
        }
        if (!string.IsNullOrWhiteSpace(search))
        {
            var p = "%" + search + "%";
            q = q.Where(a => EF.Functions.Like(a.EventCode, p) || EF.Functions.Like(a.Summary, p) || EF.Functions.Like(a.ActorName, p) || EF.Functions.Like(a.EntityReference, p));
        }
        return Pages.Of(q, page, size);
    }
    async Task<AuditEventsRow> Find(string id, string error)
    {
        var matches = await All.Where(a => a.Id == id || a.EventCode == id).Take(2).ToListAsync();
        return matches.Count switch
        {
            0 => throw new ApiFailure(error + id, 404),
            1 => matches[0],
            _ => throw new ApiFailure("Legacy audit code is ambiguous. Use the event ID.", 409)
        };
    }
    [HttpGet("audit-events/{eventId}"), Authorize(Policy = "VIEW_AUDIT_TRAIL")]
    public async Task<Envelope> Detail(string eventId) => Envelope.Ok(await Find(eventId, "Audit event not found: "));
    [HttpGet("audit-events/entity/{entityType}/{entityId}"), Authorize(Policy = "VIEW_AUDIT_TRAIL")]
    public async Task<Envelope> Entity(string entityType, string entityId) => Envelope.Ok(await All.Where(a => a.EntityType == entityType.ToUpper() && a.EntityId == entityId).ToListAsync());
    [HttpGet("audit-events/users/{userId}"), Authorize(Policy = "VIEW_AUDIT_TRAIL")]
    public Task<Envelope> UserLog(string userId, int page = 0, int size = 20) => Pages.Of(All.Where(a => a.ActorId == userId), page, size);
    [HttpGet("projects/{projectId}/activity")]
    public Task<Envelope> Project(string projectId, int page = 0, int size = 20)
    {
        if (!Can("VIEW_PROJECTS") && !Can("VIEW_AUDIT_TRAIL"))
            throw new ApiFailure("Access denied", 403);
        return Pages.Of(All.Where(a => a.ProjectId == projectId), page, size);
    }
    [HttpGet("vendors/{vendorId}/activity")]
    public async Task<Envelope> Vendor(string vendorId, int page = 0, int size = 20)
    {
        if (!Can("VENDOR_VIEW") && !Can("VIEW_AUDIT_TRAIL") || User.IsInRole("VENDOR") && !await db.Vendors.AnyAsync(v => v.Id == vendorId && v.UserId == Actor))
            throw new ApiFailure("Access denied", 403);
        return await Pages.Of(All.Where(a => a.VendorId == vendorId), page, size);
    }
    [HttpGet("audit-events/integrity"), Authorize(Policy = "VIEW_AUDIT_TRAIL")]
    public async Task<Envelope> Integrity(string chainScope = "GLOBAL") => Envelope.Ok(await AuditService.Verify(db, chainScope));
    [HttpGet("audit-events/integrity/{eventId}"), Authorize(Policy = "VIEW_AUDIT_TRAIL")]
    public async Task<Envelope> Check(string eventId)
    {
        var e = await Find(eventId, "Event not found: ");
        return Envelope.Ok(string.Equals(e.EventHash, AuditService.Hash(e), StringComparison.OrdinalIgnoreCase));
    }
    [HttpPost("audit-events/integrity/verify"), Authorize(Policy = "VERIFY_AUDIT_INTEGRITY", Roles = "PLATFORM_ADMIN")]
    public async Task<Envelope> Verify(string chainScope = "GLOBAL")
    {
        var r = await AuditService.Verify(db, chainScope);
        await audit.Record((await db.Users.FindAsync(Actor))!, new()
        {
            EventCategory = "SYSTEM",
            EventType = "AUDIT_CHAIN_VERIFIED",
            Action = "VERIFY_INTEGRITY",
            EntityType = "AUDIT_CHAIN",
            EntityId = chainScope,
            EntityReference = chainScope,
            Outcome = r.Status == "VALID" ? "SUCCESS" : "WARNING",
            Summary = $"Audit chain integrity verified: status={r.Status}, checked={r.TotalEventsChecked}",
            Reason = r.Violations.Count == 0 ? "No violations found" : string.Join("; ", r.Violations),
            SourceModule = "AUDIT_MODULE"
        });
        return Envelope.Ok(r);
    }
}