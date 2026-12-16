import {chromium} from 'playwright';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
const port=process.env.FIELD_API==='8196'?8196:process.env.S02_MOBILE_PORT==='8182'?8182:8181;
const root = path.resolve(process.argv[2] || 'dist/frontend/browser');
assert(!fs.existsSync(path.join(root,'local.js')));
const server = http.createServer(async (req,res)=>{
  if (req.url.startsWith('/api/')) {
    if (!process.env.S01_BROWSER) return res.writeHead(503).end();
    const headers = {...req.headers,connection:'close'}; delete headers.host;
    const upstream = http.request('http://127.0.0.1:'+port+req.url,{method:req.method,headers},r=>{
      res.writeHead(r.statusCode,r.headers);r.pipe(res);
    });
    upstream.on('error',()=>res.writeHead(503).end());
    res.on('close',()=>upstream.destroy());
    req.pipe(upstream);return;
  }
  const resource=req.url.split('?')[0];
  if(['/field/worker.js','/field/reader.js','/field/drafts.html'].includes(resource)){
    res.setHeader('Content-Type',resource.endsWith('.js')?'text/javascript':'text/html');
    return fs.createReadStream(path.join(root,resource)).pipe(res);
  }
  const name = path.basename(resource);
  const file = path.join(root, /\.(js|css|svg)$/.test(name)?name:'index.html');
  if (!fs.existsSync(file)) return res.writeHead(404).end();
  res.setHeader('Content-Type',({'.js':'text/javascript','.css':'text/css','.svg':'image/svg+xml'})[path.extname(file)]||'text/html');
  fs.createReadStream(file).pipe(res);
});
const browser=await chromium.launch();
try {
  await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
  const origin=['walk','cold','queue','showcase'].includes(process.argv[3])?'http://127.0.0.1:4281':'http://127.0.0.1:'+server.address().port;
  const {credentials,factor}=await import('./qa.mjs');
  const dir=process.env.DAY_EVIDENCE,base=process.argv[3],key=process.env.S03_RUN;
  fs.mkdirSync(dir,{recursive:true});
  const errors=[],bad=[];
  async function sign(role){
    const name=key+role;
    process.env['S01_'+name]=process.env.S03_PASS;
    const p=await browser.newPage({viewport:{width:1280,height:840}});p.setDefaultTimeout(35000);
    p.on('pageerror',e=>errors.push(e.name));
    p.on('console',m=>{if(m.type()==='error'&&m.text().startsWith('ERROR'))errors.push(m.text().slice(0,90))});
    p.on('response',r=>{if(r.status()>=400&&r.url().includes('/api/'))bad.push([new URL(r.url()).pathname,r.status()])});
    await p.route('https://**/*',r=>r.abort());
    const c=credentials(name);
    await p.goto(origin+'/login');await p.locator('button[type=submit]:enabled').waitFor();
    await p.locator('#email').fill(c.email);await p.locator('#password').fill(c.password);await p.locator('#password').press('Enter');
    await p.waitForURL(u=>u.pathname!=='/login');await p.waitForTimeout(800);
    console.log('Signed in',role,new URL(p.url()).pathname);
    return p;
  }
  const shot=async(p,name)=>p.screenshot({path:dir+'/'+name+'.png',mask:[p.locator('aside,header,dialog,.leaflet-container')],maskColor:'#e2e8f0'});
  if(['before','after'].includes(base)){
    for(const [user,routes] of [['managera',['overview','work-allocation','work-dependencies','operations/orders','operations/reservations','operations/permits']],['vendora',['my-work']]]){
      const p=await sign(user);
      for(const route of routes){
        await p.goto(origin+'/'+route);if(route.startsWith('operations/'))await p.waitForFunction(()=>document.querySelector('.reg')?.innerText.length>600,null,{timeout:25000});await p.waitForTimeout(1900);
        console.log(base,route,new URL(p.url()).pathname,(await p.locator('main').innerText()).length);
        if(new URL(p.url()).pathname==='/'+route)await shot(p,base+'-'+route.split('/').at(-1));
      }
      await p.close();
    }
  }
  if(['pilot','browser','mobile','tour','dress'].includes(base)){
    const {get,post,reason,A}=await import('./s05-base.mjs');
    const root=process.env.S03_DIR,book=JSON.parse(fs.readFileSync(root+'/'+key+'-slots.json'));
    const roles=new Map();
    const board=async(role,job,width=1280)=>{
      if(!roles.has(role))roles.set(role,await sign(role));
      const p=roles.get(role);
      await p.setViewportSize({width,height:855});
      await p.goto(origin+'/operations/execution?projectId='+A+(job?'&assignment='+job:''));
      await p.locator('.reg article').first().waitFor({timeout:16000}).catch(async e=>{
        console.log('Missing board',new URL(p.url()).pathname,await p.locator('.reg [role=status]').first().textContent({timeout:1200}).catch(()=>''),bad,errors);throw e});
      if(job)assert.equal(await p.locator('select[name=job]').inputValue(),job);
      return p;
    };
    const snap=async(p,n)=>{
      assert(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),'horizontal overflow '+n);
      await shot(p,n);
    };
    async function click(p,role,caption,op,values={},expected=200){
      const f=p.locator('form[aria-label="'+caption+'"]').first();
      await f.waitFor({timeout:6500}).catch(async e=>{console.log('Missing',caption,await p.locator('form').evaluateAll(fs=>fs.map(f=>f.getAttribute('aria-label'))));throw e});
      for(const [name,v] of Object.entries({...values,reason:'Synthetic QA '+caption})){
        await f.locator('[name='+name+']').fill(String(v));
      }
      const result=p.waitForResponse(r=>r.url().endsWith('/execution/'+op));
      await f.locator('button[type=submit]').click();
      await p.locator('dialog input').fill(factor(key+role),{timeout:12000});
      await p.locator('dialog button[value=verify]').click();
      const r=await result,data=await r.json();
      console.log(op,r.status(),data.message,data.data?.message);
      assert.equal(r.status(),expected);
      await p.locator('.reg > button:enabled').first().waitFor();
      assert.equal(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),true);
      return data.data;
    }
    const run=async day=>{
      const b=book['Earth'+day],clock=m=>fs.writeFileSync(process.env.S05_CLOCK,new Date(Date.parse(b.start)+m*60000).toISOString());
      const jobs=async()=> (await get('managera','execution?projectId='+A)).items;
      const current=async()=> (await jobs()).find(j=>j.orderId===b.orderId&&Date.parse(j.start)===Date.parse(b.start));
      let j=await current();clock(1);
      if(!j){
        const p=await board('managera');
        const opt=await p.locator('select[name=slot] option').evaluateAll((opts,id)=>opts.find(o=>o.value.startsWith(id+'/'))?.value,b.id);
        assert(opt,'Available slot');await p.locator('select[name=slot]').selectOption(opt);
        await click(p,'managera','Allocate work','allocate');
        j=await current();assert(j);
      }else assert(base==='pilot','Independent run needs a new record');
      const id=j.assignmentId,width=[390,360,390,768,1280,1440][day-1]||({36:360,37:390,38:768}[day]||390);
      const v=await board('vendora',id,width),go=(label,op,values)=>click(v,'vendora',label,op,values);
      if(j.status==='ASSIGNED')await go('Accept assignment','accept');
      if(!j.started){
        const ready=await go('Check readiness','check');assert(ready.ready,ready.next);
        await snap(v,'day'+day+'-ready');
        await go('Start work','start');
      }
      j=await current();
      if(j.hours.length===1){
        clock(9);if(j.open)await go('Pause work','pause');
        clock(39);await go('Resume work','resume');
      }
      clock(50);
      if(!j.reports.length)await go('Report daily progress','report',{quantity:3,idleMinutes:2,obstruction:'Plant delay',crew:'Team One',batch:'QA-01',weather:'Clear',plant:'Digger',handover:'Check barriers'});
      j=await current();
      const confirm=async()=>{
        const p=await board('leada',id);
        await click(p,'leada','Confirm progress','confirm');
        await snap(p,'day'+day+'-review');
      };
      if(j.reports[0].state==='Submitted')await confirm();
      if(j.reports.length===1){
        await board('vendora',id,width);clock(53);await go('Correct progress','correct',{quantity:2});
        j=await current();assert.equal(j.confirmed,0);assert.equal(j.reported,2);
        await confirm();
      }
      await board('vendora',id,width);
      if(j.status!=='SUBMITTED_FOR_REVIEW')await go('Submit for inspection','submit');
      await v.reload();await v.getByText('Reported 2 m · Confirmed 2 m',{exact:false}).first().waitFor();
      await v.getByText('Reported 2 m · Confirmed 2 m',{exact:false}).first().evaluate(el=>el.scrollIntoView({block:'center'}));await v.waitForTimeout(400);
      await snap(v,'day'+day+'-saved');j=await current();
      assert(j.hours.length===2&&j.reports.length===2&&j.confirmed===2&&j.status==='SUBMITTED_FOR_REVIEW');
      assert(j.reports.every(r=>r.batch==='QA-01'&&r.idleMinutes===2&&r.plant==='Digger'));
      if(j.booking==='OCCUPIED'){
        const row=(await get('leada','reservations?projectId='+A)).bookings.find(x=>x.id===b.id);
        await post('leada','reservations/release',{id:b.id,reason,evidence:'Synthetic barriers inspected and crew off site'},row.revision);
      }
      console.log('PASS browser shift',day,width,j.assignmentCode,j.reported,j.confirmed);
    };
    if(base==='tour'){
      const jobs=(await get('managera','execution?projectId='+A)).items;
      for(const [name,role,width,code] of [['Cable1','vendorb',390,'RECEIVER'],['Surface1','vendorc',360,'RECEIVER'],['ExpiryRenewed','vendora',768,'SITE'],['Earth10','vendora',1280,'VARIATION']]){
        const b=book[name],j=jobs.find(i=>i.bookingId===b.id);
        fs.writeFileSync(process.env.S05_CLOCK,new Date(Date.parse(b.start)+60000).toISOString());
        const p=await board(role,j.assignmentId,width);
        const outcome=await click(p,role,'Check readiness','check');
        assert.equal(outcome.code,code);assert(outcome.owner&&outcome.correlationId);
        await click(p,role,'Start work','start',{},422);await snap(p,'blocked-'+name);
        assert(!(await get(role,'execution?projectId='+A)).items.find(row=>row.id===j.id).started);
        console.log('PASS UI refused',name,width,code);
      }
      const p=await board('managera',jobs.find(i=>i.bookingId===book.Surface1.id).assignmentId,1440);
      await snap(p,'manager-sequence');
      fs.writeFileSync(process.env.S05_CLOCK,new Date(Date.parse(book.Earth12.start)+60000).toISOString());
    }
    if(base==='pilot')await run(1);
    if(base==='dress'){
      for(const day of [36,37,38])await run(day);
      fs.writeFileSync(process.env.S05_CLOCK,new Date(Date.parse(book.Show.start)+60000).toISOString());
      const pm=roles.get('managera');
      for(const route of ['projects/'+A,'work-zones','vendors','operations/orders','operations/extents','work-dependencies']){
        await pm.goto(origin+'/'+route+'?projectId='+A);
        await pm.waitForTimeout(1500);
        console.log('Walkthrough',route.split('/')[0],new URL(pm.url()).pathname.split('/').slice(0,2).join('/'),(await pm.locator('main').innerText()).length);
        assert.equal(new URL(pm.url()).pathname,'/'+route);await snap(pm,'walk-'+route.split('/').at(-1).replace(A,'project'));
      }
    }
    if(base==='browser')for(const day of [2,3,4])await run(day);
    if(base==='mobile'){
      const j=(await get('vendora','execution?projectId='+A)).items.find(j=>j.status==='SUBMITTED_FOR_REVIEW');
      for(const width of [320,360,390,768,1280,1440]){
        const p=await board('vendora',j.assignmentId,width);
        await p.locator('summary').filter({hasText:'Progress history'}).first().click();
        await p.locator('summary').filter({hasText:'Progress history'}).first().scrollIntoViewIfNeeded();
        await snap(p,'progress-'+width);console.log('PASS responsive',width);
      }
    }
    assert.deepEqual(errors,[]);
  }
  if(base==='showcase'){
    const {get,A}=await import('./s05-base.mjs');
    const assignment=(await get('managera','delivery?projectId='+A)).items.find(i=>i.entries.some(e=>e.kind==='REINSPECT'));
    assert(assignment&&assignment.verified&&assignment.dailyConfirmed===2);
    const {assignmentId,id}=assignment;
    const stages=[
        ['vendora','execution','Progress history','day1-progress'],
        ['reviewera','delivery','Visual fail','day2-inspection'],
        ['sponsora','delivery','Reverse simulation','day3-reversal'],
        ['managera','delivery','Mapped cases','day4-complaint']];
    for(const [role,route,caption,slug] of stages){
        const p=await sign(role);
        await p.goto(origin+'/operations/'+route+'?projectId='+A+(route==='execution'?'&assignment='+assignmentId:'&item='+id));
        const selector=p.locator('select[name='+(route==='execution'?'job':'deliveryJob')+']');
        await selector.waitFor();assert.equal(await selector.inputValue(),route==='execution'?assignmentId:id);
        const h=p.locator('summary').filter({hasText:caption}).first();
        await h.waitFor({timeout:15000});await h.click();await h.evaluate(e=>e.scrollIntoView({block:'start'}));
        assert(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1));
        await shot(p,slug);console.log('PASS connected',role,slug,assignment.assignmentCode);
        await p.close();
    }
    assert.deepEqual(errors,[]);
  }
  if(base==='queue'){
    const {get,A}=await import('./s05-base.mjs');
    const state=await get('managera','delivery?projectId='+A);
    const j=state.items.find(i=>i.entries.some(e=>e.kind==='REINSPECT'));
    assert(j&&j.verified&&j.outstanding===3800);
    const p=await sign('managera');await p.goto(origin+'/operations/delivery?projectId='+A+'&item='+j.id);
    await p.locator('select[name=command]').waitFor();
    const summary=p.locator('summary').filter({hasText:'Open decisions'}).first();
    await summary.click();
    const count=Number((await summary.textContent()).match(/\d+/)[0]);
    assert(count>0);assert.equal(await summary.locator('..').locator('a').count(),count);
    for(const width of [320,360,390,768,1280,1440]){
        await p.setViewportSize({width,height:840});
        const d=await p.evaluate(()=>document.documentElement.scrollWidth-innerWidth);
        console.log('check queue width',width,d);assert(d<=1);
        if(width===390||width===1280)await shot(p,'queue-'+width);
    }
    await summary.click();
    const balances=p.locator('summary').filter({hasText:'Supplier and equipment balances'}).first();
    await balances.click();await balances.scrollIntoViewIfNeeded();
    assert((await balances.locator('..').innerText()).includes('45000'));await shot(p,'ledger');
    const download=p.waitForEvent('download');
    await p.getByRole('button',{name:'Export redacted summary'}).click();
    const file=await download,txt=fs.readFileSync(await file.path(),'utf8');
    assert.equal(JSON.parse(txt).redacted.length,state.items.length);
    assert(!/description|password|terms|feedback|digest|original/i.test(txt));
    const stranger=await sign('vendorb');
    await stranger.goto(origin+'/operations/delivery?projectId='+A+'&item='+j.id);
    await stranger.locator('select[name=deliveryJob]').waitFor();assert.notEqual(await stranger.locator('select[name=deliveryJob]').inputValue(),j.id);
    assert(!(await stranger.locator('main').innerText()).includes(j.assignmentCode));
    assert.deepEqual(errors,[]);console.log('PASS scoped dashboard links',count,'export rows',state.items.length,'other contractor excluded');
  }
  if(base==='cold'){
    const {get,A}=await import('./s05-base.mjs');
    const {randomUUID}=await import('node:crypto');
    const profile=path.join(process.env.S03_DIR,'Offline-'+randomUUID());
    const password=randomUUID();
    const selected=(await get('vendora','execution?projectId='+A)).items.find(x=>x.assignmentId&&x.confirmed===2&&x.start===JSON.parse(fs.readFileSync(path.join(process.env.S03_DIR,key+'-slots.json'))).Earth37.start);
    assert(selected);
    const job=async()=> (await get('vendora','delivery?projectId='+A)).items.find(i=>i.id===selected.id);
    const url=origin+'/operations/delivery?projectId='+A+'&item='+selected.id;
    const launch=()=>chromium.launchPersistentContext(profile,{viewport:{width:390,height:844}});
    let ctx=await launch();
    try{
      const name=key+'vendora';process.env['S01_'+name]=process.env.S03_PASS;
      const login=async p=>{
        await p.route('https://**/*',r=>r.abort());await p.goto(origin+'/login');
        await p.locator('#email').fill(credentials(name).email);await p.locator('#password').fill(credentials(name).password);
        await p.locator('#password').press('Enter');await p.waitForURL(u=>u.pathname!=='/login');
        await p.goto(url);await p.locator('select[name=command]').waitFor();
      };
      let p=await ctx.newPage();await login(p);
      const challenge=async()=>{
          await p.locator('select[name=command]').selectOption('CHALLENGE');
          const f=p.locator('form[aria-label="Issue capture challenge"]');
          await f.locator('[name=reason]').fill('Synthetic offline trial');
          const reply=p.waitForResponse(r=>r.url().endsWith('/delivery/record'));
          await f.locator('button[type=submit]').click();
          await p.locator('dialog input').fill(factor(name));
          await p.locator('dialog button[value=verify]').click();assert.equal((await reply).status(),200);
      };
      await challenge();
      const open=async()=>{
        const h=p.locator('summary').filter({hasText:'Capture and sync'});
        await h.waitFor();if(!await h.evaluate(s=>s.parentElement.open))await h.click();
        return p.locator('form[aria-label="Evidence capture"]');
      };
      const f=await open();
      await p.waitForFunction(async()=>Boolean((await navigator.serviceWorker.getRegistration('/field/drafts.html'))?.active));
      await ctx.setOffline(true);
      for(const [i,view] of ['BEFORE','DURING'].entries()){
        const raw=await p.evaluate(k=>{
          const c=document.createElement('canvas');c.width=1024;c.height=768;
          const g=c.getContext('2d');g.fillStyle='#eee';g.fillRect(0,0,1024,768);g.fillStyle='#142845';
          for(let n=0;n<300;n++)g.fillRect(Math.random()*1000,Math.random()*720,15,40);
          g.font='60px sans-serif';g.fillText('SYNTHETIC QA '+k,100,350);
          return c.toDataURL().split(',')[1];
        },i);
        await f.locator('[name=view]').selectOption(view);
        await f.locator('[name=photo]').setInputFiles({name:'field.png',mimeType:'image/png',buffer:Buffer.from(raw,'base64')});
        await f.locator('[name=passphrase]').fill(password);
        await f.locator('button[value=draft]').click();
        await f.getByText('Encrypted draft saved.',{exact:false}).waitFor();
        await f.locator('button[value=draft]:enabled').waitFor();await p.waitForTimeout(500);
      }
      await ctx.clearCookies();await ctx.close();
      ctx=await launch();await ctx.setOffline(true);
      p=await ctx.newPage();await p.goto(origin+'/field/drafts.html');
      await p.locator('input').fill(randomUUID());await p.getByText('Unlock drafts').click();
      await p.getByText('No matching drafts.').waitFor();
      await p.locator('input').fill(password);await p.getByText('Unlock drafts').click();
      await p.getByText('2 unlocked').waitFor();assert.equal(await p.locator('img').count(),2);
      await shot(p,'cold-unlock');
      await p.locator('#lock').click();assert.equal(await p.locator('img').count(),0);
      console.log('PASS two encrypted views after Chromium restart offline, wrong password rejected, relocked');
      await ctx.setOffline(false);await p.evaluate(()=>{localStorage.clear();sessionStorage.clear()});await login(p);
      for(const view of ['BEFORE','DURING']){
        const form=await open();await form.locator('[name=view]').selectOption(view);
        await form.locator('[name=passphrase]').fill(password);
        const reply=p.waitForResponse(r=>r.url().endsWith('/delivery/capture'),{timeout:45000});
        await form.locator('button[value=sync]').click();
        await p.locator('dialog input').fill(factor(name),{timeout:10000});
        await p.locator('dialog button[value=verify]').click();
        const r=await reply;assert.equal(r.status(),200,(await r.json()).message);
        await p.waitForTimeout(1000);await p.reload();
      }
      const photos=(await job()).entries.filter(e=>e.kind==='PHOTO');
      assert(photos.some(e=>e.reference==='DURING')&&photos.some(e=>e.reference==='BEFORE'));
      console.log('PASS multiple saved views synced with same challenge across revisions');
    }finally{await ctx.clearCookies().catch(()=>{});await ctx.close()}
  }
  if(base==='walk'){
    const {get,A}=await import('./s05-base.mjs');
    const state=await get('managera','execution?projectId='+A);
    const sample=state.items.find(j=>j.confirmed===40);
    assert(sample&&sample.pausedMinutes===30);
    const saved=state.choices.find(b=>b.code==='EARTH'&&Date.parse(b.start)<=Date.parse(state.now)&&Date.parse(b.end)>Date.parse(state.now));
    assert(saved,'No available manual demonstration reservation');
    const manager=await sign('managera');
    await manager.goto(origin+'/operations/execution?projectId='+A);
    const slot=manager.locator('select[name=slot]');await slot.waitFor();
    await slot.selectOption(saved.bookingId+'/'+saved.lineId);
    await manager.locator('form[aria-label="Allocate work"]').waitFor();
    console.log('PASS live manager allocation ready, QA slot',saved.start);
    const p=await sign('vendora');
    await p.goto(origin+'/operations/execution?projectId='+A+'&assignment='+sample.assignmentId);
    const link=p.getByRole('link',{name:'Evidence, inspection and bills'});
    const history=p.locator('summary').filter({hasText:'Progress history'}).first();
    await history.waitFor();
    for(const width of [320,360,390,768,1280,1440]){
      await p.setViewportSize({width,height:840});
      await history.focus();await p.keyboard.press('Enter');
      assert(await history.evaluate(s=>s.parentElement.open));
      await p.keyboard.press('Space');assert(!await history.evaluate(s=>s.parentElement.open));
      const excess=await p.evaluate(()=>document.documentElement.scrollWidth-innerWidth);
      assert(excess<=1);console.log('PASS keyboard',width,excess);
    }
    await p.setViewportSize({width:390,height:844});
    await link.focus();await p.keyboard.press('Enter');
    await p.locator('select[name=deliveryJob]').waitFor();
    assert.equal(await p.locator('select[name=deliveryJob]').inputValue(),sample.id);
    await p.getByText('76000',{exact:true}).first().waitFor();
    await p.reload();await p.getByText('76000',{exact:true}).first().waitFor();
    const citizen=await browser.newPage();await citizen.goto(origin+'/community');
    await citizen.getByText('LANE_CLOSURE',{exact:true}).first().waitFor();
    assert.deepEqual(errors,[]);console.log('PASS live port 4281, shift to same bill by keyboard, simulated net after reload, signed-out notice');
  }
  if(base==='portfolio'){
    const {get,A}=await import('./s05-base.mjs');
    const assignment=(await get('managera','execution?projectId='+A)).items.find(i=>i.confirmed===40);
    const url=origin+'/operations/delivery?projectId='+A+'&item='+assignment.id;
    const doc=async()=> (await get('managera','delivery?projectId='+A)).items.find(i=>i.id===assignment.id);
    const pages=new Map();
    const open=async name=>{
        if(!pages.has(name))pages.set(name,await sign(name));
        const p=pages.get(name);await p.setViewportSize({width:name==='vendora'?390:1280,height:860});
        await p.goto(url);
        await p.locator('select[name=command]').waitFor({timeout:12000}).catch(async err=>{
            console.log('Missing command',new URL(p.url()).pathname,bad,errors,await p.locator('.reg [role=status]').first().textContent({timeout:1000}).catch(()=>''));throw err});
        assert.equal(await p.locator('select[name=deliveryJob]').inputValue(),assignment.id);
        return p;
    };
    const seq=[
        ['engineera','MEASURE',{reference:'MB-01',quantity:40,other:0,terms:'m'}],
        ['vendora','ACK',{reference:'MB-01'}],
        ['leada','CHECK',{reference:'MB-01',quantity:40}],
        ['issuera','CERTIFICATE',{reference:'CERT-01'}],
        ['vendora','DRAFT',{reference:'INV-'+key}],
        ['vendora','SUBMIT_BILL',{reference:'INV-'+key}],
        ['issuera','CERTIFY',{reference:'INV-'+key,rate:5,until:'2028-06-16T12:00',terms:'QA agreed retention'}],
        ['sponsora','PREPARE',{reference:'SIM-01',quantity:76000,until:'2027-02-01T12:00'}],
        ['issuera','AUTHORISE',{reference:'SIM-01'}],
        ['sponsora','PENDING',{reference:'SIM-01'}],
        ['sponsora','SETTLE',{reference:'SIM-01'}]
    ];
    for(const [role,kind,values] of seq){
        const current=await doc();
        if(current.entries.some(e=>e.kind===kind)){console.log('Already recorded',kind);continue}
        const p=await open(role);await p.locator('select[name=command]').selectOption(kind);
        const f=p.locator('form:has(button[type=submit])').last();
        for(const [key,value] of Object.entries({...values,reason:'Synthetic rehearsal '+kind}))await f.locator('[name='+key+']').fill(String(value),{timeout:3500});
        const response=p.waitForResponse(r=>r.url().endsWith('/delivery/record'));
        await f.locator('button[type=submit]').click();
        await p.locator('dialog input').fill(factor(key+role),{timeout:7000});
        await p.locator('dialog button[value=verify]').click();
        const r=await response,body=await r.json();
        console.log('Angular',role,kind,r.status(),body.message);assert.equal(r.status(),200);
        await p.locator('.reg > button:enabled').waitFor();assert((await doc()).entries.some(e=>e.kind===kind));
        const overflow=await p.evaluate(()=>document.documentElement.scrollWidth-innerWidth);
        assert(overflow<=1,'overflow '+overflow);
        if(['MEASURE','SUBMIT_BILL','CERTIFY','PENDING','SETTLE'].includes(kind))await shot(p,'billing-'+kind);
    }
    const done=await doc();assert.equal(done.simulatedPaid,76000);assert.equal(done.outstanding,0);
    assert.equal(done.entries.find(e=>e.kind==='CERTIFY').details.retained,4000);
    const p=await open('vendora');await p.getByText('76000',{exact:true}).first().waitFor();await shot(p,'billing-reopened');
    const publicPage=await browser.newPage();await publicPage.goto(origin+'/community');
    await publicPage.getByText('LANE_CLOSURE',{exact:true}).first().waitFor();await shot(publicPage,'public');
    assert.deepEqual(errors,[]);console.log('PASS Angular measured 40, gross 80000, retained 4000, simulated 76000, public notice');
  }
  if(base==='offline'){
    const {get,A}=await import('./s05-base.mjs');
    const j=(await get('vendora','execution?projectId='+A)).items.find(j=>j.confirmed===2);
    const p=await sign('vendora');
    const url=origin+'/operations/delivery?projectId='+A+'&item='+j.id;
    await p.setViewportSize({width:390,height:844});await p.goto(url);
    const existing=(await get('vendora','delivery?projectId='+A)).items.find(i=>i.id===j.id);
    if(!existing.entries.some(e=>e.kind==='CHALLENGE')){
        await p.locator('select[name=command]').selectOption('CHALLENGE');
        const f=p.locator('form[aria-label="Issue capture challenge"]');
        await f.locator('[name=reason]').fill('QA device draft');
        const reply=p.waitForResponse(r=>r.url().endsWith('/delivery/record'));
        await f.locator('button[type=submit]').click();
        await p.locator('dialog input').fill(factor(key+'vendora'));
        await p.locator('dialog button[value=verify]').click();assert.equal((await reply).status(),200);
    }
    const open=async()=>{const s=p.locator('summary').filter({hasText:'Capture and sync'});await s.click();};
    await open();
    const f=p.locator('form[aria-label="Evidence capture"]');
    const password=(await import('node:crypto')).randomUUID();
    const file=Buffer.from(await p.evaluate(()=>{
        const c=document.createElement('canvas');c.width=1024;c.height=768;
        const g=c.getContext('2d');g.fillStyle='#eee';g.fillRect(0,0,1024,768);g.fillStyle='#142845';
        for(let i=0;i<230;i++)g.fillRect(Math.random()*1000,Math.random()*720,15,40);
        g.font='60px sans-serif';g.fillText('SYNTHETIC DRAFT',85,350);
        return c.toDataURL().split(',')[1];
    }),'base64');
    await p.context().setOffline(true);
    await f.locator('[name=photo]').setInputFiles({name:'qa.png',mimeType:'image/png',buffer:file});
    await f.locator('[name=passphrase]').fill(password);
    await f.locator('button[value=draft]').click();await f.getByText('Encrypted draft saved.',{exact:false}).waitFor();
    assert(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1));
    await f.locator('[name=passphrase]').fill('');
    await shot(p,'offline-draft');await p.context().setOffline(false);
    await p.reload();await open();await f.getByText('Encrypted drafts on this device',{exact:false}).waitFor();
    await f.locator('[name=passphrase]').fill(password);
    const reply=p.waitForResponse(r=>r.url().endsWith('/delivery/capture'));
    await f.locator('button[value=sync]').click();await p.locator('dialog input').fill(factor(key+'vendora'));
    await p.locator('dialog button[value=verify]').click();
    const r=await reply;assert.equal(r.status(),200,(await r.json()).message);
    console.log('PASS offline Chromium draft, reload online, decrypt and sync one image',r.status());
    assert.deepEqual(errors,[]);
  }
  console.log('Errors',errors,bad);
}finally{await browser.close();server.close();server.closeAllConnections()}
