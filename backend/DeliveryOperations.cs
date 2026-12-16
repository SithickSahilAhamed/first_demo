using Microsoft.EntityFrameworkCore;
using System.Text.Json;

public sealed partial class ExecutionController
{
    async Task<object> Operations(Job j,Decision x,DeliveryEntry e,List<DeliveryEntry> rows){
        var r=Ref(x.Reference);
        switch(x.Kind){
            case "QUOTE":
                Duty("LEAD");Ref(x.Party);Ref(x.Terms);Once(rows,"ORDER","PURCHASE");
                e.Amount=Cost(Positive(x.Rate));e.UniqueKey=Key("offer",x.Id,x.Party!);break;
            case "PURCHASE":
                var offers=rows.Where(a=>a.Kind=="QUOTE").ToList();
                if(offers.Count<2||!offers.Any(a=>Value(a,"party")==x.Party&&a.Amount==x.Rate))
                    throw Error("supplier","Compare two independent offers and select an exact quoted rate.");
                Duty("LEAD");Ref(x.Party);Ref(x.Terms);Once(rows,"PURCHASE");
                if(x.Until==null||x.Until<=Now)throw Error("date","Specify promised delivery.");
                e.Quantity=Positive(x.Quantity);e.Amount=Cost(e.Quantity.Value*Positive(x.Rate));break;
            case "ORDER":
                await Manager();var purchase=Need(rows,"PURCHASE","ORDER");e.PreviousId=purchase.Id;
                if(purchase.ActorId==Actor||!await Current(purchase))throw Error("authority","Independent approval required.");
                e.Quantity=purchase.Quantity;e.Amount=purchase.Amount;break;
            case "RECEIVE":
                Duty("LEAD");var order=Need(rows,"ORDER");var received=Positive(x.Quantity);Ref(x.Batch);Ref(x.Terms);
                if(x.Other==null||x.Other<0||x.Other>received||rows.Where(a=>a.Kind=="RECEIVE").Sum(a=>a.Quantity)+received-x.Other>order.Quantity)
                    throw Error("receipt","Check received and rejected quantities against the outstanding order.");
                e.Quantity=received-x.Other;e.UniqueKey=Key("receipt",j.Run.Id,r);break;
            case "QUARANTINE":case "RELEASE_STOCK":
                if(x.Kind=="QUARANTINE")Duty("LEAD");else await Manager();
                Ref(x.Batch);Ref(x.Terms);
                var affected=rows.Where(a=>Value(a,"batch")==x.Batch).ToList();
                var hold=Latest(affected,"QUARANTINE","RELEASE_STOCK");
                if(!affected.Any(a=>a.Kind=="RECEIVE")||(hold?.Kind=="QUARANTINE")==(x.Kind=="QUARANTINE"))
                    throw Error("batch","Choose a received batch in the correct inspection state.");
                e.PreviousId=hold?.Id??Need(affected,"RECEIVE").Id;break;
            case "ISSUE":case "WASTE":case "TRANSFER":
                Duty("LEAD");Ref(x.Batch);
                var stock=rows.Where(a=>Value(a,"batch")==x.Batch).ToList();
                if(Latest(stock,"QUARANTINE","RELEASE_STOCK")?.Kind=="QUARANTINE")throw Error("stock","Batch quarantined.");
                if(x.Kind=="TRANSFER"){Ref(x.Party);Ref(x.Terms);}
                e.UniqueKey=Key("stock",x.Id,r);
                if(Positive(x.Quantity)>stock.Where(a=>a.Kind=="RECEIVE").Sum(a=>a.Quantity)-stock.Where(a=>a.Kind is "ISSUE" or "WASTE" or "TRANSFER").Sum(a=>a.Quantity))
                    throw Error("stock","Only accepted stock in this batch can be used.");
                e.Quantity=x.Quantity;break;
            case "MATCH":
                await Manager();
                var po=Need(rows,"ORDER");
                var matched=rows.Where(a=>a.Kind=="MATCH").Sum(a=>a.Quantity??0);
                if(rows.Where(a=>a.Kind=="RECEIVE").Any(a=>Latest(rows.Where(v=>Value(v,"batch")==Value(a,"batch")),"QUARANTINE","RELEASE_STOCK")?.Kind=="QUARANTINE"))
                    throw Error("batch","Resolve outstanding inspection before invoice matching.");
                var eligible=Math.Min(Positive(x.Quantity),rows.Where(a=>a.Kind=="RECEIVE").Sum(a=>a.Quantity??0)-matched);
                if(eligible<=0)throw Error("balance","No accepted unbilled units.",409);
                e.UniqueKey=Key("invoice",x.Id,r);e.PreviousId=po.Id;
                e.Amount=Cost(eligible*po.Amount!.Value/po.Quantity!.Value);e.Quantity=eligible;
                return new{held=x.Quantity-eligible,open=po.Quantity-matched-eligible,basis=po.Id};
            case "HIRE":
                await Manager();Once(rows,"HIRE");Ref(x.Terms);Ref(x.Party);
                if(x.From==null||x.Until==null||x.Until<=x.From)throw Error("time","Check hire interval.");
                var others=await Db.Delivery.IgnoreQueryFilters().Where(a=>a.Kind=="HIRE"&&a.Reference==r).ToListAsync();
                if(others.Any(a=>Detail(a).GetProperty("from").GetDateTimeOffset()<x.Until&&Detail(a).GetProperty("until").GetDateTimeOffset()>x.From))
                    throw Error("plant","Equipment already allocated.",409);
                e.Amount=Cost(Positive(x.Rate));break;
            case "HOURS":
                Duty("LEAD");var hire=Need(rows,"HIRE","HOURS");
                var hours=(Detail(hire).GetProperty("until").GetDateTimeOffset()-Detail(hire).GetProperty("from").GetDateTimeOffset()).TotalHours;
                if(r!=hire.Reference||x.Other==null||x.Other<0||Positive(x.Quantity)+x.Other>(decimal)hours)throw Error("hours","Check worked and idle hours.");
                if(x.From!=null||x.Until!=null)throw Error("meter","Record numeric readings, not timestamps.");
                if(x.MeterStart is null or <0||x.MeterEnd==null||x.MeterEnd-x.MeterStart!=x.Quantity)
                    throw Error("meter","Meter increase must match worked hours.");
                e.Quantity=x.Quantity;e.Amount=Cost(hire.Amount!.Value*x.Quantity!.Value);
                return new{active=x.Quantity,disputed=x.Other,order=hire.Id,x.MeterStart,x.MeterEnd};
            case "LABOUR":
                Duty("LEAD");Ref(x.Party);Ref(x.Terms);
                if(x.From==null||x.Until==null||x.From>=x.Until||x.Other is null or <0||x.Other>(decimal)(x.Until.Value-x.From.Value).TotalHours)
                    throw Error("shift","Check assigned crew, attendance and dispute hours.");
                var attendance=await Db.Delivery.IgnoreQueryFilters().Where(v=>v.Kind=="LABOUR"&&v.Reference==r).ToListAsync();
                if(attendance.Any(a=>Detail(a).GetProperty("from").GetDateTimeOffset()<x.Until&&Detail(a).GetProperty("until").GetDateTimeOffset()>x.From))
                    throw Error("attendance","Worker already assigned for this period.",409);
                e.Quantity=(decimal)(x.Until.Value-x.From.Value).TotalHours-x.Other;e.UniqueKey=Key("attendance",x.Id,r,x.From.Value.ToUniversalTime().ToString("O"));break;
            case "SPECIALIST":
                await Manager();Ref(x.Party);Once(rows,"SPECIALIST");
                if(x.Other is null or <0||x.Other>Positive(x.Quantity))throw Error("credit","Check the separately documented credit.");
                e.Amount=Cost(x.Quantity!.Value-x.Other.Value);break;
            case "CREDIT_COST":
                await Manager();
                if(!Sandbox)throw Error("sandbox","Simulation only.",403);
                var invoice=rows.SingleOrDefault(a=>a.Id==x.Target&&a.Kind is "MATCH" or "HOURS" or "SPECIALIST")
                    ??throw Error("invoice","Choose this assignment’s approved cost.");
                if(Positive(x.Quantity)+rows.Where(a=>a.Kind=="CREDIT_COST"&&a.PreviousId==invoice.Id).Sum(a=>a.Amount??0)>invoice.Amount)
                    throw Error("balance","Credit exceeds the remaining obligation.");
                e.PreviousId=invoice.Id;e.Amount=Cost(x.Quantity!.Value);e.UniqueKey=Key("cost-credit",Project,r);break;
            case "CLAIM":
                Contractor(j);Ref(x.Terms);if(x.From==null||x.Until<=x.From||x.Until==null)throw Error("period","Enter the period and mitigation.");
                if(Latest(rows,"CLAIM","RESOLVE_CLAIM")?.Kind=="CLAIM")throw Error("claim","An unresolved notice exists.");
                e.Quantity=Positive(x.Quantity);e.Amount=Cost(e.Quantity.Value*j.Line.Rate);break;
            case "CONTEST":
                Contractor(j);var current=Need(rows,"CLAIM","RESOLVE_CLAIM");Need(rows,"COST","CLAIM");
                Ref(x.Terms);e.PreviousId=current.Id;e.UniqueKey=Key("appeal",current.Id);break;
            case "CLAIM_REVIEW":
                Duty("REVIEWER");var objection=Need(rows,"CONTEST","CLAIM_REVIEW","RESOLVE_CLAIM");
                if(Actor==objection.ActorId||Actor==Need(rows,"COST").ActorId)throw Error("review","Independent reviewer required.",403);
                Ref(x.Terms);e.PreviousId=objection.Id;break;
            case "TIME":case "COST":case "RESOLVE_CLAIM":
                Duty("ISSUER");var claim=Need(rows,"CLAIM","RESOLVE_CLAIM");
                if(x.Kind=="RESOLVE_CLAIM"&&Latest(rows,"CLAIM","CONTEST","CLAIM_REVIEW")?.Kind=="CONTEST")throw Error("appeal","Review the contractor objection first.",409);
                if(x.Kind=="RESOLVE_CLAIM"){Need(rows,"TIME","CLAIM");Need(rows,"COST","CLAIM");}
                if(x.Kind=="COST"&&x.Terms!="DENY")throw Error("cost","Positive entitlement requires a separate signed amendment.");
                e.PreviousId=claim.Id;e.UniqueKey=Key(claim.Id,x.Kind);break;
            case "PUBLISH":
                await Manager();Once(rows,"PUBLISH");
                if(x.Terms is not ("LANE_CLOSURE" or "PEDESTRIAN_DIVERSION" or "NO_CLOSURE"))throw Error("public","Choose a public disruption category.");
                return new{disruption=x.Terms,contact="Project service desk",category=j.Slot.Activity,j.Slot.Start,j.Slot.End,progress=j.Work.Status};
            case "CASE_ACK":case "CASE_RESOLVE":case "CASE_REOPEN":case "CASE_REVIEW":
                await Manager();
                var publication=NeedId(rows,"PUBLISH");
                var ticket=await Db.Tickets.SingleOrDefaultAsync(t=>t.Id==r&&t.PublicationId==publication)??throw Error("case","Choose a mapped case.");
                if(x.Kind=="CASE_REVIEW"){
                    if(ticket.Status!="ACKNOWLEDGED")throw Error("case","Acknowledge the complaint before inspection.");
                    ticket.ResponsibilityReview=Ref(x.Terms);ticket.Revision++;break;
                }
                if(x.Kind=="CASE_RESOLVE"&&ticket.ResponsibilityReview==null)throw Error("case","Review the mapped owner and intervening works first.");
                if(x.Kind=="CASE_REOPEN"){Ref(x.Terms);ticket.ResponsibilityReview=null;}
                ticket.Status=(ticket.Status,x.Kind) switch{("OPEN","CASE_ACK")=>"ACKNOWLEDGED",("ACKNOWLEDGED","CASE_RESOLVE")=>"RESOLVED",
                    ("RESOLVED","CASE_REOPEN")=>"OPEN",_=>throw Error("case","Invalid case transition.",409)};
                ticket.Revision++;break;
            case "TRANSFER_ASSET":
                await Manager();Need(rows,"VERIFY","REVOKE");Once(rows,"TRANSFER_ASSET");
                var recipients=await Db.Delivery.Where(v=>v.Reference==x.Id&&(v.Kind=="RECEIVE_SITE"||v.Kind=="OBJECT"||v.Kind=="WITHDRAW")).ToListAsync();
                var live=recipients.GroupBy(v=>v.ItemId).Select(group=>group.MaxBy(v=>v.Revision)!).ToList();
                var activeEdges=await Db.Set<StageGate>().Where(g=>g.PriorId==x.Id).Select(g=>g.ItemId).ToArrayAsync();
                if(activeEdges.Length==0||activeEdges.Any(id=>!live.Any(v=>v.ItemId==id&&v.Kind=="RECEIVE_SITE"&&v.PreviousId==Need(rows,"VERIFY").Id)))throw Error("receiver","All receivers must accept the current handover.");
                foreach(var receipt in live)if(!await Current(receipt))throw Error("receiver","Revalidate the receiving mandate.");
                if(j.Slot.Status!="RELEASED"||j.Item.Hold!=null||
                   string.IsNullOrWhiteSpace(x.Target)||string.IsNullOrWhiteSpace(x.Party)||string.IsNullOrWhiteSpace(x.Terms)||x.Until==null||x.Until<=Now)
                    throw Error("transfer","Record receiving clearance, final inspection, as-built reference, permit closure, maintenance owner and warranty.");
                break;
            case "LATER_DEFECT":
                Duty("ENGINEER");var transfer=Need(rows,"TRANSFER_ASSET");Ref(x.Party);Ref(x.Terms);
                if(Value(transfer,"party")!=x.Party||!await Db.Plans.AnyAsync(p=>p.OrderId==j.Slot.OrderId&&p.EngineerId==Actor))
                    throw Error("owner","Confirm the assigned engineer and maintenance owner.");
                if(Latest(rows,"LATER_DEFECT","REINSPECT")?.Kind=="LATER_DEFECT")throw Error("repair","Resolve the active repair first.",409);
                e.PreviousId=transfer.Id;
                if(x.Until==null||x.Until<=Now)throw Error("repair","Specify a correction deadline.");
                await Safeguard(j,e.Id);break;
            case "REPAIR":
                Contractor(j);e.PreviousId=Need(rows,"LATER_DEFECT","REPAIR","REINSPECT").Id;
                Ref(x.Terms);break;
            case "REINSPECT":
                Duty("ENGINEER");var repair=Need(rows,"REPAIR","REINSPECT","LATER_DEFECT");Ref(x.Terms);
                if(repair.ActorId==Actor||!await Current(repair)||!await Db.Plans.AnyAsync(p=>p.OrderId==j.Slot.OrderId&&p.EngineerId==Actor))
                    throw Error("repair","Assigned independent reinspection required.",403);
                e.PreviousId=repair.Id;break;
            case "CLOSE":
                Duty("ISSUER");Need(rows,"TRANSFER_ASSET");Once(rows,"CLOSE");
                var pub=Latest(rows,"PUBLISH");
                if(j.Item.Hold!=null||Latest(rows,"LATER_DEFECT","REPAIR","REINSPECT")?.Kind is "LATER_DEFECT" or "REPAIR"||
                    pub!=null&&await Db.Tickets.AnyAsync(t=>t.PublicationId==pub.Id&&t.Status!="RESOLVED")||
                    rows.Where(v=>v.Kind is "MATCH" or "HOURS" or "SPECIALIST").Sum(v=>v.Amount??0)!=rows.Where(v=>v.Kind=="CREDIT_COST").Sum(v=>v.Amount??0))
                    throw Error("account","Open repair, hold, resident issue or outstanding supplier account.");
                if(Net(rows)!=Need(rows,"CERTIFY").Amount||Latest(rows,"CLAIM","RESOLVE_CLAIM")?.Kind=="CLAIM")
                    throw Error("balance","Open account or claim.");
                break;
            default:throw Error("kind","Unknown operation.");
        }
        return x;
    }
    static string NeedId(List<DeliveryEntry> rows,string name)=>Need(rows,name).Id;
}
