import {key,A,B,dir,get,post,who,request,proof,reason} from './s05-base.mjs';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {randomUUID,createHash} from 'node:crypto';
import {execFileSync} from 'node:child_process';

const file=name=>dir+'/'+key+'-'+name+'.json',save=(name,value)=>fs.writeFileSync(file(name),JSON.stringify(value));
const {sites,today,key:run}=JSON.parse(fs.readFileSync(dir+'/sites.json','utf8'));assert.equal(run,key);
const {Earth:a,Cable:b,Surface:c}=sites;
const read=(name,def)=>fs.existsSync(file(name))?JSON.parse(fs.readFileSync(file(name),'utf8')):def;
const digest=data=>createHash('sha256').update(data).digest('hex');
const at=(day,h=9,m=0)=>new Date(Date.parse(today+'T00:00:00+05:30')+((day*24+h)*60+m)*60000).toISOString();
const clock=(...args)=>fs.writeFileSync(process.env.S05_CLOCK,at(...args));
const tasks=[],trials=read('races',[]),matrix=read('permits',[]);
const win=(s,day,start=540,end=start+30,part='FULL')=>({orderId:s.id,orderRevision:s.rev,vendorId:s.vendor,activity:s.activity,
    segmentId:s.segments[part],mapRevision:s.mapRevision,mode:s.mode,start:at(day,0,start),end:at(day,0,end),timeZone:'Asia/Kolkata'});
const all=(role='managera')=>get(role,'reservations?projectId='+key+role.at(-1));
const actor=(s,role)=>role+s.side;
const opId=()=>randomUUID();
function sql(statement){
    const guard="SET NOCOUNT ON; IF DB_NAME()<>'InfraPulse_S05_Sandbox' OR SERVERPROPERTY('InstanceName')<>'SQLEXPRESS' OR SERVERPROPERTY('ProductMajorVersion')<>'16' OR CONVERT(nvarchar(128),SERVERPROPERTY('MachineName'))<>HOST_NAME() OR NOT EXISTS(SELECT 1 FROM sys.extended_properties WHERE name='InfraPulseFixture' AND value='S05-v1') THROW 51000,'QA_ONLY',1; ";
    return execFileSync('sqlcmd',['-S','.\\SQLEXPRESS','-d','InfraPulse_S05_Sandbox','-E','-C','-b','-h','-1','-W','-s',',','-Q',guard+statement],{encoding:'utf8'}).trim();
}
const safe=x=>{assert(/^[a-zA-Z0-9-]+$/.test(x));return "'"+x+"'"};
function evidence(ops){
    const keys=ops.map(safe).join(',');
    return sql("select (select count(*) from controlled_history where Operation in ("+keys+")),(select count(*) from audit_events where JSON_VALUE(event_payload,'$.operation') in ("+keys+"))").split(',').map(Number);
}
const grants=read('grants',{});
async function prepare(user,path,data,v=1,op=opId()){
    const s=await who(user),url='/v1/'+path;
    const headers=await proof(s,grants[user]||key+user,url,data,v,'POST',op);
    return {op,run:async(port=8196,body=data)=>{
        const r=await fetch('http://127.0.0.1:'+port+'/api'+url,{method:'POST',headers:{...headers,Authorization:'Bearer '+s.token,'Content-Type':'application/json'},
            body:JSON.stringify(body),signal:AbortSignal.timeout(120000)});
        const json=await r.json();
        return {status:r.status,data:json.data,msg:json.message};
    }};
}
async function send(user,path,body,revision=1,expected=200){
    const r=await (await prepare(user,path,body,revision)).run();
    assert.equal(r.status,expected,path+' '+r.status+' '+r.msg);return r.data;
}
const pv=(s,w,status=200)=>send(actor(s,'planner'),'reservations/check',w,s.rev,status);
const book=(s,w,status=200)=>send(actor(s,'planner'),'reservations/reserve',{window:w,reason},s.rev,status);
const move=(s,old,windows,status=200)=>send(actor(s,'manager'),'reservations/reschedule',{id:old.id,windows,reason},old.revision,status);
const act=(s,op,o,status=200,evidence)=>send(actor(s,'lead'),'reservations/'+op,{id:o.id,reason,evidence},o.revision,status);
const cancel=(s,r,expected=200)=>send(actor(s,'manager'),'reservations/cancel',{id:r.id,reason},r.revision,expected);
const validate=(s,w,status=200)=>send(actor(s,'lead'),'permits/validate',w,s.rev,status);
const verify=(s,p)=>send(actor(s,'verifier'),'permits/verify',{id:p.id,decision:'VERIFY',reason},p.revision);
const source=name=>{const raw=Buffer.from('QA TEST ONLY '+name);return {source:name,fileName:'synthetic.txt',content:raw.toString('base64'),digest:digest(raw)}};
function application(s,kind,ref,day,until,part='FULL',prior=null,opens='09:00:00',closes='12:00:00'){
    const name=key+'-'+ref;
    return {window:win(s,day,0,(until-day)*1440,part),issuerId:key+s.side+'org',kind,reference:name,opens,closes,
        conditions:'QA authorised test only',lead:s.lead,file:source(name+'-'+(prior?.edition||0)),reason,previousId:prior?.id};
}
const record=(s,obj,v=1,status=200)=>send(actor(s,'coordinator'),'permits/record',obj,v,status);
async function permit(s,kind,ref,day,until,part='FULL',prior=null,opens,closes){
    return verify(s,await record(s,application(s,kind,ref,day,until,part,prior,opens,closes),prior?.revision));
}
const withdraw=(s,p)=>send(actor(s,'verifier'),'permits/withdraw',{id:p.id,reason,decision:'WITHDRAWN'},p.revision);
const mode=process.argv[2], brief=(user='managera')=>get(user,'execution?projectId='+A);
const slots=read('slots',{});
async function once(name,fn){
    if(!slots[name]){slots[name]=await fn()||true;save('slots',slots);console.log('PASS',name)}
    return slots[name];
}
if(mode==='book'){
    clock(0,8);
    for(const [name,s] of Object.entries(sites)){
        await once('policy'+name,()=>send('managera','permits/policy',{orderId:s.id,orderRevision:s.rev,lead:s.lead,types:['ROAD'],reason},s.rev));
        const p=await once('file'+name,()=>record(s,application(s,'ROAD',name,0,20)));
        await once('permit'+name,()=>verify(s,p));
        for(let day=1;day<=(s===a?12:3);day++){
            const start=s===a?540:s===b?600:660;
            await once(name+day,()=>book(s,win(s,day,start,start+60)));
        }
    }
    console.log('Available', (await brief()).choices.length);
}
if(mode==='probe'){
    const v=await brief();console.log(v.choices.length,v.choices[0],v.items.map(x=>[x.status,x.revision,x.limit,x.assignmentCode]));
}

const job=async name=>(await brief()).items.find(j=>j.bookingId===slots[name].id);
const form=async name=>{
    const b=slots[name],r=(await brief()).choices.find(x=>x.bookingId===b.id);
    assert(r,'Choose an unused booking '+name);
    return {bookingId:b.id,orderId:r.orderId,zoneId:r.zoneId,vendorId:r.vendorId,lineId:r.lineId,priority:'HIGH',reason};
};
const verifyOutcome=(label,r,status)=>{
    console.log(label,r.status,r.data?.code||r.msg);
    assert.equal(r.status,status,label+' '+r.msg);return r.data;
};
const actOn=async (role,j,op,fields={},status=200)=>{
    const call=await prepare(role,'execution/'+op,{id:j.id,reason,...fields},j.revision);
    return verifyOutcome(role+' '+op,await call.run(),status);
};
const execute=async(role,name,...args)=>actOn(role,await job(name),...args);
const allocate=async(name,accept=true)=>{
    let j=await job(name);
    if(!j){
        const b=slots[name];await send('managera','execution/allocate',await form(name),b.revision);
        j=await job(name);
    }
    if(accept&&j.status==='ASSIGNED')await actOn('vendor'+j.vendorId.at(-2),j,'accept');
    return job(name);
};
async function legacy(j,role){
    const user=await who(role),url='/v1/work-assignments/'+j.assignmentId+'/status',body={status:'IN_PROGRESS',reason};
    const headers=await proof(user,key+role,url,body,1,'PATCH');
    const r=await request(user,url,body,422,headers,'PATCH');assert.match(r.message,/permit/i);
    console.log('PASS direct PATCH',r.status,r.message);
}
async function pristine(name){
    const j=await job(name);
    const n=sql("select count(*) from site_events where Action='STARTED' and ItemId="+safe(j.id));
    assert(j.status==='ACCEPTED'&&!j.started&&j.hours.length===0&&j.booking!=='OCCUPIED'&&n==='0');
}
if(mode==='check'){
    clock(5,9,1);
    await once('Expiry',()=>book(a,win(a,20,540,600)));
    const j=await allocate('Expiry');
    clock(20,9,1);
    await legacy(j,'vendora');
    const denial=await actOn('vendora',j,'start',{},422);
    assert(!denial.ready&&/permit/i.test(denial.next)&&denial.correlationId);await pristine('Expiry');
    console.log('PASS expired permit, no start or occupancy');
    clock(5,9,1);
    await book(b,win(b,5,550,580),409);
    await once('Parallel',()=>book(c,win(c,5,550,580)));
    for(const prop of ['vendorId','orderId','zoneId','lineId']){
        const x=await form('Earth5');x[prop]='invalid';
        await send('managera','execution/allocate',x,1,422);
        console.log('PASS invalid',prop);
    }
    const e=await allocate('Earth5');
    const yes=await actOn('vendora',e,'check');assert(yes.ready,yes.next);
    await actOn('vendorb',e,'start',{},404);
    await actOn('managera',e,'start',{},403);
    await actOn('vendora',e,'pause',{},409);
    await actOn('managera',e,'freeze');
    await actOn('vendora',e,'start',{},409);
    const no=await execute('vendora','Earth5','start',{},422);assert.equal(no.code,'HOLD');
    await pristine('Earth5');await execute('managera','Earth5','clear');
    console.log('PASS compatible parallel booking, conflict, scoped isolation, stale and held starts');
}


const runPair=async(label,left,right,expected=[200,409])=>{
    const pair=await Promise.all([left,right]);
    const results=await Promise.all(pair.map((c,i)=>c.run(8196+i)));
    const status=results.map(r=>r.status);
    console.log('pair',label,...status);
    assert.deepEqual(status.slice().sort(),expected,label+' '+JSON.stringify(results.map(r=>r.msg)));
    return {pair,results};
};
const command=(user,j,op,fields={},id)=>prepare(user,'execution/'+op,{id:j.id,reason,...fields},j.revision,id);
const shift={quantity:4,unit:'m',crew:'Earth team',plant:'Loader',batch:'A1',weather:'Fine',obstruction:'Delayed arrival',handover:'Barriers in place',idleMinutes:2};
if(mode==='race'){
    clock(5,9,2);
    const e=await job('Earth5');
    if(!e.started){
        const f=await command('vendora',e,'start',{},process.env.S05_ROLLBACK_OP);
        verifyOutcome('rollback',await f.run(),503);await pristine('Earth5');assert.deepEqual(evidence([f.op]),[0,0]);
        const {pair,results}=await runPair('start',command('vendora',e,'start'),command('vendora',e,'start'));
        const n=results.findIndex(r=>r.status===200);
        const win=pair[n];assert.deepEqual((await win.run(8197)).data,results[n].data);
        assert.equal((await win.run(8196,{id:e.id,reason:'different'})).status,409);
        assert.deepEqual(evidence(pair.map(c=>c.op)),[1,1]);
        assert.equal(sql("select count(*) from work_intervals where ItemId="+safe(e.id)+" and StopAt IS NULL"),'1');
        console.log('PASS one interval, one receipt and audit, rollback, replay, changed body');
    }
    await execute('vendora','Earth5','start',{},409);
    await execute('leada','Earth5','start',{},403);
    const active=await job('Earth5');
    if(active.hours.length===1){
        clock(5,9,12);
        if(active.open){
            await actOn('vendora',active,'report',{...shift,quantity:-1},422);
            await actOn('vendora',active,'report',{...shift,unit:'kg'},422);
            await actOn('vendora',active,'report',{...shift,idleMinutes:10},422);
            await actOn('vendora',active,'pause');
        }
        await execute('vendora','Earth5','pause',{},409);
        clock(5,9,10);await execute('vendora','Earth5','resume',{},409);
        clock(5,9,42);
        const resume=await command('vendora',await job('Earth5'),'resume');
        await runPair('same resume',resume,resume,[200,200]);
        assert.deepEqual(evidence([resume.op]),[1,1]);
    }
    clock(5,9,51);
    const v=()=>job('Earth5');
    let r=await v();assert.equal(r.pausedMinutes,30);assert.equal(r.hours.length,2);
    if(!r.reports.length)await actOn('vendora',r,'draft',shift);
    r=await v();if(r.reports[0].state==='Draft'){
        assert(r.reported===0&&r.open);
        await actOn('vendora',r,'report',{...shift,quantity:42});
    }
    r=await v();
    await actOn('vendora',r,'report',shift,409);
    if(r.reports[0].quantity===42&&r.reports[0].state==='Submitted'){
        const f={shiftId:r.reports[0].id};
        await actOn('vendora',r,'confirm',f,403);
        await actOn('leada',r,'return',{...f,reason:'Entry mismatch, recheck field quantity'});
        await actOn('leada',r,'confirm',f,409);
    }
    r=await v();
    if(r.reports[0].state==='Returned')await actOn('vendora',r,'correct',{...shift,shiftId:r.reports[0].id,quantity:40});
    r=await v();
    if(r.reports[0].state==='Submitted'){
        const f={shiftId:r.reports[0].id};
        await runPair('review',command('leada',r,'confirm',f),command('leada',r,'return',f));
        r=await v();
        if(r.reports[0].state==='Returned'){
            await actOn('vendora',r,'correct',{...shift,shiftId:r.reports[0].id,quantity:40});
            r=await v();await actOn('leada',r,'confirm',{shiftId:r.reports[0].id});
        }
    }
    r=await v();assert.equal(r.confirmed,40);assert.equal(r.reported,40);assert(r.reports.some(s=>s.quantity===42&&s.state==='Returned'));
    if(r.status!=='SUBMITTED_FOR_REVIEW')await actOn('vendora',r,'submit');
    const row=(await all()).bookings.find(x=>x.id===r.bookingId);
    if(row.status==='OCCUPIED')await act(a,'release',row,200,'Synthetic site vacated');
    console.log('PASS 42 returned, 40 confirmed once, shift total, draft, timing and competing review');
}


if(mode==='profile'){
    clock(0,8);
    const e=await allocate('Earth6',false),f=await allocate('Earth7',false),g=await allocate('Earth8',false);
    const edge=(x,y)=>({prior:y.id});
    const link=(j,prior)=>command('plannera',j,'link',{prior});
    if(!f.predecessors.includes(e.id)){
        await runPair('opposite links',link(f,e.id),link(e,f.id),[200,422]);
    }
    await execute('plannera','Earth6','link',{prior:e.id},422);
    await execute('plannera','Earth6','link',{prior:'missing'},404);
    await execute('plannera','Earth6','link',{prior:g.id},422);
    await execute('plannera','Earth7','link',{prior:e.id},409);
    await execute('vendora','Earth8','link',{prior:f.id},403);
    for(const prior of [f.id,e.id])if(!(await job('Earth8')).predecessors.includes(prior))await execute('plannera','Earth8','link',{prior});
    await execute('plannera','Earth6','link',{prior:g.id},422);
    await allocate('Earth8');
    clock(8,9,1);
    const refuse=await execute('vendora','Earth8','start',{},422);
    assert.equal(refuse.code,'RECEIVER');
    await pristine('Earth8');
    await execute('managera','Earth6','freeze');
    assert((await job('Earth8')).hold);
    await execute('vendora','Earth8','start',{},422);
    for(const n of ['Earth6','Earth7','Earth8'])await execute('managera',n,'clear');
    console.log('PASS predecessor constraints, transitive freeze and missing receiving clearance');
    clock(0,8);
    const a1=await job('Earth1'),c1=await allocate('Cable1',false),s1=await allocate('Surface1',false);
    for(const [name,prior] of [['Cable1',a1.id],['Surface1',c1.id],['Surface1',a1.id]]){
        if(!(await job(name)).predecessors.includes(prior))await execute('plannera',name,'link',{prior});
    }
    for(const [name,role,h] of [['Cable1','vendorb',10],['Surface1','vendorc',11]]){
        const item=await allocate(name);clock(1,h,1);
        assert.equal((await actOn(role,item,'start',{},422)).code,'RECEIVER');
        await legacy(item,role);await pristine(name);
        const data=await brief(role);assert(data.items.every(j=>j.vendorId===item.vendorId));
        console.log('PASS',name,'cross-vendor receiver refusal and privacy');
    }
    clock(0,8);
    const x=await allocate('Earth9');
    if(x.booking==='RESERVED')await cancel(a,slots.Earth9);
    clock(9,9,1);
    await execute('vendora','Earth9','start',{},409);await pristine('Earth9');
    const v=await allocate('Earth10');clock(10,9,1);
    const quote={quantity:12,unit:'m'};
    if(!v.variations.length)await actOn('vendora',v,'quote',quote);
    await execute('vendora','Earth10','start',{},422);
    const first={instruction:'WR-QA01',quote:1};
    await execute('vendora','Earth10','authorise',first,403);
    await execute('issuera','Earth10','authorise',{...first,instruction:'verbal'},422);
    await execute('issuera','Earth10','decline',first);
    await execute('vendora','Earth10','quote',{...quote,quantity:8});
    await execute('issuera','Earth10','authorise',first,409);
    const officer=await command('issuera',await job('Earth10'),'authorise',{quote:2,instruction:'WR-QA02'});
    await runPair('written decision replay',officer,officer,[200,200]);
    const current=await job('Earth10');
    assert.deepEqual(current.variations.map(i=>[i.state,i.extra,i.amount]),[['SignedHeld',8,16000],['Rejected',12,24000]]);
    assert.equal(current.limit,120);
    await actOn('vendora',current,'start',{},422);await pristine('Earth10');
    console.log('PASS cancelled slot, unsigned and stale revisions, INR 24000 declined, INR 16000 signed held');
}


if(mode==='boundary'){
    clock(11,9,1);
    const x=await allocate('Earth11');
    if(!x.started){
        await actOn('vendora',x,'start');
    }
    let j=await job('Earth11');
    if(j.open){clock(11,9,4);await actOn('vendora',j,'pause')}
    j=await job('Earth11');
    if(!(await all()).permits.some(p=>p.reference===key+'-Earth'&&p.status==='WITHDRAWN')){
        assert((await actOn('vendora',j,'check')).ready);
        await withdraw(a,slots.permitEarth);
        const w=await job('Earth11');assert.equal(w.holds.filter(k=>k==='WITHDRAWN').length,1);assert.equal(w.booking,'OCCUPIED');
        await execute('vendora','Earth11','resume',{},422);
        console.log('PASS stale resume blocked after withdrawal, one assessment, occupancy retained');
    }
    const live=(await all()).permits.filter(p=>p.reference===key+'-Earth').sort((l,r)=>r.edition-l.edition)[0];
    if(live.status==='WITHDRAWN')await permit(a,'ROAD','Earth',11,44,'FULL',live);
    const tasks=(await all()).tasks.filter(t=>t.bookingId===x.bookingId&&t.status!=='RESOLVED');
    for(const t of tasks){
        let row=t;
        if(!row.acknowledgedAt)row=await send('leada','permits/response',{id:t.id,decision:'ACKNOWLEDGE',reason},t.revision);
        await send('leada','permits/response',{id:t.id,decision:'RESOLVE',reason},row.revision);
    }
    clock(11,9,34);
    j=await job('Earth11');
    if(j.hours.length===1)await actOn('vendora',j,'resume');
    clock(11,9,55);j=await job('Earth11');
    if(j.open)await actOn('vendora',j,'report',{...shift,quantity:1});
    j=await job('Earth11');
    if(!j.confirmed)await actOn('leada',j,'confirm',{shiftId:j.reports[0].id});
    if(j.status!=='SUBMITTED_FOR_REVIEW')await execute('vendora','Earth11','submit');
    const row=(await all()).bookings.find(r=>r.id===x.bookingId);
    if(row.status==='OCCUPIED')await act(a,'release',row,200,'Site clear');
    console.log('PASS renewed permit, independent assessment, resume, separate clearance');
}
function summary(){
    return sql("select e.Id,e.Revision, i.Version, b.Status, (select count(*) from work_intervals h where h.ItemId=e.Id), (select count(*) from crew_shifts s where s.ItemId=e.Id), (select count(*) from site_events s where s.ItemId=e.Id), (select count(*) from site_notices n join site_events s on s.Id=n.EventId where s.ItemId=e.Id) from execution_bindings e join dispatch_items i on i.Id=e.Id join reservations b on b.Id=e.BookingId where e.ProjectId="+safe(A)+" order by e.Id");
}
if(mode==='snapshot'||mode==='reopen'){
    const jobs=(await brief()).items;
    const snapshot={rows:summary(),data:jobs.map(i=>[i.id,i.status,i.booking,i.reported,i.confirmed,i.hours.length,i.reports.length,i.hold??null,i.variations]).sort((x,y)=>x[0].localeCompare(y[0]))};
    if(mode==='snapshot')save('persistence',snapshot);else assert.deepEqual(snapshot,read('persistence'));
    console.log('PASS',mode,jobs.length,'jobs and SQL state',digest(snapshot.rows));
}


if(mode==='stress'){
    clock(12,9,1);
    await once('ExpiryRenewed',()=>book(a,win(a,45,540,600)));
    await allocate('ExpiryRenewed');
    console.log('PASS independent expired window after renewal');
}


const delivered=async(role='vendora',name='Earth5')=>{
    const daily=await job(name);
    const all=(await get(role,'delivery?projectId='+A)).items;
    return all.find(j=>j.id===daily.id);
};
const dayData=async(user='vendora')=>(await get(user,'delivery?projectId='+A)).items;
const decide=async(user,obj,kind,data={},expected=200)=>{
    const call=await prepare(user,'delivery/record',{id:obj.id,reason:'Synthetic site record only',kind,...data},obj.revision);
    const out=await call.run();return verifyOutcome(user+' '+kind,out,expected);
};
if(mode==='chain'){
    const target=(await job('Earth5')).id;
    const item=async(role='vendora')=>(await dayData(role)).find(i=>i.id===target);
    const record=async(role,kind,fields={},expected)=>decide(role,await item(),kind,fields,expected);
    const sample=(label)=>execFileSync('.venv/Scripts/python.exe',['-c',[
        'import sys,cv2,numpy as np',
        'a=np.full((768,1024,3),218,np.uint8)',
        'r=np.random.default_rng(int(sys.argv[1]))',
        'for i in range(150):',
        ' x,y=r.integers(0,[1024,768]);cv2.rectangle(a,(int(x),int(y)),(int(x+75),int(y+64)),(35,75,50),3)',
        'cv2.putText(a,"SYNTHETIC QA "+sys.argv[1],(100,390),0,2,(0,0,0),6)',
        'sys.stdout.buffer.write(cv2.imencode(".png",a)[1].tobytes())'
    ].join('\n'),String(label)],{maxBuffer:8000000});
    async function photo(label,view){
        const j=await item(),raw=sample(label),ticket=j.entries.filter(e=>e.kind==='CHALLENGE').at(-1);
        const body={id:target,reason:'QA test pattern, no field claim',ticket:ticket.id,view,image:raw.toString('base64'),digest:digest(raw),
            captured:new Date().toISOString(),live:false,lat:13.08008,lon:80.2704,accuracy:2,age:1};
        const action=await prepare('vendora','delivery/capture',body,j.revision);
        const first=verifyOutcome('advisory '+view,await action.run(),200);
        assert.deepEqual((await action.run()).data,first);
        const last=(await item()).entries.at(-1);
        assert.equal(last.details.digest,body.digest);
        assert.equal(last.details.review.assessment,'Indeterminate');
        const url='/v1/delivery/original?projectId='+A+'&id='+last.photoId;
        assert.equal(digest((await request(await who('vendora'),url)).bytes),body.digest);
        await request(await who('vendorb'),url,null,404);
        console.log('PASS scoped photo, advisory, original and replay',view,last.details.rev,last.details.inside);
    }
    let j=await item();
    const has=(j,k)=>j.entries.some(e=>e.kind===k);
    if(!has(j,'VERIFY')){
        if(!has(j,'CHALLENGE'))await record('vendora','CHALLENGE');
        j=await item();
        if(j.entries.length===1)await record('reviewera','EXCEPTION',{reference:'QA site'},422);
        for(const [n,view] of j.due.entries()){
            if(!j.entries.find(e=>e.kind==='PHOTO'&&e.reference===view))await photo(n,view);
        }
        const lab={reference:'DENSITY',party:'QA',batch:'A1',terms:'TEST-01',target:'QA sample 01',unit:'%',quantity:94};
        j=await item();
        if(!has(j,'DEFECT')){
            if(!has(j,'EXCEPTION'))await record('reviewera','EXCEPTION',{reference:'QA witness 1',quantity:92,terms:'Independent field record'});
            await record('engineera','TEST',{...lab,batch:'wrong'},422);
            await record('engineera','TEST',lab);
            await record('engineera','VERIFY',{reference:'QA-early'},409);
        }
        j=await item();if(!has(j,'APPEAL'))await record('vendora','APPEAL');
        j=await item();if(!has(j,'REASSESS'))await record('reviewera','REASSESS',{reference:'QA retest required'});
        j=await item();if(j.entries.filter(e=>e.kind==='CHALLENGE').length<2)await record('vendora','CHALLENGE');
        j=await item();if(j.entries.filter(e=>e.kind==='PHOTO').length===j.due.length)await photo(42,'AFTER');
        j=await item();if(j.entries.filter(e=>e.kind==='EXCEPTION').length<2)await record('reviewera','EXCEPTION',{reference:'QA witness 2',quantity:85,terms:'Retest observed'});
        j=await item();if(!has(j,'TEST'))await record('engineera','TEST',{...lab,target:'QA retest 02',quantity:97});
        await record('vendora','VERIFY',{reference:'QA self'},403);
        await record('engineera','VERIFY',{reference:'QA independent'});
    }
    j=await item();assert.equal(j.entries.filter(e=>e.kind==='VERIFY').length,1);
    assert.equal(j.simulatedPaid,0);assert.equal(j.dailyConfirmed,40);
    console.log('PASS evidence revision, failed 94, appeal, new evidence, 97 retest, independent verification');
}


if(mode==='proof'){
    const prior=await job('Earth5');clock(12,9,1);
    await once('Handover',()=>book(a,win(a,13,540,600)));
    const j=await allocate('Handover',false);
    if(!j.predecessors.includes(prior.id))await actOn('plannera',j,'link',{prior:prior.id});
    await allocate('Handover');
    clock(13,9,1);
    const handover=async()=>job('Handover');
    const roleLog=async()=> (await dayData('roada')).find(i=>i.id===j.id);
    const f={reference:prior.id};
    if(!(await roleLog()).entries.some(e=>e.kind==='RECEIVE_SITE')){
        await execute('vendora','Handover','start',{},422);
        if(!(await roleLog()).entries.some(e=>e.kind==='OBJECT'))await decide('roada',await handover(),'OBJECT',{...f,terms:'Verify site',until:at(14)});
        await execute('vendora','Handover','start',{},422);
        await decide('roada',await handover(),'RECEIVE_SITE',{...f,terms:'QA joint inspection and closure'});
    }
    assert((await execute('vendora','Handover','check')).ready);
    console.log('PASS receiver objection, reconfirmation and eligible segment');
    clock(12,9,1);
    const item=async(role='managera')=>(await dayData(role)).find(i=>i.id===prior.id);
    async function run(role,kind,fields={},status=200){
        const obj=await item();
        if(status===200&&obj.entries.some(e=>e.kind===kind))return;
        return decide(role,obj,kind,{reference:'QA-'+kind,...fields},status);
    }
    for(const [party,rate] of [['Synthetic supplier',500],['Alternate supplier',530]]){
        if(!(await item()).entries.some(e=>e.kind==='QUOTE'&&e.reference===party)&&!(await item()).entries.some(e=>e.kind==='PURCHASE'))
            await decide('leada',await item(),'QUOTE',{reference:party,party,rate,terms:'QA offer'});
    }
    await run('leada','PURCHASE',{quantity:100,party:'Synthetic supplier',terms:'Compare offers E and F',until:at(19),rate:500});
    await run('managera','ORDER');
    await run('leada','RECEIVE',{quantity:96,other:4,batch:'LOT1',terms:'QA accepted portion'});
    await run('leada','ISSUE',{quantity:93,batch:'LOT1'},422);
    await run('leada','ISSUE',{quantity:20,batch:'LOT1'});
    await run('managera','MATCH',{quantity:100});
    await run('managera','HIRE',{reference:'QA-'+key,from:at(12,9),until:at(12,17),party:'Synthetic equipment',terms:'Operator with fuel, idle excluded',rate:1000});
    await run('leada','HOURS',{reference:'QA-'+key,quantity:6,other:2,meterStart:10,meterEnd:16});
    await run('leada','LABOUR',{from:at(12,9),until:at(12,17),party:'Test agency',terms:'Work gang 1',other:2});
    await run('managera','SPECIALIST',{party:'Test duct supplier',quantity:84000,other:50000});
    await run('managera','PUBLISH',{terms:'LANE_CLOSURE'});
    const entries=(await item()).entries,amount=kind=>entries.find(e=>e.kind===kind)?.amount;
    assert.equal(amount('MATCH'),46000);assert.equal(amount('HOURS'),6000);assert.equal(amount('SPECIALIST'),34000);
    console.log('PASS 92 matched, 6 worked and 2 held, 34000 specialist due');
    const pub=entries.find(e=>e.kind==='PUBLISH');
    const pages=await request(null,'/v1/community');const summary=pages.data.find(x=>x.id===pub.id);
    assert(summary&&!JSON.stringify(summary).includes(key)&&!JSON.stringify(summary).includes('amount'));
    const info={publicationId:pub.id,description:'Synthetic obstruction',latitude:13.08008,longitude:80.2704};
    await request(null,'/v1/community',{...info,latitude:0},422);
    const opened=await request(null,'/v1/community',info);
    const track=async()=> (await request(null,'/v1/community/track',{reference:opened.data.reference,proof:opened.data.proof})).data;
    assert.deepEqual(await track(),{status:'OPEN'});
    const ticket=(await item()).tickets.find(t=>t.status==='OPEN');
    for(const [kind,status] of [['CASE_ACK','ACKNOWLEDGED'],['CASE_RESOLVE','RESOLVED'],['CASE_REOPEN','OPEN']]){
        if(kind==='CASE_RESOLVE')await decide('managera',await item(),'CASE_REVIEW',{reference:ticket.id,terms:'Checked ownership and later works'});
        await decide('managera',await item(),kind,{reference:ticket.id,terms:'QA resident review'});assert.deepEqual(await track(),{status});
    }
    assert(!(await item('vendora')).tickets.length);
    console.log('PASS redacted publication, mapped case, private tracking, resolution and reopening');
}


if(mode==='repeat'){
    const trials=read('execution-trials',[]);
    for(let day=14;day<=33;day++){
        if(day===20)continue; // retained expiry control
        if(trials.some(t=>t.day===day))continue;
        clock(day,8);
        const left='StartRace'+day,right='PlanRace'+day;
        await once(left,()=>book(a,win(a,day,540,600)));
        await once(right,()=>book(c,win(c,day,600,660)));
        const first=await allocate(left,false),second=await allocate(right,false);
        if(!second.predecessors.includes(first.id)){
            const pair=await runPair('opposite links '+day,command('plannera',second,'link',{prior:first.id}),command('plannera',first,'link',{prior:second.id}),[200,422]);
            assert.deepEqual(evidence(pair.pair.map(c=>c.op)),[1,1]);
        }
        assert((await job(right)).predecessors.includes(first.id));
        assert(!(await job(left)).predecessors.includes(second.id));
        clock(day,9,1);
        const j=await allocate(left);
        if(!j.started){
            const writers=await Promise.all([command('vendora',j,'start'),command('vendora',j,'start')]);
            const [one,two,duplicate]=await Promise.all([writers[0].run(),writers[1].run(8197),writers[0].run(8197)]);
            assert.equal(duplicate.status,one.status);
            assert.deepEqual([one.status,two.status].sort(),[200,409]);
            assert.deepEqual(evidence(writers.map(w=>w.op)),[1,1]);
            save('outcome'+day,[one.status,two.status,duplicate.status]);
        }
        clock(day,9,20);
        const s=await job(left);
        assert.equal(s.hours.length,1);
        if(s.open)await actOn('vendora',s,'report',{...shift,quantity:0,obstruction:'Synthetic no-production concurrency control'});
        const check=await job(left);
        if(check.reports[0].state==='Submitted')await actOn('leada',check,'confirm',{shiftId:check.reports[0].id});
        if(check.status!=='SUBMITTED_FOR_REVIEW')await execute('vendora',left,'submit');
        const row=(await all()).bookings.find(r=>r.id===j.bookingId);
        if(row.status==='OCCUPIED')await act(a,'release',row,200,'QA vacated after race');
        const id=safe(j.id);
        const state=sql("select (select count(*) from work_intervals where ItemId="+id+"),(select count(*) from site_events where ItemId="+id+" and Action='STARTED'),(select count(*) from occupancy_events where BookingId="+safe(row.id)+" and Kind='OCCUPIED'),(select count(*) from stage_gates where ItemId="+safe(second.id)+" and PriorId="+id+")");
        assert.equal(state,'1,1,1,1');
        const outcome=read('outcome'+day);assert(outcome);
        trials.push({day,status:outcome,state});save('execution-trials',trials);
        console.log('PASS race',day,outcome,state);
    }
    assert.equal(trials.length,19);clock(12,9,1);
}

if(['backdrop','final','inspect'].includes(mode)){
    const all=await dayData('managera');
    const commandState=sql("select d.ItemId,d.Kind,d.Revision,d.Amount,d.Quantity from delivery_journal d join execution_bindings r on d.ItemId=r.Id where r.ProjectId="+safe(A)+" order by d.ItemId,d.Revision");
    const numbers=sql("select (select count(*) from site_photos p join execution_bindings r on p.ItemId=r.Id where r.ProjectId="+safe(A)+"),(select count(*) from delivery_journal d join execution_bindings r on d.ItemId=r.Id where r.ProjectId="+safe(A)+"),(select count(*) from controlled_history where ProjectId="+safe(A)+" and Kind like 'Execution.%'),(select count(*) from controlled_history h where h.ProjectId="+safe(A)+" and h.Kind like 'Execution.%' and not exists (select 1 from audit_events a where JSON_VALUE(a.event_payload,'$.operation')=h.Operation))");
    const snap={state:digest(summary()),decisions:digest(commandState),numbers,jobs:all.length,paid:all.reduce((s,j)=>s+j.simulatedPaid,0)};
    console.log('SQL and API',snap);
    assert.equal(numbers.split(',')[3],'0');assert.equal(snap.paid,76000);
    if(mode==='backdrop')save('delivery-state',snap);
    else if(mode==='final')assert.deepEqual(snap,read('delivery-state'));
    console.log('PASS',mode,'receipts matched and state verified');
}


if(mode==='checks'){
    clock(12,9,1);
    const target=(await job('Earth5')).id;
    async function owner(){return (await dayData('managera')).find(i=>i.id===target)}
    async function record(user,kind,data={},status=200){
        const obj=await owner();
        if(status===200&&obj.entries.some(e=>e.kind===kind))return;
        return decide(user,obj,kind,{reference:'QA-'+kind,...data},status);
    }
    await record('sponsora','SETTLE',{reference:'SIM-01'},409);
    await record('issuera','RETAIN',{},422);
    await record('vendora','CLAIM',{from:at(5),until:at(6),terms:'Synthetic access loss · barriers retained',quantity:12});
    if(!(await owner()).entries.some(e=>e.kind==='RESOLVE_CLAIM')){
        await record('sponsora','PREPARE',{quantity:1,party:a.vendor,until:at(19)},422);
        await record('issuera','TIME',{terms:'Accept delay for replanning only'});
        await record('issuera','COST',{terms:'APPROVE'},422);
        await record('issuera','COST',{terms:'DENY'});
        await record('issuera','RESOLVE_CLAIM',{terms:'Close without cost'});
    }
    assert.equal((await owner()).simulatedPaid,76000);
    const asset={target:'QA closed permit reference',party:'QA street division',terms:'QA remaining warranty and retention',until:at(100)};
    if(!(await owner()).entries.some(e=>e.kind==='TRANSFER_ASSET')){
        await record('managera','TRANSFER_ASSET',{...asset,target:''},422);
        await record('managera','TRANSFER_ASSET',asset);
    }
    console.log('PASS duplicate credit and early retention refused, independent time and cost, closed claim, transfer references');
    const replanned=await job('Earth12');
    await once('NewWindow',()=>book(a,win(a,35,540,600)));
    if(!replanned&&!await job('NewWindow'))await allocate('Earth12',false);
    if(!await job('NewWindow'))await execute('managera','Earth12','replan',{bookingId:slots.NewWindow.id});
    const current=await job('NewWindow');assert.equal(current.status,'ASSIGNED');
    const old=(await all()).bookings.find(b=>b.id===slots.Earth12.id);
    assert.equal(old.status,'REPLACED');assert.equal(current.start,slots.NewWindow.start);
    const linkTo=await job('Earth11'),second=await job('Earth5');
    if(!current.predecessors.length)await actOn('plannera',current,'link',{prior:linkTo.id});
    await execute('managera','NewWindow','revise-link',{replaceId:linkTo.id,prior:second.id});
    await execute('managera','NewWindow','unlink',{prior:second.id});
    assert.deepEqual((await job('NewWindow')).predecessors,[]);
    console.log('PASS replan, preserve original, revise and deactivate links under manager authority');
    await once('Show',()=>book(a,win(a,12,540,600)));
    for(let i=36;i<=38;i++)await once('Earth'+i,()=>book(a,win(a,i,540,600)));
    await once('Night',()=>book(a,win(a,39,1420,1470)));
    await once('OvernightPermit',()=>permit(a,'ROAD','Night',39,41,'FULL',null,'22:00:00','02:00:00'));
    clock(39,23,41);
    const night=await allocate('Night');
    if(!night.started)await actOn('vendora',night,'start');
    let h=await job('Night');
    if(h.hours.length===1){
        if(h.open){clock(39,23,50);await actOn('vendora',h,'pause')}
        clock(40,0,10);await execute('vendora','Night','resume');
    }
    h=await job('Night');assert.equal(h.pausedMinutes,20);
    clock(40,0,20);
    if(h.open)await actOn('vendora',h,'report',{...shift,quantity:1});
    h=await job('Night');if(!h.confirmed)await actOn('leada',h,'confirm',{shiftId:h.reports[0].id});
    if(h.status!=='SUBMITTED_FOR_REVIEW')await execute('vendora','Night','submit');
    const row=(await all()).bookings.find(r=>r.id===h.bookingId);
    if(row.status==='OCCUPIED')await act(a,'release',row,200,'Crew clear');
    clock(12,9,1);
    console.log('PASS 23:50 to 00:10 IST proved from two SQL intervals');
}


if(mode==='active'){
    clock(12,9,1);
    const handover=await job('Handover'),p=await job('Earth1');
    if(!handover.predecessors.includes(p.id))await actOn('plannera',handover,'link',{prior:p.id});
    clock(13,9,1);assert.equal((await execute('vendora','Handover','start',{},422)).code,'RECEIVER');
    await pristine('Handover');
    console.log('PASS one of two predecessor acceptances insufficient');
    clock(12,9,1);
    await once('Intervention',()=>book(a,win(a,50,540,600)));
    await once('Short',()=>permit(a,'ROAD','Intervention',50,51));
    const first=await allocate('Intervention');
    clock(50,9,1);
    const obj=await job('Intervention');
    const old=slots.Short;
    if(!obj.started&&!(await all()).permits.some(p=>p.id===old.id&&p.status==='WITHDRAWN')){
        assert((await actOn('vendora',obj,'check')).ready);
        const start=await command('vendora',obj,'start');
        const withdrawal=await prepare('verifiera','permits/withdraw',{id:old.id,reason,decision:'WITHDRAWN'},old.revision);
        const [one,two]=await Promise.all([start.run(),withdrawal.run(8197)]);
        assert.equal(two.status,200);assert([200,422].includes(one.status));
        const now=await job('Intervention');
        if(one.status===200)assert(now.open&&now.holds.includes('WITHDRAWN'));else await pristine('Intervention');
        console.log('PASS start withdrawal race',one.status,two.status,now.holds);
    }
    const resolve=async()=>{
        for(const t of (await all()).tasks.filter(t=>t.bookingId===first.bookingId&&t.status!=='RESOLVED')){
            let rev=t.revision;
            if(!t.acknowledgedAt)rev=(await send('leada','permits/response',{id:t.id,reason,decision:'ACKNOWLEDGE'},rev)).revision;
            await send('leada','permits/response',{id:t.id,reason,decision:'RESOLVE'},rev);
        }
    };
    await once('Response',()=>permit(a,'ROAD','Response',50,51));
    await resolve();
    let j=await job('Intervention');
    if(!j.started)await actOn('vendora',j,'start');
    j=await job('Intervention');clock(50,9,10);
    if(j.open&&j.hours.length===1)await actOn('vendora',j,'pause');
    j=await job('Intervention');
    if(j.hours.length===1){
        if(!j.hold){
            const freeze=await command('managera',j,'freeze');
            await runPair('freeze replay',freeze,freeze,[200,200]);
        }
        const held=await job('Intervention');
        assert.equal(held.holds.filter(k=>k==='DISPATCH_HOLD').length,1);assert.equal(held.booking,'OCCUPIED');
        await actOn('vendora',held,'resume',{},422);
        await resolve();await execute('managera','Intervention','clear');
        clock(50,9,20);await execute('vendora','Intervention','resume');
    }
    clock(50,9,45);j=await job('Intervention');
    if(j.open)await actOn('vendora',j,'report',{...shift,quantity:0,obstruction:'Stopped for permit assessment'});
    j=await job('Intervention');if(j.reports[0].state==='Submitted')await actOn('leada',j,'confirm',{shiftId:j.reports[0].id});
    if(j.status!=='SUBMITTED_FOR_REVIEW')await execute('vendora','Intervention','submit');
    const row=(await all()).bookings.find(b=>b.id===j.bookingId);
    if(row.status==='OCCUPIED')await act(a,'release',row,200,'QA assessment and clearance');
    clock(12,9,1);console.log('PASS replayed freeze, one task, retained occupancy, assessment and resume');
}

if(mode==='delta'){
  try{
    clock(12,9,1);
    await once('BeforeEntry',()=>book(a,win(a,52,600,660)));
    const pp=await once('BeforePermit',()=>permit(a,'ROAD','Before',52,53));
    await allocate('BeforeEntry');
    clock(52,10,1);
    if(!(await all()).permits.some(p=>p.id===pp.id&&p.status==='WITHDRAWN')){
        assert((await execute('vendora','BeforeEntry','check')).ready);
        const waiting=await command('vendora',await job('BeforeEntry'),'start');
        await withdraw(a,pp);
        const denied=await waiting.run(8197);
        assert.equal(denied.status,422);
        assert.equal(denied.data.code,'SITE');
        await pristine('BeforeEntry');
        console.log('PASS withdrawal committed first, cached start 422 SITE, no occupancy, interval or start');
    }
    await once('NewPermit',()=>permit(a,'ROAD','After',52,53));
    const previous=await job('BeforeEntry');
    if(!previous.started)await actOn('vendora',previous,'start');
    let now=await job('BeforeEntry');
    if(now.hours.length===1){
        if(now.open){clock(52,10,15);await actOn('vendora',now,'pause')}
        clock(52,10,45);await execute('vendora','BeforeEntry','resume');
    }
    clock(52,10,55);now=await job('BeforeEntry');
    assert.equal(now.pausedMinutes,30);assert.equal(now.start,previous.start);assert.equal(now.end,previous.end);
    if(now.open)await actOn('vendora',now,'report',{...shift,quantity:1});
    now=await job('BeforeEntry');
    if(!now.confirmed)await actOn('leada',now,'confirm',{shiftId:now.reports[0].id});
    if(now.status!=='SUBMITTED_FOR_REVIEW')await execute('vendora','BeforeEntry','submit');
    const row=(await all()).bookings.find(r=>r.id===now.bookingId);
    if(row.status==='OCCUPIED')await act(a,'release',row,200,'Safety confirmed');
    console.log('PASS replacement permit, pause 10:15 to 10:45 IST, plan unchanged and 1 m confirmed');
    clock(10,9,1);
    const id=(await job('Earth10')).id;
    const fresh=async()=> (await dayData('managera')).find(r=>r.id===id);
    const decision=async(user,kind,data,expected=200)=>decide(user,await fresh(),kind,{reference:'QA-DETOUR-'+kind,...data},expected);
    const no=async kind=>!(await fresh()).entries.some(e=>e.kind===kind);
    if(await no('CLAIM'))await decision('vendora','CLAIM',{from:at(10),until:at(11),terms:'Disputed extra route, no payment allowed',quantity:12});
    if(await no('TIME'))await decision('issuera','TIME',{terms:'No additional delay accepted'});
    await decision('issuera','COST',{terms:'APPROVE'},await no('RESOLVE_CLAIM')?422:409);
    if(await no('COST'))await decision('issuera','COST',{terms:'DENY'});
    if(await no('RESOLVE_CLAIM'))await decision('issuera','RESOLVE_CLAIM',{terms:'No entitlement'});
    const result=await fresh();
    assert.equal(result.simulatedPaid,0);assert.equal(result.dailyConfirmed,0);
    assert(!result.entries.some(e=>['MEASURE','CERTIFY','SETTLE'].includes(e.kind)));
    const dispatch=await job('Earth10');
    assert.equal(dispatch.limit,120);
    assert(dispatch.variations.some(c=>c.state==='Rejected'&&c.extra===12&&c.amount===24000));
    assert(!result.scope.some(c=>c.state==='Rejected'));
    assert(result.scope.some(c=>c.state==='SignedHeld'&&c.extra===8));
    console.log('PASS direct detour claim recorded without entitlement, no measurement, certificate or settlement');
  }finally{clock(12,9,1)}
}

if(mode==='review'){
    clock(12,9,1);
    await book(a,win(a,53,640,620),422);
    const earlier=await job('Earth11'),later=await job('BeforeEntry');
    let current=await job('NewWindow');
    if(!current.predecessors.length)await actOn('managera',current,'link',{prior:earlier.id});
    current=await job('NewWindow');
    await actOn('managera',current,'revise-link',{replaceId:earlier.id,prior:later.id},422);
    const after=await job('NewWindow');
    assert.deepEqual(after.predecessors,[earlier.id]);
    assert.equal(after.revision,current.revision);assert.equal(after.start,current.start);
    await actOn('managera',after,'unlink',{prior:earlier.id});
    console.log('PASS reversed reservation and incompatible timing edit refused, prior plan preserved');
    const original=await job('Earth10');
    await runPair('split scopes',...[5,6].map(quantity=>command('vendora',original,'quote',{quantity,unit:'m'})),[409,409]);
    const unchanged=await job('Earth10');
    assert.deepEqual(unchanged.variations,original.variations);assert.equal(unchanged.limit,120);
    assert.equal(unchanged.revision,original.revision);
    await pristine('Earth10');
    const ledger=(await dayData('managera')).find(j=>j.id===original.id);
    assert.equal(ledger.simulatedPaid,0);assert.equal(ledger.dailyConfirmed,0);
    console.log('PASS simultaneous 5 m plus 6 m scope requests on signed 8 m hold refused, unchanged balance');
}

if(mode==='field'){
    const target=(await job('Earth36')).id;
    const fresh=async(role='managera')=>(await dayData(role)).find(i=>i.id===target);
    const review=()=>fresh('reviewera');
    const record=async(role,kind,data={},expected=200)=>decide(role,await fresh(),kind,data,expected);
    const count=async k=>(await review()).entries.filter(e=>e.kind===k).length;
    const sample=label=>execFileSync('.venv/Scripts/python.exe',['-c',[
      'import sys,cv2,numpy as np','a=np.full((768,1024,3),218,np.uint8)',
      'r=np.random.default_rng(int(sys.argv[1]))','for i in range(200):',
      ' x,y=r.integers(0,[1024,768]);cv2.circle(a,(int(x),int(y)),int(r.integers(4,45)),(35,75,50),-1)',
      'cv2.putText(a,"SYNTHETIC QA "+sys.argv[1],(100,390),0,2,(0,0,0),6)',
      'sys.stdout.buffer.write(cv2.imencode(".png",a)[1].tobytes())'].join('\n'),String(label)]);
    async function photo(view,label){
        const j=await review(),raw=sample(label),ticket=j.entries.filter(e=>e.kind==='CHALLENGE').at(-1);
        const body={id:target,reason:'QA capture',ticket:ticket.id,view,image:raw.toString('base64'),digest:digest(raw),
            captured:new Date().toISOString(),live:false,lat:13.08008,lon:80.2704,accuracy:150,age:80};
        const action=await prepare('vendora','delivery/capture',body,j.revision);
        const first=verifyOutcome('advisory '+view,await action.run(),200);
        assert.deepEqual((await action.run(8197)).data,first);
        assert.equal(sql('select count(*) from capture_attempts where Operation='+safe(action.op)),'2');
        const last=(await review()).entries.at(-1);
        assert.equal(last.details.digest,body.digest);assert.equal(last.details.inside,false);
        assert(last.details.flags.includes('Imported'));
        const url='/v1/delivery/original?projectId='+A+'&id='+last.photoId;
        assert.equal(digest((await request(await who('vendora'),url)).bytes),body.digest);
        await request(await who('vendorb'),url,null,404);
        console.log('PASS original digest, 2 attempts one receipt, imported and stale GPS held',view,label);
    }
    const assess=q=>record('reviewera','EXCEPTION',{reference:'Field witness '+q,terms:'Independent synthetic corroboration, location reviewed',quantity:q});
    const check={reference:'DENSITY',party:'QA',terms:'TEST-01',target:'Density sample 1',unit:'%',batch:(await job('Earth36')).reports[0].batch,quantity:94};
    if(!await count('CHALLENGE'))await record('vendora','CHALLENGE');
    if(!await count('PHOTO'))await record('reviewera','EXCEPTION',{reference:'missing'},422);
    for(const [i,v] of (await review()).due.entries()){
        if(!(await review()).entries.some(e=>e.kind==='PHOTO'&&e.reference===v))await photo(v,710+i);
    }
    if(!await count('VISUAL_FAIL'))await assess(84.99);
    if(!await count('EXCEPTION')){
        await record('engineera','VERIFY',{reference:'blocked'},409);
        if(await count('CHALLENGE')<2)await record('vendora','CHALLENGE');
        if(await count('PHOTO')<5)await photo('AFTER',714);
        await assess(92);
    }
    if(!await count('DEFECT')){
        await record('engineera','TEST',{...check,unit:'m'},422);
        await record('engineera','TEST',check);
        await record('engineera','VERIFY',{reference:'failed density'},409);
    }
    if(!await count('APPEAL'))await record('vendora','APPEAL');
    if(!await count('REASSESS'))await record('reviewera','REASSESS',{reference:'independent finding'});
    if(await count('CHALLENGE')<3)await record('vendora','CHALLENGE');
    if(await count('PHOTO')<6)await photo('AFTER',715);
    if(await count('EXCEPTION')<2)await assess(85);
    if(!await count('TEST'))await record('engineera','TEST',{...check,target:'Density retest 2',quantity:95});
    if(!await count('VERIFY'))await record('engineera','VERIFY',{reference:'QA-verified'});
    assert.equal(await count('VERIFY'),1);
    assert((await review()).verified);
    console.log('PASS visual 84.99 denied, 92 plus failed density denied, 85 with corrected packet and 95 density verified');
}

if(['accounts','exercise','restorecheck'].includes(mode)){
    const j=await job('Earth36'), item=async()=> (await dayData('managera')).find(i=>i.id===j.id);
    const has=async k=>(await item()).entries.some(e=>e.kind===k);
    const record=async(role,kind,data={},status=200)=>{
        if(status===200&&await has(kind))return;
        return decide(role,await item(),kind,{reference:'QA36-'+kind,...data},status);
    };
    const sim={reference:'QA36-PAY'};
    if(mode==='accounts'){
        await record('engineera','MEASURE',{quantity:2,other:10,terms:'m'},422);
        await record('engineera','MEASURE',{quantity:2,other:40,terms:'m'});
        await record('vendora','ACK');await record('leada','CHECK',{quantity:2});
        await record('issuera','CERTIFICATE');
        const invoice={reference:'QA36-INV'};
        await record('vendora','DRAFT',invoice);await record('vendora','SUBMIT_BILL',invoice);
        await record('issuera','CERTIFY',{...invoice,rate:5,terms:'QA retention',until:at(110)});
        await record('sponsora','PREPARE',{...sim,quantity:1800,party:j.vendorId,until:at(55)});
        await record('issuera','AUTHORISE',sim);
        await record('sponsora','PENDING',sim);
        const pending=await item();assert.equal(pending.outstanding,3800);assert.equal(pending.simulatedPaid,0);
        console.log('PASS QA36 measurement, overlap refusal, invoice 4000, retention 200, pending 1800 before recovery');
    }
    if(mode==='restorecheck'){
        if(!await has('SETTLE')){
            const action=await prepare('sponsora','delivery/record',{id:j.id,kind:'SETTLE',reason, ...sim},(await item()).revision);
            await runPair('pending replay',action,action,[200,200]);
            assert.equal((await item()).outstanding,2000);
        }
        await record('sponsora','SETTLE',sim,409);
        await record('issuera','REVERSE',sim);
        await record('issuera','REVERSE',sim,409);
        const result=await item();assert.equal(result.outstanding,3800);assert.equal(result.simulatedPaid,0);
        assert.equal(result.entries.filter(e=>e.kind==='SETTLE').length,1);
        console.log('PASS one partial settlement, replay, linked reversal and restored 3800 balance');
    }
    if(mode==='exercise'){
        for(const [party,rate] of [['QA one',500],['QA two',510]]){
            if(!(await item()).entries.some(e=>e.kind==='QUOTE'&&e.reference===party))
                await decide('leada',await item(),'QUOTE',{party,reference:party,rate,terms:'1 unit'});
        }
        await record('leada','PURCHASE',{quantity:100,party:'QA one',terms:'Lower quote',until:at(55),rate:500});
        await record('managera','ORDER');
        const lot={batch:'Lot-36',terms:'QA inspection'};
        await record('leada','RECEIVE',{...lot,quantity:96,other:4});
        await record('leada','QUARANTINE',lot);
        if(!await has('RELEASE_STOCK'))await record('leada','ISSUE',{...lot,quantity:5},422);
        await record('managera','RELEASE_STOCK',lot);
        await record('leada','ISSUE',{...lot,quantity:5});
        await record('managera','MATCH',{quantity:100});
        await record('managera','MATCH',{reference:'other-invoice',quantity:1},409);
        const plant={reference:'QA-PLANT-36'};
        await record('managera','HIRE',{...plant,from:at(40),until:at(40,17),terms:'Excludes standby',party:'QA hire',rate:1000});
        if(!await has('HOURS'))await record('leada','HOURS',{...plant,quantity:6,other:2,meterStart:20,meterEnd:14},422);
        await record('leada','HOURS',{...plant,quantity:6,other:2,meterStart:20,meterEnd:26});
        const person={reference:'QA-WORKER-36',party:'Agency',terms:'Crew 36',other:2,from:at(40),until:at(40,17)};
        await record('leada','LABOUR',person);await record('leada','LABOUR',{...person,from:at(40,10)},409);
        const m=(await item()).costs.find(c=>c.kind==='MATCH');
        assert.equal(m.amount,46000);
        await record('managera','CREDIT_COST',{target:m.id,quantity:1000});
        await record('managera','CREDIT_COST',{target:m.id,quantity:46000},422);
        const state=await item();
        assert.equal(state.costs.find(c=>c.kind==='MATCH').outstanding,45000);
        assert.equal(state.outstanding,3800);
        console.log('PASS quotes, quarantine, 92 units, 45000 supplier balance, independent owner ledger, meter rollback and overlapping shift refused');
        await record('vendora','CLAIM',{from:at(36),until:at(37),terms:'Mitigation by standby',quantity:12});
        await record('issuera','TIME',{terms:'Delay only'});await record('issuera','COST',{terms:'DENY'});
        await record('vendora','CONTEST',{terms:'Request independent review'});
        if(!await has('CLAIM_REVIEW'))await record('issuera','RESOLVE_CLAIM',{},409);
        await record('reviewera','CLAIM_REVIEW',{terms:'Scope change unavailable'});
        await record('issuera','RESOLVE_CLAIM',{terms:'No entitlement'});
        console.log('PASS independent disputed cost review, no added entitlement');
    }
}
if(mode==='joint'){
    try{
        const main=await job('Earth36'),f={reference:main.id,terms:'Full alignment, joint inspection'};
        const current=async()=> (await dayData('managera')).find(i=>i.id===main.id);
        const has=async k=>(await current()).entries.some(e=>e.kind===k);
        const record=async(role,kind,body={},status=200)=>{
            if(status===200&&await has(kind))return;
            return decide(role,await current(),kind,{reference:'QA36-'+kind,...body},status);
        };
        clock(12,9,1);
        const names=['FieldActive','FieldNext'];
        for(const [i,name] of names.entries()){
            await once(name,()=>book(a,win(a,41+i,540,600)));
            const j=await allocate(name,false);
            const before=i?(await job('FieldActive')).id:main.id;
            if(!j.predecessors.includes(before))await actOn('plannera',j,'link',{prior:before});
            await allocate(name);
        }
        const page=async()=>job('FieldActive');
        const decision=async(kind,data={})=>decide('roada',await page(),kind,{...f,...data});
        const history=async()=> (await dayData('roada')).find(r=>r.id===(slots.fieldId)).entries;
        slots.fieldId=(await page()).id;
        clock(41,9,1);
        if(!(await history()).some(e=>e.kind==='OBJECT')){
            await execute('vendora','FieldActive','start',{},422);
            await legacy(await page(),'vendora');
            const mgr=await who('managera'),url='/v1/work-assignments/'+(await page()).assignmentId;
            const body={title:'Unapproved direct change',plannedStartDate:today,targetEndDate:today,priority:'HIGH'};
            const signed=await proof(mgr,key+'managera',url,body,1,'PUT');
            await request(mgr,url,body,422,signed,'PUT');await pristine('FieldActive');
            console.log('PASS legacy PUT refused, no occupancy');
            await decision('OBJECT',{until:at(41,9,10)});
        }
        if(!(await history()).some(e=>e.kind==='RECEIVE_SITE')){
            clock(41,9,11);
            await execute('vendora','FieldActive','start',{},422);
            await decision('RECEIVE_SITE');
        }
        clock(41,9,12);
        if(!(await page()).started)await execute('vendora','FieldActive','start');
        if(!(await history()).some(e=>e.kind==='WITHDRAW')){
            const cmd=await prepare('roada','delivery/record',{id:slots.fieldId,kind:'WITHDRAW',reason,...f},(await page()).revision);
            await runPair('withdraw replay',cmd,cmd,[200,200]);
        }
        let state=await page();
        if(state.hold){
            assert.equal(state.booking,'OCCUPIED');assert((await job('FieldNext')).hold);
            clock(41,9,16);
            if(state.open)await execute('vendora','FieldActive','pause');
            await execute('vendora','FieldActive','resume',{},422);
            const tasks=(await all()).tasks.filter(v=>v.bookingId===state.bookingId&&v.status!=='RESOLVED');
            assert(tasks.length<=1);
            for(const task of tasks){
                let rev=task.revision;
                if(!task.acknowledgedAt)rev=(await send('leada','permits/response',{id:task.id,reason,decision:'ACKNOWLEDGE'},rev)).revision;
                await send('leada','permits/response',{id:task.id,reason,decision:'RESOLVE'},rev);
            }
            if((await history()).filter(e=>e.kind==='RECEIVE_SITE').length===1)await decision('RECEIVE_SITE');
            await execute('managera','FieldActive','clear');
            console.log('PASS active withdrawal preserved occupancy and froze successor, review tasks',tasks.length);
        }
        clock(41,9,21);state=await page();
        if(!state.open&&state.hours.length===1)await execute('vendora','FieldActive','resume');
        clock(41,9,45);state=await page();
        if(state.open)await execute('vendora','FieldActive','report',{...shift,quantity:1});
        state=await page();if(!state.confirmed)await actOn('leada',state,'confirm',{shiftId:state.reports[0].id});
        if(state.status!=='SUBMITTED_FOR_REVIEW')await execute('vendora','FieldActive','submit');
        const row=(await all()).bookings.find(b=>b.id===state.bookingId);
        if(row.status==='OCCUPIED')await act(a,'release',row,200,'QA site cleared');
        await record('managera','TRANSFER_ASSET',{reference:'QA36 As-built and tests',target:'QA permit closure',party:'QA maintenance',until:at(115),terms:'No outstanding work, warranty remains'});
        await record('managera','PUBLISH',{terms:'LANE_CLOSURE'});
        const pub=(await current()).entries.find(v=>v.kind==='PUBLISH');
        const info={publicationId:pub.id,description:'Synthetic obstruction 36',latitude:13.08008,longitude:80.2704};
        const opened=(await request(null,'/v1/community',info)).data;
        const auth={reference:opened.reference,proof:opened.proof};
        await request(null,'/v1/community/track',{reference:auth.reference},404);
        const track=async(data={})=>(await request(null,'/v1/community/track',{...auth,...data})).data;
        const ticket=async(k,terms,code)=>decide('managera',await current(),k,{reference:auth.reference,terms},code);
        await ticket('CASE_ACK');await ticket('CASE_RESOLVE',undefined,422);
        await ticket('CASE_REVIEW','Checked later works, maintenance owner and point');
        await ticket('CASE_RESOLVE');assert.deepEqual(await track({feedback:'Please review again'}),{status:'RESOLVED'});
        await ticket('CASE_REOPEN','Resident request');
        assert.deepEqual(await track(),{status:'OPEN'});
        assert.equal((await current()).tickets.find(t=>t.id===auth.reference).residentFeedback,'Please review again');
        console.log('PASS reference alone refused, ownership review, resolution, feedback and reopening');
        await record('engineera','LATER_DEFECT',{party:'QA maintenance',terms:'Defect on installed alignment',until:at(65)});
        await record('vendora','REPAIR',{terms:'Repair evidence QA36'});
        await record('engineera','REINSPECT',{terms:'Independent reinspection QA36'});
        assert.equal((await current()).outstanding,3800);
        assert(await has('SETTLE')&&await has('REVERSE'));
        console.log('PASS handover, transfer, maintenance repair, reinspection and preserved payment trail');
    }finally{clock(12,9,1)}
}
if(mode==='cap'||mode==='release'){
    try{
        clock(0,8);
        const configure=async s=>send('managera','permits/policy',{orderId:s.id,orderRevision:s.rev,lead:s.lead,types:['ROAD'],reason},s.rev);
        if(mode==='cap'){
            await once('originalPolicy',()=>configure(a));
            await once('originalPermit',()=>permit(a,'ROAD','original',0,10));
            await once('Limit',()=>book(a,win(a,1,540,600)));
            await once('Change',()=>book(a,win(a,2,540,600)));
            const day=await allocate('Limit');
            assert.equal(day.limit,40);clock(1,9,1);
            if(!day.started)await execute('vendora','Limit','start');
            clock(1,9,40);let q=await job('Limit');
            if(q.open)await actOn('vendora',q,'report',{...shift,quantity:42,obstruction:'Entry error beyond 40 metre authorisation'});
            q=await job('Limit');
            if(q.reports[0].state==='Discrepancy'){
                assert.equal(q.confirmed,0);
                await actOn('leada',q,'confirm',{shiftId:q.reports[0].id},422);
                await actOn('leada',q,'return',{shiftId:q.reports[0].id,reason:'Correct the documented entry error'});
            }
            q=await job('Limit');
            if(q.reports[0].state==='Returned')await actOn('vendora',q,'correct',{...shift,quantity:40,shiftId:q.reports[0].id});
            q=await job('Limit');
            if(q.reports[0].state==='Submitted')await actOn('leada',q,'confirm',{shiftId:q.reports[0].id});
            q=await job('Limit');assert.equal(q.confirmed,40);assert.equal(q.reports.length,2);assert.equal(q.remaining,0);
            if(q.status!=='SUBMITTED_FOR_REVIEW')await actOn('vendora',q,'submit');
            const row=(await all()).bookings.find(b=>b.id===q.bookingId);
            if(row.status==='OCCUPIED')await act(a,'release',row,200,'QA physical clearance');
            console.log('PASS exact approved 40 m, 42 discrepancy cannot confirm, returned and corrected 40 once');
            const change=await allocate('Change');
            clock(2,9,1);
            if(!change.variations.length)await execute('vendora','Change','quote',{quantity:12,unit:'m'});
            if((await job('Change')).variations[0].state==='Pending'&&(await job('Change')).variations[0].revision===1)
                await execute('issuera','Change','decline',{quote:1,instruction:'WR-CAP01'});
            if((await job('Change')).variations[0].state==='Rejected')await execute('vendora','Change','quote',{quantity:8,unit:'m'});
            if((await job('Change')).variations[0].state==='Pending')await execute('issuera','Change','authorise',{quote:2,instruction:'WR-CAP02'});
            await execute('vendora','Change','start',{},422);
            console.log('PASS signed addition retained pending amended drawings, order and permit');
        }else{
            const next=JSON.parse(fs.readFileSync(dir+'/amended.json')).sites.Earth;
            await once('revisedPolicy',()=>configure(next));
            const replacement=await once('NewScope',()=>book(next,win(next,3,540,600)));
            clock(3,9,2);
            const fields={quote:2,instruction:'WR-CAP02',bookingId:replacement.id};
            if(!slots.revisedPermit)await execute('issuera','Change','authorise',fields,422);
            await once('revisedPermit',()=>permit(next,'ROAD','revised',3,5));
            if((await job('Change')).variations[0].state==='SignedHeld')await execute('issuera','Change','authorise',fields);
            assert.equal((await job('Change')).variations[0].state,'Revalidated');
            const newer=await allocate('NewScope');
            assert.equal(newer.limit,48);
            assert.equal(newer.remaining,8);
            if(!newer.started)await execute('vendora','NewScope','start');
            clock(3,9,37);
            let revised=await job('NewScope');
            if(revised.open)await actOn('vendora',revised,'report',{...shift,quantity:9,obstruction:'Over by one metre'});
            revised=await job('NewScope');
            if(revised.reports[0].state==='Discrepancy'){
                await actOn('leada',revised,'confirm',{shiftId:revised.reports[0].id},422);
                await actOn('leada',revised,'return',{shiftId:revised.reports[0].id});
            }
            revised=await job('NewScope');
            if(revised.reports[0].state==='Returned')await actOn('vendora',revised,'correct',{...shift,quantity:8,shiftId:revised.reports[0].id});
            revised=await job('NewScope');
            if(!revised.confirmed)await actOn('leada',revised,'confirm',{shiftId:revised.reports[0].id});
            revised=await job('NewScope');assert.equal(revised.confirmed,8);assert.equal(revised.remaining,0);
            if(revised.status!=='SUBMITTED_FOR_REVIEW')await actOn('vendora',revised,'submit');
            const booked=(await all()).bookings.find(b=>b.id===revised.bookingId);
            if(booked.status==='OCCUPIED')await act(a,'release',booked,200,'Site safely cleared');
            console.log('PASS amendment carries 40, excess 9 held, confirmed 8 and zero remaining');
            console.log('PASS signed scope verified against revised drawing, mandate and permit');
        }
    }finally{clock(12,9,1)}
}
if(mode==='revoked'){
    const j=await job('NewScope');
    assert.equal(j.confirmed,8);
    const pending=await command('leada',j,'confirm',{shiftId:j.reports[0].id});
    const grant=key+'leada';
    await post('managera','delegations/revoke',{grantId:grant,reason});
    const denied=await pending.run();
    console.log('check revoked delegation',denied.status);
    assert([401,403].includes(denied.status));
    const fresh=await job('NewScope');assert.equal(fresh.revision,j.revision);assert.equal(fresh.confirmed,8);
    assert.deepEqual(evidence([pending.op]),[0,0]);
    console.log('PASS signed request denied after isolated lead grant revoked, no success receipt or state change');
}
if(['statebefore','stateafter'].includes(mode)){
    const mgr=await brief(),rev=await dayData('reviewera');
    const imageLog=[];
    for(const p of rev.flatMap(j=>j.entries.filter(e=>e.kind==='PHOTO'))){
        const bytes=(await request(await who('reviewera'),'/v1/delivery/original?projectId='+A+'&id='+p.photoId)).bytes;
        assert.equal(digest(bytes),p.details.digest);
        imageLog.push(p.details.digest);
    }
    const summaryRows=mgr.items.map(i=>[i.id,i.start,i.end,i.booking,i.confirmed,i.hold??null,i.hours.map(q=>[q.beginAt,q.stopAt]).sort(),i.reports.map(r=>[r.id,r.edition,r.quantity,r.state]).sort(),i.variations.map(r=>[r.revision,r.state])]).sort();
    const stale=await get('vendorb','execution?projectId='+A);
    assert(!stale.items.some(i=>i.assignmentId===(mgr.items.find(j=>j.confirmed===40)).assignmentId));
    const details={times:digest(JSON.stringify(summaryRows)),notices:digest(JSON.stringify(mgr.notices)),images:digest(imageLog.sort().join()),rows:digest(summary()),receiptTotal:sql("select count(*) from controlled_history where ProjectId="+safe(A)),siteTime:mgr.now};
    if(mode==='statebefore')save('reopen-extended',details);
    else assert.deepEqual(read('reopen-extended'),details);
    console.log('PASS',mode,summaryRows.length,'jobs',imageLog.length,'original digests',mgr.notices.length,'notices',details.siteTime,details.rows);
}