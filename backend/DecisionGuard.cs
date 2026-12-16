using System.Security.Claims;
using Microsoft.AspNetCore.Mvc;
using Microsoft.AspNetCore.Mvc.Filters;
using Microsoft.EntityFrameworkCore;

// Runs after MVC authorization and binding, before the action reads any entity.
public sealed class DecisionGuard(InfraDb db,AuditService audit) : IAsyncActionFilter
{
    public static AccessGrant Grant(HttpContext c)=>(AccessGrant)c.Items["mandate"]!;
    public static int Revision(HttpContext c)=>(int)c.Items["revision"]!;
    public static string Binding(AccessGrant g,string method,string path,int revision,string digest,string operation) =>
        IdentityService.Hash(System.Text.Json.JsonSerializer.Serialize(new {g.UserId,g.PartyId,g.ProjectId,g.Id,grantRevision=g.Revision,method,path,revision,digest,operation}));
    public static void Record(HttpContext c,AccessGrant g,string kind,string reason) =>
        c.Items["event"]=new GrantEvent{GrantId=g.Id,ActorId=Grant(c).UserId,Revision=g.Revision,
            OperationId=c.Request.Headers["X-Operation-Id"].ToString(),Digest=(string)c.Items["binding"]!,
            Kind=kind,Reason=reason,Reference=c.TraceIdentifier};
    static string RequiredAction(string path,string role) =>
        path.StartsWith("/api/users") ? "ADMIN" :
        path.StartsWith("/api/v1/delegations") ? "MANAGE" :
        path.Contains("/finance/") || path.Contains("/payments/") ? "FINANCE" :
        path.Contains("/evidence/") && path.EndsWith("/review") || path.Contains("/human-reviews/") && !path.EndsWith("/assign") ||
        path.Contains("/measurements/") || path.Contains("/corrective-actions/") && !path.EndsWith("/status") ? "REVIEW" :
        role=="VENDOR" ? "SUBMIT" : role=="FIELD_ENGINEER" ? "REVIEW" : "MANAGE";

    public async Task OnActionExecutionAsync(ActionExecutingContext ctx,ActionExecutionDelegate next)
    {
        var http=ctx.HttpContext;
        var request=http.Request;
        var path=request.Path.Value!.TrimEnd('/').ToLowerInvariant();
        var write=!HttpMethods.IsGet(request.Method) && !HttpMethods.IsHead(request.Method);
        if(ctx.Controller is DispatchController && Bootstrap.Demo){await next();return;}
        if(ctx.Controller is HealthController or NoticeSearchController or PublicWorksController){await next();return;}
        if(http.User.HasClaim("permission","VIEW_AUDIT_TRAIL") && http.User.FindAll("permission").Count()==1 &&
            ctx.Controller is not (AuditController or AssuranceController) &&
            !(ctx.Controller is AuthController && (path.EndsWith("/logout")||path.EndsWith("/refresh")||!write)) ||
            write && ctx.Controller is AssuranceController && !http.User.HasClaim("permission","MANAGE_DELEGATIONS"))
            throw new ApiFailure("Read-only access",403);
        if(ctx.Controller is AuthController){await next();return;}
        var actor=http.User.FindFirstValue(ClaimTypes.NameIdentifier) ?? throw new ApiFailure("Authentication required",401);
        var role=http.User.FindFirstValue(ClaimTypes.Role)!;
        var admin=ctx.Controller is UserController;
        var delegation=ctx.Controller is DelegationsController;
        if(delegation && (!write || path.EndsWith("/step-up")) || admin && !write){await next();return;}
        var action=RequiredAction(path,role);
        if(ctx.Controller is PartiesController && path.EndsWith("/accept")){await next();return;}
        var controlled=ctx.Controller is ControlledController;
        var privileged=write && (controlled || ctx.Controller is PartiesController or AssuranceController || admin || delegation || path.Contains("/finance/") || path.Contains("/payments/") ||
            System.Text.RegularExpressions.Regex.IsMatch(path,@"/(review|decisions|verify|approval|approve|reject|activate|authorize|assign|status|release|suspend|reactivate|manager|sign|publish|confirm|accept|complete|verify-invoice|simulate-settlement)$"));
        if(ctx.Controller is EvidenceController && write && !path.EndsWith("/review")) action="SUBMIT";
        if(!privileged)
        {
            await ScopePolicy.Resolve(db,http.User,write && ctx.Controller is not ReportExportController ? action : null);
            if(!write || ctx.Controller is AiProcessingController or EvidenceController || ctx.Controller is ContractIntelligenceController && path.EndsWith("/documents")){await next();return;}
            await using var command=await db.Database.BeginTransactionAsync();
            var response=await next();
            if(response.Exception==null && !response.Canceled && response.Result is not ObjectResult{StatusCode:>=400}
                && response.Result is not StatusCodeResult{StatusCode:>=400})
                await command.CommitAsync();
            return;
        }
        if(!int.TryParse(request.Headers["X-Revision"],out var revision) || revision<1 ||
            !Guid.TryParseExact(request.Headers["X-Operation-Id"],"D",out _))
            throw new ApiFailure("Stronger verification required",403);
        var op=request.Headers["X-Operation-Id"].ToString();
        http.Items["operation"]=op;
        var grantId=request.Headers["X-Grant-Id"].ToString();
        var sid=http.User.FindFirstValue("sid")!;
        // Verify before sending a private file. Repeat grant, digest, session and revision
        // checks under the command lock after the external parser returns.
        if(ctx.Controller is TermsController terms && ctx.ActionDescriptor.RouteValues["action"]=="Classify" &&
            !await db.GrantEvents.AsNoTracking().AnyAsync(e=>e.ActorId==actor&&e.OperationId==op)){
            var signed=await ScopePolicy.Live(db,DateTimeOffset.UtcNow).AsNoTracking()
                .SingleOrDefaultAsync(g=>g.UserId==actor&&g.Id==grantId&&g.Duty=="AUTHOR"&&!g.AuditOnly)
                ??throw new ApiFailure(ScopePolicy.Lost,403);
            await ScopePolicy.Resolve(db,http.User,signed.Action);
            if(signed.PartyId!=db.PartyKey||!db.ProjectKeys.Contains(signed.ProjectId)||!request.HasJsonContentType()||!request.Body.CanSeek)
                throw new ApiFailure(ScopePolicy.Lost,403);
            request.Body.Position=0;
            using var input=new StreamReader(request.Body,leaveOpen:true);
            var fingerprint=Binding(signed,request.Method,request.Path+request.QueryString,revision,IdentityService.Hash(await input.ReadToEndAsync()),op);
            var credential=IdentityService.Hash(request.Headers["X-Proof"].ToString());
            if(!await db.Proofs.AnyAsync(p=>p.Id==credential&&p.SessionId==sid&&p.Binding==fingerprint&&!p.Used&&p.ExpiresAt>DateTimeOffset.UtcNow))
                throw new ApiFailure("Fresh verification required",403);
            await terms.Prepare((TermsController.Reference)ctx.ActionArguments["x"]!,signed.ProjectId!,revision);
            db.ChangeTracker.Clear();
        }
        await using var tx=await db.Database.BeginTransactionAsync(System.Data.IsolationLevel.Serializable);
        await Reconciliation.Lock(db);
        var grant=await ScopePolicy.Live(db,DateTimeOffset.UtcNow).SingleOrDefaultAsync(g=>g.UserId==actor &&
            g.Id==grantId && (controlled || g.Action==action)) ?? throw new ApiFailure(ScopePolicy.Lost,403);
        if(!await db.RefreshTokens.AnyAsync(t=>t.Id==sid && t.UserId==actor && t.RevokedAt==null && t.ExpiresAt>DateTimeOffset.UtcNow))
            throw new ApiFailure("Session ended",401);
        if(!admin && !delegation)
        {
            if(controlled) action=grant.Action;
            await ScopePolicy.Resolve(db,http.User,action);
            if(!db.ProjectKeys.Contains(grant.ProjectId)) throw new ApiFailure(ScopePolicy.Lost,403);
            db.ProjectKeys=[grant.ProjectId!];
        }
        string content="";
        if(request.ContentLength>0 || request.Headers.ContainsKey("Transfer-Encoding"))
        {
            if(!request.HasJsonContentType() || !request.Body.CanSeek) throw new ApiFailure("JSON decision required");
            request.Body.Position=0;
            using var reader=new StreamReader(request.Body,leaveOpen:true);
            content=await reader.ReadToEndAsync();
        }
        var binding=Binding(grant,request.Method,request.Path+request.QueryString,revision,IdentityService.Hash(content),op);
        var canonical=Binding(grant,request.Method,request.Path+request.QueryString,revision,CommandDigest.Of(content),op);
        var capture=ctx.Controller is ExecutionController && ctx.ActionDescriptor.RouteValues["action"]=="Attach";
        var prior=await db.GrantEvents.SingleOrDefaultAsync(e=>e.ActorId==actor && e.OperationId==op);
        if(prior!=null)
        {
            if(prior.Digest!=binding && prior.Digest!=canonical) throw new ApiFailure("Operation content changed",409);
            if(controlled){
                var saved=await db.Receipts.SingleAsync(x=>x.ActorId==actor && x.Operation==op);
                var payload=System.Text.Json.JsonSerializer.Deserialize<System.Text.Json.JsonElement>(saved.Result);
                if(capture){
                    db.Add(new CaptureAttempt{ActorId=actor,Operation=op,Replay=true});
                    await db.SaveChangesAsync();
                    await tx.CommitAsync();
                }
                if(ctx.Controller is ExecutionController&&payload.TryGetProperty("deniedStatus",out var denied)&&denied.GetInt32()>0){
                    ctx.Result=new ObjectResult(Envelope.Error(payload.GetProperty("message").GetString()!,payload)){StatusCode=denied.GetInt32()};return;
                }
                ctx.Result=payload.TryGetProperty("retryable",out var failure)&&failure.ValueKind==System.Text.Json.JsonValueKind.True
                    ?new ObjectResult(Envelope.Error("Processing unavailable. Retry classification.",payload)){StatusCode=503}
                    :new OkObjectResult(Envelope.Ok(payload));
                return;
            }
            ctx.Result=new OkObjectResult(Envelope.Ok(new{replayed=true,prior.GrantId,prior.Revision}));
            return;
        }
        var hash=IdentityService.Hash(request.Headers["X-Proof"].ToString());
        var proof=await db.Proofs.SingleOrDefaultAsync(p=>p.Id==hash && p.SessionId==sid && p.GrantId==grant.Id &&
            p.Binding==binding && !p.Used && p.ExpiresAt>DateTimeOffset.UtcNow) ?? throw new ApiFailure("Fresh verification required",403);
        http.Items["mandate"]=grant;
        http.Items["revision"]=revision;
        http.Items["binding"]=canonical;
        proof.Used=true;
        if(capture)db.Add(new CaptureAttempt{ActorId=actor,Operation=op});
        var result=await next();
        if(result.Exception!=null || result.Canceled || result.Result is ObjectResult {StatusCode:>=400}) return;
        if(!http.Items.ContainsKey("event")) Record(http,grant,"DECISION","Verified "+ctx.ActionDescriptor.RouteValues["action"]);
        var entry=(GrantEvent)http.Items["event"]!;
        if(!http.Items.ContainsKey("recorded")){
            var changed=db.ChangeTracker.Entries().FirstOrDefault(e=>e.Entity is Qualification or RecordHold &&
                e.State is EntityState.Modified or EntityState.Added);
            var before=changed==null?revision:changed.State==EntityState.Added?0:(int)changed.Property("Revision").OriginalValue!;
            var after=changed==null?entry.Revision:(int)changed.Property("Revision").CurrentValue!;
            var id=changed?.Property("Id").CurrentValue as string ?? ctx.RouteData.Values["id"]?.ToString() ?? entry.GrantId;
            var type=ctx.ActionDescriptor.RouteValues["controller"]!;
            var decision=db.Decisions.Local.LastOrDefault();
            await audit.Record((await db.Users.FindAsync(actor))!,new(){EventType=type+"_"+ctx.ActionDescriptor.RouteValues["action"],
                EntityType=type,EntityId=id,Summary=entry.Reason,EventCategory="SYSTEM",SourceModule="ASSURANCE",
                BeforeState=before.ToString(),AfterState=after.ToString(),Reason=decision?.Reason??
                (changed?.Entity is RecordHold hold?hold.ReleaseReason??hold.Reason:entry.Reason)});
        }
        db.GrantEvents.Add(entry);
        db.AuthenticationAudit.Add(new(){UserId=actor,EventType=entry.Kind,Outcome=(http.Items.ContainsKey("processingFailure")||http.Items.ContainsKey("executionDenied"))?"FAILURE":"SUCCESS",EventTimestamp=entry.At,AdditionalMetadata=entry.Reference});
        await db.SaveChangesAsync();
        var now=DateTimeOffset.UtcNow;
        if(proof.ExpiresAt<=now || !await ScopePolicy.Live(db,now).AnyAsync(g=>g.Id==grant.Id && g.Revision==grant.Revision)
            || !await db.RefreshTokens.AnyAsync(t=>t.Id==sid && t.RevokedAt==null && t.ExpiresAt>now))
            throw new ApiFailure(ScopePolicy.Lost,403);
        if(ctx.Controller is (ReservationsController or ExecutionController) && http.RequestServices.GetRequiredService<SiteClock>().Test &&
            Environment.GetEnvironmentVariable("S05_ROLLBACK_OP")==op)
            throw new ApiFailure("QA transaction rollback",503);
        await tx.CommitAsync();
        if(http.Items["executionDenied"] is int code&&result.Result is ObjectResult {Value:Envelope body})
            result.Result=new ObjectResult(Envelope.Error(System.Text.Json.JsonSerializer.SerializeToElement(body.Data).GetProperty("message").GetString()!,body.Data)){StatusCode=code};
        if(http.Items["processingFailure"] is object failureInfo)
            result.Result=new ObjectResult(Envelope.Error("Processing unavailable. Retry classification.",failureInfo)){StatusCode=503};
        if(http.Items["delivery"] is Func<Task> deliver) await deliver();
    }
}
