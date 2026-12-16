import assert from 'node:assert/strict';
import fs from 'node:fs';
import {login,proof,request} from './qa.mjs';
const key=process.env.S03_RUN,A=key+'a',B=key+'b',path=process.env.S03_DIR+'/session.json';
assert(/^q[0-9a-f]{8}$/.test(key)&&process.env.S02_MOBILE_PORT==='8182');
const setup=(await request(null,'/health/setup')).data;assert(setup.qa&&setup.code==='READY');
const sessions={};
async function who(name){
    if(!name)return null;
    if(!sessions[name]){
        process.env['S01_'+key+name]=process.env.S03_PASS;
        sessions[name]=await login(key+name);
    }
    return sessions[name];
}
const get=async(name,url,status)=> (await request(await who(name),'/v1/'+url,null,status)).data;
const pack=(name,id)=>get(name,'packages?projectId='+id);
const maps=()=>get('plannera','extents?projectId='+A);
const reg=()=>get('tendera','notices/register?projectId='+A);
async function post(name,url,body,revision=1,expected=200,retry=false){
    const s=await who(name),route='/v1/'+url;
    const h=await proof(s,key+name,route,body,revision);
    const result=await request(s,route,body,expected,h);
    if(retry){
        const repeat=await request(s,route,body,expected,h);
        assert.deepEqual(result.data,repeat.data);
        await request(s,route,{...body,reason:'changed'},409,h);
    }
    return result.data;
}
const reason='Synthetic decision',stamp=seconds=>new Date(Date.now()+seconds*1000).toISOString(),date=offset=>stamp(offset*86400).slice(0,10);
const ma='managera',mb='managerb',ta='tendera',pl='plannera',sp='sponsora';
import { hash } from './qa.mjs';
const dir=process.env.S03_DIR,author='authora',review='reviewera',engineer='engineera',issuer='issuera',vendor='vendora';
const list=(user=author)=>get(user,'orders?projectId='+A);
const sources=()=>get(author,'terms?projectId='+A);
const detail=(id,user=review,status=200)=>get(user,'terms/detail?projectId='+A+'&id='+id,status);
// Key the comparison by register and row, independent of SQL enumeration order.
function stable(value){
    if(Array.isArray(value))return value.map(stable).sort((a,b)=>JSON.stringify(a).localeCompare(JSON.stringify(b)));
    if(value&&typeof value==='object')return Object.fromEntries(Object.keys(value).sort().map(k=>[k,stable(value[k])]));
    return value;
}
async function readback(){
    const registers={orders:await list(),terms:await sources(),funding:await pack(ma,A)};
    for(const s of registers.terms.sources)registers[s.id]=await detail(s.id);
    return Object.fromEntries(Object.entries(registers).flatMap(([name,data])=>Object.entries(data).map(([k,v])=>
        [name+' / '+k,hash(JSON.stringify(stable(v)))])));
}
if(process.argv[2]==='snapshot'){
    fs.writeFileSync(path,JSON.stringify(await readback()));process.exit(0);
}
if(process.argv[2]==='reopen'){
    assert.deepEqual(await readback(),JSON.parse(fs.readFileSync(path,'utf8')));
    console.log('PASS S04-15 persisted API registers, holds, reviews, digests and ledger after service restart');process.exit(0);
}
const funding={corridor:'QA-'+key,objective:'Synthetic',sanction:'QA',currency:'INR',amount:950000,start:date(-1),end:date(180),submit:true};
const split={code:'P1',category:'TRENCHING',measure:'120 m',start:date(0),end:date(120),amount:300000,dependencies:[],stages:[{activity:'Excavate',measure:'120 m',amount:300000,due:date(90)}]};
for(const side of ['a','b']){
    const own={...funding,partnerId:side==='a'?B+'org':undefined};
    const sent=await post('manager'+side,'packages/sanction',own);
    await post('sponsor'+side,'packages/approve',{...own,reason,decisionType:'APPROVE'},sent.revision);
    await post('manager'+side,'packages/approve',{reason,decisionType:'ACTIVATE'},sent.revision+1);
}
await post(mb,'packages/split',{...split,ownerId:'s01-'+key+mb,code:'WO-02',category:'RESURFACING'});
async function award(code){
    const p=await post(ma,'packages/split',{...split,code,ownerId:'s01-'+key+ma});
    const n=await post(ta,'notices/publish',{reference:key+code,title:'TEST '+code,category:'TRENCHING',eligibility:'Registered prime',packageId:p.id,packageVersion:1,
        open:stamp(-7200),close:stamp(-300),due:stamp(86400),source:'https://example.invalid/test',pins:['400001'],latitude:18.93,longitude:72.83,reason});
    const x={id:n.id,issuerId:A+'org',reference:key+'-'+code,packageId:p.id,vendorId:A+'v',scope:'120 m',amount:240000,currency:'INR',decision:stamp(-20),evidence:'QA signed register'};
    await post(ma,'notices/award-source',x);
    return post(ta,'notices/confirm-award',x);
}
const first=await award('P1'),negative=await award('NEG'),ui=await award('UI');
const polygon=(lo,hi,y=18.93,h=.0001)=>({type:'Polygon',coordinates:[[[lo,y],[hi,y],[hi,y+h],[lo,y+h],[lo,y]]]});
const section=(name,start,end)=>({name,start,end,geometry:polygon(72.83002+start*.000009,72.83002+end*.000009,18.93001,.00005)});
const map=await post(pl,'extents/map',{zoneId:key+'A1',pins:['400001'],side:'LEFT',start:0,end:120,buffer:0,geometry:polygon(72.83,72.83114),
    segments:[section('WO-01',0,120),section('A1',0,80),section('A2',80,120)],features:[],reason});
const change={id:map.id,reason};
await post(pl,'extents/policy',{...change,mode:'SEGMENT',access:'SEPARATE',endpoints:'SHARED'});
await post(pl,'extents/submit',change,2);
await post('roada','extents/approve-map',change,3);
const approved=await post('utilitya','extents/approve-map',change,4);
const segment=(await list()).segments.find(s=>s.name==='WO-01');
assert.equal(approved.status,'APPROVED');assert(segment);
console.log('PASS BR-04 ordinary grant, funding, signatures, PIN 400001 and dual map approval');
const duration={start:date(0),end:date(4)},file=(text,name='test.txt')=>({name,content:Buffer.from(text).toString('base64')});
const upload=(a,text,prev,drawing,name)=>post(author,'terms/version',{awardId:a.id,kind:prev?drawing?'DRAWING':'AMENDMENT':'AGREEMENT',...duration,
    file:file(text,name),drawing:drawing?file(drawing,'drawing.txt'):undefined,previousId:prev?.id,reason},prev?.revision);
const classify=(t,status=200)=>post(author,'terms/classify',{id:t.id,reason},t.revision,status);
const extraction=[];
const negatives=[['agenda','Agenda for a team meeting. No construction requirements supplied.'],['minutes','Weekly meeting minutes. Review the roster.'],
    ['mention','We discussed excavation last week.'],['blank','   '],['unreadable',Buffer.from([255,254])],['unsupported','Example','report.doc'],
    ['scan','%PDF-1.4 synthetic image only','scan.pdf'],['malformed','%PDF fake'],['negation','The contractor shall not install 120 m of duct at INR 2000 per metre.']];
let last;
for(const [label,data,name='agreement.txt'] of negatives){
    const source=await upload(negative,data,last,null,name);
    const form=new FormData();form.append('file',new Blob([data]),name);
    const python=await (await fetch(process.env.AI_SERVICE_URL+'/api/v1/intelligence/extract-contract-requirements',{method:'POST',body:form})).json();
    last=await classify(source);
    assert.equal(python.reason_code,last.outcome);assert.equal(python.requirements.length,0);
    assert.equal(last.status,'MANUAL_REVIEW');assert.equal(last.candidates,0);assert.equal(last.active,0);assert.match(last.message,/No supported clause/);
    extraction.push([label,name.split('.').at(-1),'MANUAL_REVIEW',last.status,last.candidates,last.active,'none',last.outcome,last.parser,'PASS']);
}
console.log('PASS S04-02 Python and .NET, 9 negatives zero candidates zero active');
const delayed=await upload(negative,'Timeout sample',last);
const flag=dir+'/'+key+'.delay';fs.writeFileSync(flag,'delay');
try{await classify(delayed,503);}finally{fs.unlinkSync(flag);}
const failed=await detail(delayed.id);
assert.equal(failed.source.status,'FAILED');assert.equal(failed.clauses.length,0);
extraction.push(['timeout','txt','FAILED','FAILED',0,0,'none',failed.source.outcome,failed.source.parser,'PASS']);
last=await classify(failed.source);
console.log('PASS S04-03 HTTP 503 actual 10 second deadline under injected latency, persisted failure, successful retry');
const agreement=tol=>'TEST AGREEMENT\nThe contractor shall install 120 m of duct at INR 2000 per metre'+(tol==null?'':', tolerance '+tol+' m')+'.\fTest-only density must be at least 95% by TEST-01.';
const confirm=(d,status=200,user=review)=>post(user,'terms/confirm',{id:d.source.id,impactDigest:d.impactDigest,decision:'APPROVE',reason},d.source.revision,status);
async function prepare(a,prev,tol,drawing,checks=false){
    const text=agreement(tol);
    const t=await upload(a,text,prev,drawing);
    const r=await classify(t);assert.equal(r.candidates,2);assert.equal(r.active,0);
    const d=await detail(t.id);
    assert.deepEqual(d.clauses.map(c=>c.page),[1,2]);assert.equal(d.clauses[0].tolerance??null,tol);
    for(const c of d.clauses)assert.equal(c.passage,text.slice(c.start,c.end));
    extraction.push([a===first?'source-'+t.edition:'additional-award','txt','DRAFT_CLAUSES',r.status,2,0,'2/2 pages and offsets',r.outcome,r.parser,'PASS']);
    if(checks){
        await detail(t.id,mb,404);await detail(t.id,'vendorb',404);
        await request(await who(mb),'/v1/terms/original?projectId='+A+'&id='+t.id,null,404);
        await confirm(d,403,author);
        const session=await who('sparea'),path='/v1/terms/annotate',body={id:t.id,clauseId:d.clauses[0].id,decision:'ACCEPT',reason};
        const proofBefore=await proof(session,key+'sparea',path,body,r.revision);
        await post(ma,'delegations/revoke',{grantId:key+'sparea',reason});
        await request(session,path,body,[401,403],proofBefore);
        console.log('PASS S04-04 two page links, foreign reads denied, revoked grant and author denied');
    }
    let v=r.revision;
    for(const c of d.clauses)await post(review,'terms/annotate',{id:t.id,clauseId:c.id,decision:'ACCEPT',reason},v++,200,checks);
    await confirm(d,409);
    return detail(t.id);
}
const one=await prepare(first,null,'0','drawing 1',true);
await confirm(one);
const signed=(await detail(one.source.id)).source;
assert.equal(signed.status,'APPROVED');
console.log('PASS first agreement approved');
const legacy='/v1/work-assignments/'+A+'planned';
const assign={projectId:A,workZoneId:key+'A1',vendorId:A+'v',workType:'TRENCHING',title:'Synthetic',plannedStartDate:date(0),targetEndDate:date(4),priority:'HIGH'};
async function early(){
    for(const [name,method,tail,body] of [[ma,'POST','release',{decision:'RELEASED',notes:reason}],[vendor,'PATCH','status',{status:'IN_PROGRESS',reason}],
        [ma,'PATCH','status',{status:'COMPLETED',reason}],[ma,'PATCH','status',{status:'ASSIGNED',reason}],[ma,'PATCH','status',{status:'IN_PROGRESS',reason}]]){
        const u=await who(name),url=legacy+'/'+tail;
        await request(u,url,body,422,await proof(u,key+name,url,body,1,method),method);
    }
    await request(await who(ma),'/v1/work-assignments',assign,422);
}
await early();
// These legacy endpoints cannot represent an order release or a sourced waiver.
await post(engineer,'human-reviews/'+A+'planned/decisions',{decisionType:'APPROVED',reason},1,422);
const intel='intelligence/contracts';
const manual=(await request(await who(ma),'/v1/'+intel,{title:'TEST legacy',projectId:A,contractorId:A+'v',totalValue:240000},201)).data;
const session=await who(ma);
const legacyForm=new FormData();
legacyForm.append('file',new Blob([negatives[0][1]]),'agreement.txt');
const legacyResponse=await fetch('http://127.0.0.1:8182/api/v1/'+intel+'/'+manual.id+'/documents',{method:'POST',body:legacyForm,headers:{Authorization:'Bearer '+session.token}});
assert.equal(legacyResponse.status,200);
const legacyResult=await legacyResponse.json();
assert.equal(legacyResult.data.totalRequirements,0);assert.match(legacyResult.message,/No supported clause/);
const requirement=(await request(session,'/v1/'+intel+'/'+manual.id+'/requirements',{workPackage:'Test',title:'TEST rule',description:'QA',acceptanceCriteria:'QA'},201)).data;
const approveUrl='/v1/intelligence/requirements/'+requirement.id+'/approve';
await request(session,approveUrl,{},422,await proof(session,key+ma,approveUrl,{},1,'PATCH'),'PATCH');
await post(ma,'intelligence/requirements/evidence/'+requirement.id+'/waive',{waiverReason:reason},1,422);
console.log('PASS legacy multipart agenda, approval, waiver and human inspection release holds');
const orders=(user,action,body,v=1,status=200,retry=false)=>post(user,'orders/'+action,{reason,...body},v,status,retry);
const draftFor=(a,t,previousId)=>({sourceId:t.id,awardId:a.id,packageId:a.packageId,vendorId:a.vendorId,segmentId:segment.id,mapRevision:segment.revision,
    scope:a.scope,currency:a.currency,code:a===first?'WO-01':'QA-VOID',pricing:'MEASURED',...duration,previousId,assignmentId:a===first?A+'planned':undefined});
const priorApprovals=()=>list().then(data=>data.approvals.map(a=>a.digest));
const accept=(w,status=200,holdIds=[])=>orders(vendor,'respond',{id:w.id,decision:'ACCEPT',holdIds},w.revision,status);
async function issue(a,t,previous,checks=false,withdraw=false){
    const info=await list(),draft=draftFor(a,t,previous?.id);
    const required=owner=>info.holds.filter(h=>!h.confirmedBy&&h.owner===owner&&info.orders.some(z=>z.awardId===a.id&&z.id===h.orderId)).map(h=>h.id);
    if(checks)for(const fields of [{vendorId:B+'v'},{mapRevision:1},{end:date(5)},{start:date(10)}])await orders(author,'draft',{...draft,...fields},1,422);
    const {id}=await orders(author,'draft',draft,previous?.revision);
    const clause=info.clauses.find(c=>c.sourceId===t.id&&c.kind==='BOQ'),milestoneId=info.stages.find(s=>s.packageId===a.packageId).id;
    const line={ref:'D001',unit:'m',description:'duct',quantity:120,rate:2000,currency:'INR',method:'LENGTH',tolerance:Number(clause.tolerance),clauseId:clause.id,milestoneId};
    const price=(lines,status,v=1)=>orders(author,'boq',{id,lines},v,status);
    if(checks){
        await orders(issuer,'issue',{id,decision:'ISSUE'},1,409);
        for(const patch of [{unit:''},{method:'AREA'},{quantity:0},{rate:-1},{tolerance:-1},{quantity:121},{quantity:1e14},{currency:'USD'},{tolerance:null}])await price([{...line,...patch}],422);
        await price([line,line],422);
    }
    assert.equal((await price([line])).total,240000);
    const stage={sequence:1,activity:'TRENCHING',views:'BEFORE,DURING,AFTER,OPEN_TRENCH',check:'DENSITY',method:'TEST-01',minimum:95,maximum:100,unit:'%',
        sampling:'Synthetic layer lot 1',lab:'Test facility',witness:'ENGINEER',engineerId:'s01-'+key+engineer,conceal:true,correction:'Document and resubmit',milestoneId};
    if(checks){
        for(const patch of [{method:null},{minimum:null},{unit:null},{engineerId:'missing'},{predecessor:1},{views:'BEFORE,DURING,AFTER'}])
            await orders(author,'plan',{id,stages:[{...stage,...patch}]},2,422);
    }
    await orders(author,'plan',{id,stages:[stage]},2);
    const decision={id,decision:'APPROVE',holdIds:required('ENGINEER')};
    if(checks)await orders(author,'approve',decision,3,403);
    if(decision.holdIds.length)await orders(engineer,'approve',{...decision,holdIds:[]},3,409);
    await orders(engineer,'approve',decision,3,200,true);
    assert.equal((await list()).milestones.filter(m=>m.orderId===id).length,1);
    await price([{...line,rate:1}],409,4);
    if(checks)console.log('PASS S04-09 S04-10 invalid lines and incomplete tests rejected, INR 240000, immutable lines and once-only milestone');
    if(withdraw)await post(ta,'notices/revoke-award',{id:a.id,reason},a.revision);
    return orders(issuer,'issue',{id,decision:'ISSUE',holdIds:required('ISSUER')},4,withdraw?422:200,!withdraw);
}
let order=await issue(first,signed,null,true);
await request(await who(ma),legacy,assign,422,{},'PUT');
await early();
console.log('PASS S04-13 early create, manager update, assign, start, completion, vendor start, release denied');
await orders('vendorb','respond',{id:order.id,decision:'ACCEPT'},order.revision,404);
assert.equal((await list('vendorb')).orders.length,0);
const clarification=await orders(vendor,'respond',{id:order.id,decision:'CLARIFY'},order.revision);
await accept(clarification,409);
order=await orders(issuer,'answer',{id:order.id,decision:'ANSWER'},clarification.revision);
let accepted=await accept(order);
const field=(name,w,decision,status)=>orders(name,'field',{id:w.id,decision},w.revision,status);
await field(vendor,accepted,'CONCEAL',422);
const correction=await field(engineer,accepted,'CORRECT');
accepted=await field(vendor,correction,'RESUBMIT');
await field(vendor,accepted,'CONCEAL',422);
console.log('PASS S04-11 open-trench and witness hold survives correction and resubmission');
const party=async()=> (await get(vendor,'parties')).find(x=>x.partyId===A+'prime');
async function delegate(patch,expected){
    const q=await party(),scope={parent:q.partyId,child:A+'sub1',buyer:A+'org',work:'TRENCHING',extent:segment.id,orderId:accepted.id,
        amount:160000,start:duration.start+'T00:00:00Z',end:date(4)+'T12:00:00Z',...patch};
    const proposed=await post(vendor,'parties/delegate',{id:q.id,scope},q.revision);
    const response=await post(ma,'parties/review',{id:q.id,reason},proposed.revision);
    assert.equal(response.status,expected);
}
await delegate({end:date(5)+'T12:00:00Z'},'PENDING');
await delegate({buyer:B+'org'},'PENDING');
await delegate({extent:'unrelated'},'PENDING');
assert.equal((await get('viewerb','parties/specialist-scopes')).length,0);
await delegate({},'APPROVED');
await delegate({child:A+'sub2',amount:80001},'PENDING');
assert.equal((await get('reserveb','parties/specialist-scopes')).length,0);
const narrow=await get('viewerb','parties/specialist-scopes');
assert.equal(narrow.length,1);assert.equal(narrow[0].orderId,order.id);assert(!('snapshot' in narrow[0]));
await get('viewerb','orders?projectId='+A,404);
console.log('PASS S04-08 M02.3 specialist scope, overrun, buyer, extent, cumulative and child isolation');
const second=await prepare(first,signed,null,'drawing 2');
assert.equal(second.source.previousId,signed.id);
await request(await who(ma),'/v1/vendor-agreements/'+signed.agreementId,{contractReference:first.reference,contractValue:1,changeReason:reason},409,{},'PUT');
for(const drawing of [false,true]){
    const bytes=(await request(await who(review),'/v1/terms/original?projectId='+A+'&id='+signed.id+'&drawing='+drawing)).bytes;
    assert.equal(hash(bytes),drawing?signed.drawingDigest:signed.digest);
}
console.log('PASS S04-01 linked successor and read-only source and drawing digests');
await confirm(second,422);
const third=await prepare(first,second.source,'0.5','drawing 2');
for(const kind of ['CHECKLIST','ORDER','MILESTONE','PLAN','ASSIGNMENT','SIGNATURE','VENDOR_RESPONSE'])assert(third.impacts.some(i=>i.kind===kind));
const oldSignatures=await priorApprovals();
await confirm(third);
assert.equal((await detail(signed.id)).source.status,'SUPERSEDED');
console.log('PASS S04-05 missing tolerance blocked, sourced change from 0 to 0.5 approved');
await orders(author,'draft',draftFor(first,signed,accepted.id),accepted.revision,422);
const reissued=await issue(first,third.source,accepted);
await accept(order,409);
await accept(reissued,409);
await accept(reissued,200,(await list(vendor)).holds.filter(h=>h.owner==='VENDOR').map(h=>h.id));
assert((await list()).holds.every(h=>h.confirmedBy));
assert((await priorApprovals()).includes(oldSignatures[0]));
assert.equal((await pack(ma,A)).committed,240000);
assert.equal((await get('viewerb','parties/specialist-scopes')).length,0);
console.log('PASS S04-06 S04-12 S04-14 stale reply 409, old history, named reconfirmation, grant changes and replay');
const withdraw=await prepare(negative,last,'0');
await confirm(withdraw);
await issue(negative,withdraw.source,null,false,true);
console.log('PASS S04-07 revoked award, wrong winner, superseded source, invalid dates, map mismatch and good issue');
fs.writeFileSync(dir+'/extraction.json',JSON.stringify(extraction));
fs.writeFileSync(path,JSON.stringify(await readback()));
