import {chromium} from 'playwright';
import {createHmac,randomUUID} from 'node:crypto';
import fs from 'node:fs';
import assert from 'node:assert/strict';
const base='http://127.0.0.1:4266',out='qa-evidence/s06/';
const setup=await (await fetch(base+'/api/health/setup')).json();
assert.equal(setup.qa,true);
const browser=await chromium.launch({channel:'chrome',headless:true});
const results=process.env.RESUME?JSON.parse(fs.readFileSync(out+'browser.json','utf8')):[], sessions={};
function pass(test){if(!results.includes(test))results.push(test);console.log('PASS',test);fs.writeFileSync(out+'browser.json',JSON.stringify(results,null,2))}
async function shot(alias,name=alias){
 const p=sessions[alias].page;
 assert(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1));
 await p.screenshot({path:out+name+'.png'});
}
async function login(alias){
 const context=await browser.newContext({viewport:alias==='vijay'?{width:390,height:844}:{width:1366,height:850}});
 const page=await context.newPage();
 page.setDefaultTimeout(35000);
 page.on('pageerror',e=>console.log('browser error',e.message.slice(0,140)));
 page.on('response',r=>{if(r.url().endsWith('/v1/site')&&!r.ok())console.log('site error',r.status())});
 await page.goto(base+'/login',{waitUntil:'domcontentloaded'});
 await page.fill('#email',alias+'@demo.invalid');
 await page.fill('#password',createHmac('sha256',Buffer.from(process.env.S06_SEED_KEY,'base64')).update(alias).digest('base64'));
 const wait=page.waitForResponse(r=>r.url().endsWith('/auth/login'));
 await page.click('button[type=submit]');
 const login=await (await wait).json();assert(login.success);
 const auth={Authorization:'Bearer '+login.data.accessToken};
 sessions[alias]={page,context,auth};
 page.on('response',async r=>{if(r.url().endsWith('/auth/refresh')&&r.ok())auth.Authorization='Bearer '+(await r.json()).data.accessToken});
 await page.locator('main h1').waitFor();
 const title=await page.locator('h1').first().innerText();
 await shot(alias);pass(alias+' login / '+title);
 return page;
}
async function api(alias,verb,data){
 const s=sessions[alias];
 const res=await fetch('http://127.0.0.1:8266/api/v1/site'+(verb?'/commands/'+verb:''),{method:verb?'POST':'GET',headers:{...s.auth,'Content-Type':'application/json'},body:data?JSON.stringify(data):undefined});
 const raw=await res.text();return {status:()=>res.status,text:()=>raw,json:()=>JSON.parse(raw)};
}
const click=(p,name)=>p.getByRole('button',{name,exact:true}).first().click();
const open=async(p,id)=>{await p.locator('button[data-id="'+id+'"]').click();await p.getByText('Site brief',{exact:true}).waitFor()};
async function refresh(p){const ready=p.waitForResponse(r=>r.url().endsWith('/v1/site'));await click(p,'Refresh');await ready;await p.waitForTimeout(500)}
async function save(p,label,code=200){
 const ready=p.waitForResponse(r=>r.url().includes('/site/commands/'));
 await click(p,label);const res=await ready;assert.equal(res.status(),code,await res.text());
 if(code===200){await p.locator('[role=status]').waitFor();await p.getByRole('button',{name:'Refresh',exact:true}).evaluate(b=>new Promise(resolve=>{const timer=setInterval(()=>{if(!b.disabled){clearInterval(timer);resolve()}},100)}))}
 await p.waitForTimeout(650);
}
async function reason(p,action,verb,why,code=200){
 await click(p,action);await p.fill('[name=reason]',why);await save(p,'Save '+verb,code)
}
try{
 const admin=process.env.RESUME?null:await login('nila');
 if(process.env.SMOKE) {console.log('Smoke complete')}else{
 const id='P01-A1-0';
 const workspace=async alias=>(await (await api(alias)).json()).data;
 const item=async(alias,key=id)=>(await workspace(alias)).rows.find(x=>x.id===key);
 if(admin){const company=admin.locator('[data-id="VEN-0024"]');
 
 
 
 if((await workspace('nila')).companies.find(v=>v.id==='VEN-0024').status==='VERIFIED'){
  await company.getByText('Enable company').click();
  await company.locator('input').fill('Municipal mandate QA-24');
  await save(admin,'Confirm decision');await company.getByText(/ACTIVE/).waitFor();
  pass('Nila enables preverified contractor');
 }
 await admin.context().close();}
 if(!process.env.RESUME)for(const who of ['meera','iqbal','neel']){const p=await login(who);await p.context().close()}
 const lead=await login('arun'), vendor=await login('vijay'), foreman=await login('farah');
 await open(lead,id);
 if(!(await item('arun')).assignmentId){
  await save(lead,'Assign work');pass('Arun assigns municipal A1 to enabled firm');
 }
 await refresh(vendor);

 await open(vendor,id);
 if((await item('vijay')).state==='ASSIGNED'){
  await save(vendor,'Accept assignment');pass('Vijay receives and accepts A1');
 }
 if((await item('vijay')).state==='ACCEPTED'){
  await save(vendor,'Request start');pass('Accepted first stage passes permit, booking and start checks');
 }
 await shot('vijay','mobile-start');
 if(!(await item('vijay')).deliveries.length){
  await click(vendor,'Record delivery');await vendor.fill('[name=quantity]','8');await vendor.fill('[name=reason]','Bedding sand');await vendor.fill('[name=batch]','BED-120');await save(vendor,'Save receive');
  assert.equal((await item('vijay')).deliveries[0].quantity,8);pass('Vendor receipt persisted against active segment');
 }

 async function report(q){
  await click(vendor,q===42?'Report progress':'Correct shift');
  for(const [name,val] of Object.entries({quantity:q,crew:'East trench team',plant:'Tracked excavator',batch:'BED-120',weather:'Light rain',obstruction:'Gate inspection',idleMinutes:30,handover:'Keep approach clear'}))
   await vendor.fill('[name='+name+']',String(val));
  await save(vendor,'Save report')
 }
 if(!(await item('vijay')).shifts.length){await report(42);pass('Interrupted shift submitted with 42 m and 30 minutes idle')}
 await refresh(foreman);await open(foreman,id);
 let first=await item('farah');
 if(first.next==='Submitted'&&first.shifts[0].quantity===42){
  await reason(foreman,'Confirm shift','confirm','Check against 40 metre order',422);
  await click(foreman,'Cancel');pass('Supervisor cannot confirm out-of-scope quantity');
  await reason(foreman,'Return shift','return','Recheck A1 limit of 40 metres');pass('Independent shift return');
 }
 await refresh(vendor);
 if((await item('vijay')).next==='Returned'){
  await shot('vijay','mobile-return');
  const notices=(await workspace('vijay')).notices;
  const n=notices.find(n=>n.action==='return'&&!n.resolvedAt);assert(n);
  await vendor.locator('nav button').filter({hasText:'Inbox'}).click();
  await vendor.getByRole('button',{name:/Recheck A1/}).first().click();
  await vendor.getByText('Site brief',{exact:true}).waitFor();
  assert((await workspace('vijay')).notices.find(x=>x.id===n.id).readAt);
  await report(40);assert((await workspace('vijay')).notices.find(x=>x.id===n.id).resolvedAt);pass('Return delivered, opened and resolved by linked 40 m correction');
 }
 await refresh(foreman);
 if((await item('farah')).next==='Submitted'){await reason(foreman,'Confirm shift','confirm','Matches daily log and chainage');pass('Supervisor confirms 40 m correction')}
 await vendor.reload();await vendor.locator('main h1').waitFor();await open(vendor,id);
 const final=await item('vijay');assert.equal(final.done,40);assert.equal(final.shifts.length,2);
 assert.equal(final.shifts[0].correctsId,final.shifts[1].id);assert.equal(final.shifts[1].idleMinutes,30);pass('Both revisions retained after reload, 40 m counted once');
 if(!final.changes.length){
  await click(vendor,'Request scope change');await vendor.fill('[name=quantity]','12');await vendor.fill('[name=reason]','Proposed diversion at service crossing');
  await save(vendor,'Save propose');pass('12 m variation held');
 }
 await foreman.context().close();const officer=await login('sana');await open(officer,id);
 if((await item('sana')).changes[0].state==='Pending'){await reason(officer,'Reject change','reject','Diversion outside authorised drawing');pass('Independent contract officer rejects detour')}
 assert.equal((await item('vijay')).quantity,40);
 await officer.context().close();const ravi=await login('ravi');await open(ravi,'P00-A4-0');await save(ravi,'Request start',422);
 assert.match(await ravi.locator('[role=alert]').innerText(),/permit/i);pass('Expired permit blocks Ravi');
 await shot('ravi','expired-permit');
 await click(ravi,'← Back to list');await open(ravi,'P00-A5-0');await save(ravi,'Request start',422);assert.match(await ravi.locator('[role=alert]').innerText(),/Another crew/);pass('Conflict prevents start');
 await ravi.context().close();const banu=await login('banu');assert(!(await item('banu')));pass('Banu has no access to Vijay assignment');await open(banu,'P01-A1-1');
 if((await item('banu','P01-A1-1')).state==='ASSIGNED')await save(banu,'Accept assignment');
 await save(banu,'Request start',422);assert.match(await banu.locator('[role=alert]').innerText(),/handover/);pass('Banu blocked pending technical release and receiving decision');
 await shot('banu','blocked-paving');
 const cmd={id,version:(await item('vijay')).version,operation:randomUUID(),reason:'Access temporarily closed'};
 for(const [who,verb] of [['banu','pause'],['nila','confirm'],['arun','authorise'],['vijay','confirm'],['iqbal','start'],['meera','confirm'],['neel','assign']]){
  if(!sessions[who]){const p=await login(who);await p.context().close()}assert.equal((await api(who,verb,cmd)).status(),403);pass(who+' denied '+verb+' via direct API');
 }
 const direct=await sessions.vijay.context.request.patch(base+'/api/v1/work-assignments/wo-'+id+'/status',{headers:sessions.vijay.auth,data:{status:'IN_PROGRESS'}});
 assert.equal(direct.status(),403);pass('Legacy status bypass denied');
 assert.equal((await fetch(base+'/api/v1/site')).status,401);pass('Anonymous request denied');
 const cycle=await api('arun','link',{...cmd,operation:randomUUID(),id:'P00-A1-0',prior:'P00-A1-4',version:(await item('arun','P00-A1-0')).version});
 assert.equal(cycle.status(),422);assert.match(await cycle.text(),/cycle/);pass('Cycle rejected');
 const commands=[cmd,{...cmd,operation:randomUUID()}];
 const race=await Promise.all(commands.map(c=>api('vijay','pause',c)));
 assert.deepEqual(race.map(r=>r.status()).sort(),[200,409]);pass('Concurrent pause has one winner');
 const winner=commands[race.findIndex(r=>r.status()===200)];
 assert.equal((await api('vijay','pause',winner)).status(),200);
 assert.equal((await api('vijay','pause',{...winner,reason:'Different reason'})).status(),409);pass('Replay idempotent, altered payload rejected');
 await refresh(vendor);await reason(vendor,'Resume work','resume','Gate reopened by authority');pass('Resume revalidates access');
 await sessions.vijay.context.setOffline(true);await click(vendor,'Refresh');await vendor.getByRole('alert').waitFor();
 await sessions.vijay.context.setOffline(false);await refresh(vendor);await vendor.getByRole('alert').waitFor({state:'hidden'});pass('Offline error and online recovery');
 for(const width of [1440,1024,820,768,390,320]){
  await vendor.setViewportSize({width,height:850});await shot('vijay','shift-'+width);
 }
 pass('No page overflow in shift detail at 1440, 1024, 820, 768, 390, 320 px');
 await refresh(lead);assert.equal((await item('arun')).done,40);await shot('arun','manager-final');
 pass('Planner sees 40 m confirmed, without certification');
 await click(lead,'A2');await lead.getByText(/P01-A2-0 · Rev/).waitFor();await shot('arun','map');pass('Mapped segment selector opens A2 brief');
 const a2=await item('arun','P01-A2-0');
 const extra={id:a2.id,version:a2.version,operation:randomUUID(),reason:'Access lane inspection'};
 assert.equal((await api('arun','link',{...extra,prior:'missing'})).status(),422);pass('Missing predecessor denied');
 const scoped={id:'P02-A1-0',version:1,operation:randomUUID(),reason:'Different department'};
 assert.equal((await api('arun','freeze',scoped)).status(),403);pass('Planner outside organisation denied');
 const last=await item('arun','P00-A1-4');
 const addition={id:last.id,version:last.version,operation:randomUUID(),prior:'P00-A1-1'};
 if(!last.prior.includes('Pipeline installation')){
  assert.equal((await api('arun','link',addition)).status(),200);
  assert.equal((await item('arun',last.id)).prior.length,2);pass('Second mandatory predecessor persisted');
 }
 assert.equal((await api('arun','freeze',extra)).status(),200);
 assert.match((await item('banu','P01-A2-1')).reason,/Site review/);pass('Segment hold reaches downstream contractor');
 assert.equal((await item('arun')).reason,undefined);pass('Independent A1 unaffected by A2 hold');

 }
}catch(e){console.error(e.message.split('Call log:')[0].slice(0,300),e.stack?.split('\n').slice(-3));for(const [alias,{page}] of Object.entries(sessions)){if(!page.isClosed())console.log(alias,page.url(),(await page.locator('body').innerText()).slice(0,120))}process.exitCode=1}
finally{await browser.close()}
