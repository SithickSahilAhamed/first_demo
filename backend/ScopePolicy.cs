using Microsoft.EntityFrameworkCore;
using System.Security.Claims;

public static class ScopePolicy
{
    public const string Lost = "Your delegation is no longer valid. Ask the organisation officer to reassign this task.";
    public static IQueryable<AccessGrant> Live(InfraDb db,DateTimeOffset now) =>
        db.Grants.Where(g=>g.Status=="ACTIVE" && g.ValidFrom<=now && now<g.ValidTo &&
            db.Parties.Any(p=>p.Id==g.PartyId && p.Active) &&
            db.Users.Any(u=>u.Id==g.UserId && u.Status=="ACTIVE" && u.Role==g.Role));

    public static async Task<string[]> PermissionsFor(InfraDb db,UsersRow u)
    {
        if(Bootstrap.Demo) return ["SITE_WORKSPACE"];
        if(await Live(db,DateTimeOffset.UtcNow).AnyAsync(g=>g.UserId==u.Id && g.AuditOnly)) return ["VIEW_AUDIT_TRAIL"];
        var actions=await Live(db,DateTimeOffset.UtcNow).Where(g=>g.UserId==u.Id).Select(g=>g.Action).Distinct().ToListAsync();
        if(actions.Count==0) return [];
        var permissions=Permissions.ByRole[u.Role].Where(p=>p switch{
            "MANAGE_USERS"=>actions.Contains("ADMIN"),
            "REVIEW_EVIDENCE" or "APPROVE_QUALITY_REVIEW"=>actions.Contains("REVIEW"),
            "SUBMIT_EVIDENCE"=>actions.Contains("SUBMIT"),
            "AUTHORIZE_PAYMENTS" or "REVIEW_PAYMENT_REQUEST"=>actions.Contains("FINANCE"),
            _=>actions.Any(a=>a!="ADMIN")
        }).ToList();
        if(actions.Contains("MANAGE")) permissions.Add("MANAGE_DELEGATIONS");
        if(actions.Contains("REVIEW") || actions.Contains("SUBMIT")) permissions.Add("EVIDENCE_ACCESS");
        return permissions.ToArray();
    }

    public static async Task Resolve(InfraDb db, ClaimsPrincipal user,string? action=null)
    {
        var actor=user.FindFirstValue(ClaimTypes.NameIdentifier)!;
        var now=DateTimeOffset.UtcNow;
        var rows=await (from g in Live(db,now) join p in db.Parties on g.PartyId equals p.Id
            where g.UserId==actor && g.ProjectId!=null && (action==null || action==g.Action)
            select new {g.Id,g.AuditOnly,g.Duty,g.PartyId,g.ProjectId,g.Revision,p.VendorId,g.ValidTo}).ToListAsync();
        if(rows.Any(x=>x.AuditOnly)) rows=rows.Where(x=>x.AuditOnly).ToList();
        if(rows.Select(x=>x.PartyId).Distinct().Count()!=1) throw new ApiFailure(Lost,403);
        db.Actor=actor;
        db.PartyKey=rows[0].PartyId;
        db.VendorKey=rows[0].VendorId;
        db.ProjectKeys=rows.Select(x=>x.ProjectId!).Distinct().ToArray();
        if(db.VendorKey!=null)
        {
            if(!await db.Vendors.AnyAsync(v=>v.Id==db.VendorKey && v.UserId==actor && v.Status=="ACTIVE"))
                throw new ApiFailure(Lost,403);
            db.ProjectKeys=await db.ProjectVendors.Where(x=>db.ProjectKeys.Contains(x.ProjectId) &&
                x.VendorId==db.VendorKey && x.AssociationStatus=="ACTIVE").Select(x=>x.ProjectId).Distinct().ToArrayAsync();
        }
        if(db.ProjectKeys.Length==0) throw new ApiFailure(Lost,403);
        var finance=rows.Where(x=>!x.AuditOnly&&x.VendorId==null&&x.Duty is "MANAGER" or "SPONSOR")
            .Select(x=>x.ProjectId!).Distinct().ToArray();
        db.PrivateFunding=await db.Programmes.IgnoreQueryFilters().Where(p=>db.ProjectKeys.Contains(p.ProjectId)&&
            (p.AuthorityId!=db.PartyKey||!finance.Contains(p.ProjectId))).Select(p=>p.ProjectId).ToArrayAsync();
        db.ScopeDigest=IdentityService.Hash(string.Join("|",rows.Where(x=>db.ProjectKeys.Contains(x.ProjectId))
            .OrderBy(x=>x.Id).Select(x=>$"{x.Id}:{x.Revision}:{x.PartyId}:{x.ProjectId}:{x.VendorId}:{x.Duty}"))+string.Join(",",db.PrivateFunding.Order()));
        db.Scoped=true;
    }
}
