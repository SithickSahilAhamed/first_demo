using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;
using System.Text.Json;

[Route("api/v1/terms")]
public sealed class TermsController(InfraDb db,AuditService audit,IHttpClientFactory clients,SpatialDecision site):ControlledController(db,audit)
{
    public record Document(string Name,byte[] Content);
    public record VersionInput(string AwardId,string Kind,DateOnly Start,DateOnly End,Document File,string Reason,
        Document? Drawing=null,string? PreviousId=null,string? AgreementId=null,string? ContractId=null);
    public record Reference(string Id,string Reason);
    public record Annotation(string Id,string ClauseId,string Decision,string Reason,string? Correction=null,string? Evidence=null);
    public record Confirmation(string Id,string Decision,string Reason,string ImpactDigest);
    static readonly string[] Staff=["MANAGER","AUTHOR","REVIEWER","ENGINEER","ISSUER"];
    IQueryable<TermSource> Visible(string projectId)=>Db.Terms.Where(t=>t.ProjectId==projectId);
    async Task<TermSource> Editable(string id){
        var t=await Visible(Project).SingleOrDefaultAsync(t=>t.Id==id)??throw Error("id","Source unavailable.",404);
        Version(t.Revision);
        if(t.Status is "APPROVED" or "SUPERSEDED" or "REJECTED"||await Db.Terms.AnyAsync(x=>x.PreviousId==id))
            throw Error("id","Immutable or superseded. Open the latest source.",409);
        return t;
    }
    [HttpGet]
    public async Task<Envelope> Read(string projectId){
        await ReadAccess(projectId,Staff);
        var terms=Visible(projectId);
        var awards=await Db.Awards.Where(a=>a.Status=="CONFIRMED"&&a.IssuerId==Db.PartyKey&&
            Db.Notices.Any(n=>n.Id==a.TenderId&&n.ProjectId==projectId&&!Db.Notices.Any(y=>y.Root==n.Root&&y.Revision>n.Revision)))
            .Select(a=>new{a.Id,a.Reference,a.Scope,a.VendorId,a.PackageId}).ToListAsync();
        return Envelope.Ok(new{awards,sources=await terms.OrderByDescending(t=>t.CreatedAt).Select(t=>new{t.Id,t.Edition,t.Revision,t.Status,
            t.Start,t.End,t.AuthorId,t.AwardId,t.PreviousId,t.Digest,t.DrawingDigest,t.Outcome,t.Kind,t.AgreementId,t.DocumentId,t.DrawingId,
            candidates=Db.Clauses.Count(c=>c.SourceId==t.Id),active=t.Status=="APPROVED"?Db.Clauses.Count(c=>c.SourceId==t.Id&&c.Status=="ACCEPTED"):0}).ToListAsync()});
    }
    [HttpGet("original")]
    public async Task<IActionResult> Original(string projectId,string id,bool drawing=false){
        await ReadAccess(projectId,Staff);
        var t=await Visible(projectId).SingleOrDefaultAsync(t=>t.Id==id)??throw Error("id","Source unavailable.",404);
        var fileId=drawing?t.DrawingId:t.DocumentId;
        var doc=await Db.ContractDocuments.SingleOrDefaultAsync(d=>d.Id==fileId)??throw Error("id","Source unavailable.",404);
        if(doc.DocumentContent==null||ParsedTerms.Hash(doc.DocumentContent)!=(drawing?t.DrawingDigest:t.Digest))
            throw Error("file","Integrity check failed. Contact the records officer.",409);
        Response.Headers["X-Content-Type-Options"]="nosniff";
        return File(doc.DocumentContent,"application/octet-stream",doc.FileName);
    }
    ContractDocumentsRow Store(Document input,string contract,int edition){
        var name=Text(input.Name,"file",160);
        if(name!=Path.GetFileName(name)||name.IndexOfAny(Path.GetInvalidFileNameChars())>=0||input.Content.Length>ParsedTerms.Limit)
            throw Error("file","Use a simple filename and a file up to 512 KiB.");
        var doc=new ContractDocumentsRow{Id=Guid.NewGuid().ToString(),ContractId=contract,FileName=name,FileType=Path.GetExtension(name).ToLowerInvariant()==".txt"?"TXT":"UNSUPPORTED",
            FileSizeBytes=input.Content.Length,StoragePath="sql/contracts/"+contract+"/"+Guid.NewGuid(),Sha256Hash=ParsedTerms.Hash(input.Content),
            ExtractionStatus="RECEIVED",Version=edition,UploadedAt=DateTimeOffset.UtcNow,UploadedBy=Actor,DocumentContent=input.Content};
        Db.ContractDocuments.Add(doc);return doc;
    }
    [HttpPost("version"),RequestSizeLimit(1500000)]
    public async Task<Envelope> Upload(VersionInput x){
        Duty("AUTHOR");var a=await Award(x.AwardId);
        var package=await Db.Packages.SingleAsync(p=>p.Id==a.PackageId);
        var last=await Db.Terms.Where(t=>t.AwardId==a.Id).OrderByDescending(t=>t.Edition).FirstOrDefaultAsync();
        Version(last?.Revision??0);
        if(last?.Id!=x.PreviousId)throw Error("previousId","Select the most recent source.",409);
        if(x.Start<package.Start||x.End>package.End||x.End<x.Start||x.Kind is not ("AGREEMENT" or "AMENDMENT" or "DRAWING")||
            x.Kind=="DRAWING"&&x.Drawing==null||x.Drawing?.Content.Length==0||decimal.Round(a.Amount,2)!=a.Amount)
            throw Error("dates","Check package dates, source type, drawing and award precision.");
        var edition=(last?.Edition??0)+1;
        var now=DateTimeOffset.UtcNow;
        if(last==null&&x.Kind!="AGREEMENT")throw Error("kind","Begin with an agreement.");
        var agreementId=last?.AgreementId??x.AgreementId;
        if(x.AgreementId!=null&&x.AgreementId!=agreementId)throw Error("agreementId","Check the previous agreement.");
        var contractId=last==null?x.ContractId:await Db.ContractDocuments.Where(d=>d.Id==last.DocumentId).Select(d=>d.ContractId).SingleAsync();
        if(x.ContractId!=null&&x.ContractId!=contractId)throw Error("contractId","Check previous contract.");
        if(contractId==null){
            contractId=Guid.NewGuid().ToString();
            Db.ProjectContracts.Add(new(){Id=contractId,ProjectId=Project,ContractCode="SRC-"+contractId,ContractorId=a.VendorId,
                Title="Agreement "+a.Reference,ContractType="AGREEMENT",TotalValue=a.Amount,StartDate=x.Start,EndDate=x.End,
                VersionNumber=1,Status="DRAFT",UploadedBy=Actor,CreatedAt=now,UpdatedAt=now});
        }else if(!await Db.ProjectContracts.AnyAsync(c=>c.Id==contractId&&c.ProjectId==Project&&c.ContractorId==a.VendorId&&c.TotalValue==a.Amount))
            throw Error("contractId","Select the matching awarded contract.",404);
        var agreement=agreementId==null?null:await Db.VendorAgreements.SingleOrDefaultAsync(g=>g.Id==agreementId&&g.ProjectId==Project&&g.VendorId==a.VendorId
            &&g.Currency==a.Currency&&g.ContractValue==a.Amount&&g.ContractReference==a.Reference);
        if(agreementId!=null&&(agreement==null||await Db.Terms.AnyAsync(t=>t.AgreementId==agreementId&&t.AwardId!=a.Id)))
            throw Error("agreementId","Select the matching agreement.",404);
        if(agreement==null){
            agreement=new VendorAgreementsRow{Id=Guid.NewGuid().ToString(),AgreementCode="S-"+Guid.NewGuid().ToString("N")[..18],ProjectId=Project,
                VendorId=a.VendorId,ContractReference=a.Reference,ContractValue=a.Amount,Currency=a.Currency,StartDate=x.Start,EndDate=x.End,
                Status="DRAFT",CurrentVersion=1,CreatedBy=Actor,CreatedAt=now,UpdatedAt=now};
            Db.VendorAgreements.Add(agreement);
        }
        var file=Store(x.File,contractId,edition);
        var drawing=x.Drawing==null?null:Store(x.Drawing,contractId,edition);
        if(last!=null&&file.Sha256Hash==last.Digest&&drawing?.Sha256Hash==last.DrawingDigest)
            throw Error("file","Supply a changed agreement or drawing.",409);
        var number=(await Db.VendorAgreementVersions.Where(v=>v.AgreementId==agreement.Id).MaxAsync(v=>(int?)v.VersionNumber)??0)+1;
        var version=new VendorAgreementVersionsRow{Id=Guid.NewGuid().ToString(),AgreementId=agreement.Id,VersionNumber=number,ContractValue=a.Amount,
            Currency=a.Currency,ChangedBy=Actor,CreatedAt=now,PaymentTerms=agreement.PaymentTerms,RetentionPercentage=agreement.RetentionPercentage,
            TaxPercentage=agreement.TaxPercentage,ChangeReason=Text(x.Reason,"reason"),CommercialTermsSnapshot=file.Sha256Hash};
        Db.VendorAgreementVersions.Add(version);
        var term=new TermSource{ProjectId=Project,AwardId=a.Id,IssuerId=G.PartyId,VendorId=a.VendorId,DocumentId=file.Id,DrawingId=drawing?.Id,
            AgreementVersionId=version.Id,AgreementId=agreement.Id,AuthorId=Actor,PreviousId=last?.Id,Edition=edition,Kind=x.Kind,
            Digest=file.Sha256Hash,DrawingDigest=drawing?.Sha256Hash,Status="RECEIVED",Start=x.Start,End=x.End};
        Db.Terms.Add(term);return await Finish(term,0,x.Reason,term);
    }

    ParsedTerms? parsed;
    string? prepared;
    internal async Task Prepare(Reference x,string project,int revision){
        var t=await Visible(project).AsNoTracking().SingleOrDefaultAsync(t=>t.Id==x.Id)??throw Error("id","Source unavailable.",404);
        if(t.Revision!=revision||t.Status is not ("RECEIVED" or "FAILED")||await Db.Terms.AnyAsync(a=>a.PreviousId==x.Id))
            throw Error("revision","Reload the current source.",409);
        var file=await Db.ContractDocuments.AsNoTracking().SingleAsync(d=>d.Id==t.DocumentId);
        prepared=ParsedTerms.Hash(file.DocumentContent!);
        if(prepared!=t.Digest)throw Error("file","Document digest changed.",409);
        try{parsed=await ParsedTerms.Extract(clients,file.DocumentContent!,file.FileName,t.Edition,HttpContext.TraceIdentifier);}
        catch(ApiFailure e)when(e.Status==503){parsed=null;}
    }
    [HttpPost("classify")]
    public async Task<Envelope> Classify(Reference x){
        Duty("AUTHOR");var t=await Editable(x.Id);
        var doc=await Db.ContractDocuments.SingleAsync(d=>d.Id==t.DocumentId);
        if(prepared!=t.Digest||prepared!=ParsedTerms.Hash(doc.DocumentContent!)||t.Status is not ("RECEIVED" or "FAILED"))
            throw Error("digest","The source changed. Reopen the current version.",409);
        t.Revision++;t.Parser=ParsedTerms.Parser;
        t.Status=parsed==null?"FAILED":parsed.Requirements.Length==0?"MANUAL_REVIEW":"DRAFT_CLAUSES";
        t.Outcome=parsed?.ReasonCode??"EXTRACTION_UNAVAILABLE";
        doc.ExtractedRequirementsCount=parsed?.Requirements.Length??0;doc.ExtractionStatus=t.Status;
        if(parsed!=null&&parsed.ReasonCode is not ("UNREADABLE" or "UNSUPPORTED_FORMAT"))
            t.Mapping=ParsedTerms.Utf8(doc.DocumentContent!);
        if(parsed!=null)foreach(var c in parsed.Requirements)
            Db.Clauses.Add(new(){SourceId=t.Id,Page=c.Page,Start=c.Start,End=c.End,Passage=c.Description,Title=c.Title,Kind=c.Category,
                Unit=c.MeasurementUnit,Proposed=c.RequiredValue,Rate=c.Rate,Tolerance=c.PermittedTolerance,Method=c.TestMethod,Uncertainty=c.Uncertainty,Status="PROPOSED"});
        var result=new{t.Id,t.Status,t.Revision,t.Outcome,t.Digest,t.Parser,candidates=doc.ExtractedRequirementsCount,active=0,retryable=parsed==null,
            message=parsed==null?"Processing unavailable. Retry classification.":parsed.Requirements.Length==0?ParsedTerms.Unmatched:"Classified. Review draft clauses."};
        if(parsed==null)HttpContext.Items["processingFailure"]=result;
        return await Finish(t,t.Revision-1,x.Reason,result,result);
    }
    ClauseReview Review(TermSource t,string decision,string reason,string? clause=null,string? evidence=null){
        if(Actor==t.AuthorId)throw Error("actor","An independent qualified reviewer is required.",403);
        t.Revision++;
        var entry=new ClauseReview{SourceId=t.Id,ClauseId=clause,ReviewerId=Actor,GrantId=G.Id,Decision=decision,Reason=Text(reason,"reason"),
            Evidence=evidence,Edition=t.Revision};
        Db.ClauseReviews.Add(entry);return entry;
    }
    [HttpPost("annotate")]
    public async Task<Envelope> Annotate(Annotation x){
        Duty("REVIEWER");var t=await Editable(x.Id);
        var c=await Db.Clauses.SingleOrDefaultAsync(c=>c.Id==x.ClauseId&&c.SourceId==t.Id)??throw Error("clauseId","Select a draft clause.",404);
        if(t.Mapping==null||c.End>t.Mapping.Length||t.Mapping[c.Start..c.End]!=c.Passage)throw Error("passage","Return this source for evidence.");
        if(x.Decision is not ("ACCEPT" or "CORRECT" or "RETURN" or "REJECT"))throw Error("decision","Choose a review action.");
        if(x.Decision=="CORRECT"){
            if(!c.Passage.Contains(Text(x.Evidence,"evidence",2048),StringComparison.Ordinal)||
                !x.Evidence!.Contains(Text(x.Correction,"correction"),StringComparison.Ordinal))
                throw Error("correction","Quote supporting wording from this exact passage. Numeric changes require an amendment.");
            c.Correction=x.Correction;
        }
        c.Status=x.Decision switch{"ACCEPT" or "CORRECT"=>"ACCEPTED","REJECT"=>"REJECTED",_=>"RETURNED"};
        c.Revision++;Review(t,x.Decision,x.Reason,c.Id,x.Evidence);
        return await Finish(t,t.Revision-1,x.Reason,new{t.Id,t.Revision,c.Status},new{c.Id,c.Status,c.Correction});
    }
    record Impact(string OrderId,string Kind,string Target,string Owner,int Revision);
    async Task<List<Impact>> Impacts(TermSource current){
        var items=new List<Impact>();
        var old=await Db.Terms.SingleOrDefaultAsync(t=>t.AwardId==current.AwardId&&t.Status=="APPROVED"&&t.Id!=current.Id);
        if(old==null)return items;
        foreach(var w in await Db.Orders.Where(o=>o.SourceId==old.Id&&o.Status!="REPLACED"&&o.Status!="REJECTED").ToListAsync()){
            void Add(string kind,string target,string owner="ISSUER")=>items.Add(new(w.Id,kind,target,owner,w.Revision));
            Add("ORDER",w.Id);
            foreach(var c in await Db.Boq.Where(c=>c.OrderId==w.Id).ToListAsync())Add("CHECKLIST",c.Id,"ENGINEER");
            foreach(var plan in await Db.Plans.Where(c=>c.OrderId==w.Id).ToListAsync())Add("PLAN",plan.Id,"ENGINEER");
            foreach(var sign in await Db.PlanApprovals.Where(c=>c.OrderId==w.Id).ToListAsync())Add("SIGNATURE",sign.Id,"ENGINEER");
            foreach(var reply in await Db.Replies.Where(c=>c.OrderId==w.Id&&c.Decision=="ACCEPT").ToListAsync())Add("VENDOR_RESPONSE",reply.Id,"VENDOR");
            foreach(var m in await Db.OrderMilestones.Where(c=>c.OrderId==w.Id).ToListAsync())Add("MILESTONE",m.MilestoneId);
            foreach(var link in await Db.OrderLinks.Where(c=>c.OrderId==w.Id&&Db.WorkAssignments.Any(a=>a.Id==c.AssignmentId&&a.Status!="COMPLETED"&&a.Status!="CANCELLED")).ToListAsync())
                Add("ASSIGNMENT",link.AssignmentId);
        }
        return items.OrderBy(i=>i.Kind).ThenBy(i=>i.Target).ThenBy(i=>i.OrderId).ToList();
    }
    static string ImpactDigest(TermSource t,List<Impact> items)=>IdentityService.Hash(JsonSerializer.Serialize(new{t.Id,t.Revision,t.Digest,t.DrawingDigest,items}));
    [HttpGet("detail")]
    public async Task<Envelope> Detail(string projectId,string id){
        await ReadAccess(projectId,Staff);
        var t=await Visible(projectId).SingleOrDefaultAsync(t=>t.Id==id)??throw Error("id","Source unavailable.",404);
        var items=await Impacts(t);
        var reviews=Db.ClauseReviews.Where(r=>r.SourceId==t.Id);
        return Envelope.Ok(new{source=t,clauses=await Db.Clauses.Where(c=>c.SourceId==t.Id).OrderBy(c=>c.Start).ToListAsync(),
            prior=await Db.Clauses.Where(c=>c.SourceId==t.PreviousId).OrderBy(c=>c.Start).ToListAsync(),
            decisions=await reviews.OrderBy(r=>r.Edition).ToListAsync(),impacts=items,impactDigest=ImpactDigest(t,items),
            holds=await Db.TermHolds.Where(h=>reviews.Any(r=>r.Id==h.ReviewId)).ToListAsync(),
            pending=new[]{"Payment instructions without a verified measured-stage link","Field and laboratory inspection release"}});
    }
    [HttpPost("confirm")]
    public async Task<Envelope> Confirm(Confirmation x){
        Duty("REVIEWER");var t=await Editable(x.Id);
        var impacts=await Impacts(t);
        if(x.ImpactDigest!=ImpactDigest(t,impacts))throw Error("impactDigest","Affected records changed. Reload the impact review.",409);
        var review=Review(t,x.Decision,x.Reason);
        if(x.Decision=="REJECT"||x.Decision=="RETURN")t.Status=x.Decision=="REJECT"?"REJECTED":"RETURNED";
        else if(x.Decision=="APPROVE"){
            await Award(t.AwardId);
            var clauses=await Db.Clauses.Where(c=>c.SourceId==t.Id).ToListAsync();
            if(t.End<DateOnly.FromDateTime(DateTime.UtcNow)||t.Status!="DRAFT_CLAUSES"||!clauses.Any(c=>c.Kind=="BOQ")||clauses.Any(c=>c.Status!="ACCEPTED"||
                c.Kind=="BOQ"&&(c.Tolerance==null||c.Rate==null||c.Proposed==null))||
                clauses.GroupBy(c=>new{c.Kind,Title=c.Title.ToUpperInvariant()}).Any(g=>g.Count()>1))
                throw Error("clauses","Resolve mandatory clauses, duplicate limits and unknown tolerances through a sourced amendment.");
            var agreement=await Db.VendorAgreements.SingleAsync(a=>a.Id==t.AgreementId);
            var version=await Db.VendorAgreementVersions.SingleAsync(v=>v.Id==t.AgreementVersionId);
            var old=await Db.Terms.SingleOrDefaultAsync(a=>a.AwardId==t.AwardId&&a.Status=="APPROVED");
            if(old!=null){old.Status="SUPERSEDED";old.Revision++;}
            version.ApprovedBy=Actor;agreement.CurrentVersion=version.VersionNumber;agreement.Status="ACTIVE";
            agreement.StartDate=t.Start;agreement.EndDate=t.End;agreement.UpdatedAt=DateTimeOffset.UtcNow;
            t.ReviewerId=Actor;t.ApprovalGrant=G.Id;t.ApprovalVersion=G.Revision;t.Status="APPROVED";
            var orders=impacts.Select(i=>i.OrderId).ToArray();
            foreach(var b in await Db.Bookings.Where(b=>orders.Contains(b.OrderId)&&b.OccupiedAt!=null&&b.ClearedAt==null).ToArrayAsync())
                await site.TaskFor(b,"TERMS_REVIEW","terms/"+review.Id);
            foreach(var i in impacts)Db.TermHolds.Add(new(){OrderId=i.OrderId,Kind=i.Kind,Target=i.Target,Owner=i.Owner,ReviewId=review.Id});
        }else throw Error("decision","Choose APPROVE, RETURN or REJECT.");
        return await Finish(t,t.Revision-1,x.Reason,new{t.Id,t.Revision,t.Status,holds=impacts.Count},new{t.Status,t.Digest,t.DrawingDigest,impacts});
    }
}
