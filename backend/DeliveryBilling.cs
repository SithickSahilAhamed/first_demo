using Microsoft.EntityFrameworkCore;

public sealed partial class ExecutionController
{
    static readonly HashSet<string> Billing=["MEASURE","ACK","DISPUTE","CHECK","CERTIFICATE","DRAFT","SUBMIT_BILL","RETURN_BILL","CERTIFY",
        "PREPARE","AUTHORISE","PENDING","SETTLE","REVERSE","RETAIN"];
    static decimal Net(IEnumerable<DeliveryEntry> rows)=>rows.Where(r=>r.Kind is "SETTLE" or "REVERSE").Sum(r=>r.Amount??0);
    async Task<object> Bill(Job j,Decision x,DeliveryEntry e,List<DeliveryEntry> rows){
        var l=j.Line;
        var family=await LineFamily(j);
        if(l.Method!="LENGTH"||l.Currency!="INR"||l.Rate<=0)throw Error("line","Pilot requires a measured INR length line.");
        if(Latest(rows,"CLAIM","RESOLVE_CLAIM")?.Kind=="CLAIM"||Latest(rows,"HOLD","RESOLVE_CLAIM")?.Kind=="HOLD")
            throw Error("claim","Resolve the contested claim first.");
        var reference=Ref(x.Reference);
        async Task<DeliveryEntry> SignedStage(string name,params string[] stop){
            var stage=Need(rows,name,stop);
            if(!await Current(stage)||stage.ActorId==Actor)throw Error("actor","Recheck the independent delegated signatory.",403);
            e.PreviousId=stage.Id;return stage;
        }
        switch(e.Kind){
            case "MEASURE":
                Duty("ENGINEER");Once(rows,"CERTIFICATE");
                if(Latest(rows,"DISPUTE","MEASURE")?.Kind=="MEASURE")throw Error("measure","Current measurement awaiting acknowledgement.");
                var extent=await Db.Segments.SingleAsync(s=>s.Id==j.Slot.SegmentId);
                var q=Positive(x.Quantity);
                if(x.Other==null||x.Other<extent.Start||x.Other+q>extent.End||x.Terms!=l.Unit||
                   q>await CurrentReports(x.Id).Where(s=>s.State=="Confirmed").SumAsync(s=>s.Quantity))throw Error("length","Check chainage, unit and confirmed output.");
                var prior=await (from measured in Db.Delivery join r in Db.Executions on measured.ItemId equals r.Id
                    where family.Contains(r.LineId)&&measured.Kind=="CERTIFICATE" select measured).ToListAsync();
                if(q+prior.Sum(c=>c.Quantity)>l.Quantity||prior.Any(c=>{
                    var start=Detail(c).GetProperty("start").GetDecimal();return start<x.Other+q&&x.Other<start+c.Quantity;}))
                    throw Error("overlap","Previously certified extent or over-limit quantity.");
                e.Quantity=q;return new{start=x.Other,end=x.Other+q,l.Unit,l.Ref,j.Slot.MapRevision,method="end minus start"};
            case "ACK":case "DISPUTE":
                Contractor(j);await SignedStage("MEASURE","ACK","DISPUTE","CERTIFICATE");break;
            case "CHECK":
                Duty("LEAD");if(j.Slot.Lead!=Actor)throw Error("lead","Assigned lead required.",403);
                await SignedStage("ACK","DISPUTE","CHECK");
                e.Quantity=Positive(x.Quantity);
                if(e.Quantity!=Need(rows,"MEASURE").Quantity)throw Error("measurement","Return for check measurement.");break;
            case "CERTIFICATE":
                Duty("ISSUER");Once(rows,"CERTIFICATE");await SignedStage("CHECK","MEASURE");
                var m=Need(rows,"MEASURE");var start=Detail(m).GetProperty("start").GetDecimal();
                var others=await (from c in Db.Delivery join r in Db.Executions on c.ItemId equals r.Id where family.Contains(r.LineId)&&c.Kind=="CERTIFICATE" select c).ToListAsync();
                if(others.Sum(r=>r.Quantity)+m.Quantity>l.Quantity||others.Any(c=>{
                    var a=Detail(c).GetProperty("start").GetDecimal();return a<start+m.Quantity&&start<a+c.Quantity;}))throw Error("measurement","Duplicate or overlapping certificate.",409);
                e.Quantity=m.Quantity;e.Amount=Cost(m.Quantity!.Value*l.Rate);
                return new{start,l.Unit,l.Rate,l.Currency,l.Ref,measurement=m.Id};
            case "DRAFT":
                Contractor(j);Once(rows,"CERTIFY");
                var cert=Need(rows,"CERTIFICATE");
                if(Latest(rows,"DRAFT","RETURN_BILL")?.Kind=="DRAFT")throw Error("invoice","Wait for the current bill decision.");
                e.Amount=cert.Amount;e.Quantity=cert.Quantity;break;
            case "SUBMIT_BILL":
                Contractor(j);var draft=Need(rows,"DRAFT","RETURN_BILL","SUBMIT_BILL","CERTIFY");
                if(draft.Reference!=reference)throw Error("invoice","Use the draft invoice reference.");
                e.Amount=draft.Amount;break;
            case "RETURN_BILL":case "CERTIFY":
                Duty("ISSUER");var sent=await SignedStage("SUBMIT_BILL","RETURN_BILL","CERTIFY");
                if(reference!=sent.Reference)throw Error("invoice","Use the submitted invoice reference.");
                if(x.Kind=="RETURN_BILL")break;
                var buyer=(await Db.Orders.SingleAsync(w=>w.Id==j.Slot.OrderId)).BuyerId;
                if(x.Rate is null or <0 or >100||x.Until==null||x.Until<=Now)throw Error("terms","Record retention percent and liability expiry.");
                Ref(x.Terms);var gross=sent.Amount!.Value;var retained=Cost(gross*x.Rate.Value/100);
                e.Amount=gross-retained;e.UniqueKey=Key("bill",buyer,j.Run.VendorId,reference);
                return new{buyer,vendor=j.Run.VendorId,l.Currency,gross,retained,net=e.Amount,retentionRate=x.Rate,expiry=x.Until,x.Terms,simulated=true};
            case "PREPARE":
                Duty("SPONSOR");var bill=await SignedStage("CERTIFY");
                if(Latest(rows,"PREPARE","SETTLE","REVERSE")?.Kind=="PREPARE"||x.Party!=j.Run.VendorId||
                   x.Quantity is null or <=0||x.Quantity+Net(rows)>bill.Amount||x.Quantity!=Cost(x.Quantity.Value)||x.Until==null)
                    throw Error("amount","Check approved beneficiary, outstanding balance, due date and pending instructions.");
                e.Amount=x.Quantity;e.UniqueKey=Key("instalment",Project,reference);
                return new{simulated=true,due=x.Until,beneficiary=j.Run.VendorId,bill=bill.Id,order=j.Slot.OrderId,l.Currency};
            case "AUTHORISE":
                Duty("ISSUER");var prep=await SignedStage("PREPARE","AUTHORISE","SETTLE","REVERSE");
                if(reference!=prep.Reference)throw Error("reference","Match the exact prepared instalment.");
                e.Amount=prep.Amount;e.UniqueKey=Key("authority",prep.Id);break;
            case "PENDING":
                Duty("SPONSOR");var auth=await SignedStage("AUTHORISE","PENDING","SETTLE","REVERSE");
                if(auth.Reference!=reference||Need(rows,"PREPARE").ActorId!=Actor)throw Error("reference","Check preparer and original reference.");
                e.Amount=auth.Amount;e.UniqueKey=Key("pending",auth.Id);break;
            case "SETTLE":
                Duty("SPONSOR");var pending=Need(rows,"PENDING","SETTLE","REVERSE");
                if(!await Current(Need(rows,"AUTHORISE"))||pending.Reference!=reference||pending.ActorId!=Actor||
                    Net(rows)+pending.Amount>Need(rows,"CERTIFY").Amount)throw Error("reference","Reconcile the same pending reference and approval.");
                e.PreviousId=pending.Id;e.Amount=pending.Amount;e.UniqueKey=Key("credit",pending.Id);break;
            case "REVERSE":
                Duty("ISSUER");Once(rows,"CLOSE","RETAIN");
                var paid=rows.SingleOrDefault(v=>v.Kind=="SETTLE"&&v.Reference==reference)
                    ??throw Error("reference","Select the original credit.");
                if(rows.Any(v=>v.Kind=="REVERSE"&&v.PreviousId==paid.Id))throw Error("reference","Credit already reversed.",409);
                if(paid.ActorId==Actor||!await Current(paid)||Latest(rows,"PREPARE","SETTLE")?.Kind=="PREPARE")
                    throw Error("authority","Independent current authority and no pending instruction required.");
                e.PreviousId=paid.Id;
                e.Amount=-paid.Amount;e.UniqueKey=Key("reverse",paid.Id);break;
            case "RETAIN":
                Duty("ISSUER");Once(rows,"RETAIN");var certified=Need(rows,"CERTIFY");
                if(Latest(rows,"LATER_DEFECT","REPAIR","REINSPECT")?.Kind is "LATER_DEFECT" or "REPAIR"||Net(rows)!=certified.Amount||Now<Detail(certified).GetProperty("expiry").GetDateTimeOffset())
                    throw Error("retention","Verify the paid balance, liability period and defect holds.");
                e.Amount=Detail(certified).GetProperty("retained").GetDecimal();break;
        }
        return new{simulated=true,l.Currency,x.Reference,beneficiary=j.Run.VendorId,order=j.Slot.OrderId};
    }
}
