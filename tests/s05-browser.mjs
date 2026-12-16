import {credentials,factor} from './qa.mjs';
import assert from 'node:assert/strict';
import fs from 'node:fs';

export async function verify(browser,origin){
    const key=process.env.S03_RUN,dir=process.env.S03_DIR+'/mobile',sessions={},rows=[],errors=[];
    const {sites,today}=JSON.parse(fs.readFileSync(process.env.S03_DIR+'/sites.json','utf8'));
    assert(/^q[0-9a-f]{8}$/.test(key));
    fs.mkdirSync(dir,{recursive:true});
    const save=()=>fs.writeFileSync(dir+'/matrix.json',JSON.stringify(rows));
    const stamp=(day,h)=>new Date(Date.parse(today)+(day*24+h)*3600000).toISOString().slice(0,16);
    async function open(name,route,locator){
        let p=sessions[name];
        if(!p){
            p=await browser.newPage({viewport:{width:1280,height:880}});sessions[name]=p;p.setDefaultTimeout(40000);
            p.on('response',r=>{if(r.status()>=400||r.url().includes('/api/v1/reservations'))console.log('Response',new URL(r.url()).pathname,r.status())});
            p.on('console',m=>{if(m.type()==='error'){if(m.text().startsWith('ERROR')){errors.push('Render');console.log(m.text().slice(0,370))}}});
            p.on('pageerror',e=>{errors.push(e.name);console.log(e.name,e.message.slice(0,100))});
            await p.route('https://**/*',r=>r.abort());
            if(name.startsWith(key))process.env['S01_'+name]=process.env.S03_PASS;
            const account=credentials(name);
            await p.goto(origin+'/login');
            await p.waitForSelector('button[type=submit]:enabled');
            await p.locator('#email').fill(account.email);await p.locator('#password').fill(account.password);
            await p.locator('#password').press('Enter');await p.waitForURL(u=>u.pathname!=='/login');
        }
        await p.goto(origin+route);
        await p.locator(locator).first().waitFor({timeout:16000}).catch(async e=>{
            console.log('Missing UI',new URL(p.url()).pathname,await p.locator('h1,h2,.reg > [role=status]').allTextContents());
            throw e;
        });
        assert.equal(new URL(p.url()).pathname,route);
        console.log('OPEN',route);
        return p;
    }
    async function measure(p,role,element,action){
        const route=new URL(p.url()).pathname;
        for(const width of [320,360,390,768,1280]){
            await p.setViewportSize({width,height:880});await p.waitForTimeout(180);
            await element.focus();await element.scrollIntoViewIfNeeded();
            const [overflow,reachable]=await element.evaluate(el=>{
                const r=el.getBoundingClientRect();
                return [document.documentElement.scrollWidth-innerWidth,document.activeElement===el&&r.left>=-1&&r.right<=innerWidth+1&&el.scrollWidth<=el.clientWidth+1];
            });
            const screenshot=role+'-'+route.split('/')[1]+'-'+width+'.png';
            await p.screenshot({path:dir+'/'+screenshot,mask:[p.locator('aside,header,dialog,.leaflet-container')],maskColor:'#e2e8f0'});
            const pass=reachable&&overflow===0;
            rows.push([route,role,width,overflow,action,pass?'PASS':'FAIL',screenshot]);save();
            if(!pass)console.log('FAIL layout',route,width,overflow,reachable);
        }
        await p.setViewportSize({width:1280,height:880});
        // 1280 physical pixels at 200% browser scaling. Root CSS zoom alone
        // does not adjust media queries or the browser's layout viewport.
        const client=await p.context().newCDPSession(p);
        await client.send('Emulation.setDeviceMetricsOverride',{width:640,height:440,deviceScaleFactor:2,mobile:false});
        await element.focus();await element.scrollIntoViewIfNeeded();
        const zoom=await element.evaluate(e=>[e===document.activeElement,devicePixelRatio,innerWidth,document.documentElement.scrollWidth]);
        console.log('2x',route,zoom);
        assert.deepEqual(zoom,[true,2,640,640]);
        await client.send('Emulation.clearDeviceMetricsOverride');await client.detach();
        await p.setViewportSize({width:390,height:880});
    }
    async function send(p,name,caption,endpoint,expected,start=84){
        const f=p.locator('form').filter({has:p.getByRole('button',{name:caption,exact:true})});
        const fill=async(k,v)=>f.locator('[name="'+k+'"]').fill(v);
        if(await f.locator('[name=start]').count()){
            await f.locator('[name=part]').selectOption(sites.WEST.segments.A1);
            await fill('start',stamp(start,9));await fill('end',stamp(start,10));
        }
        await fill('reason','QA browser review');
        const result=p.waitForResponse(r=>r.url().endsWith(endpoint)&&r.request().method()==='POST');
        await f.locator('button[type=submit]').press('Enter');
        await p.locator('dialog input').fill(factor(key+name+'a'));
        await p.locator('dialog button[value=verify]').click();
        const r=await result;console.log('UI',caption,r.status());assert.equal(r.status(),expected);
        await p.waitForFunction(()=>document.querySelector('.reg > [role=status]')===document.activeElement);
        await p.locator('.reg > button:enabled').first().waitFor();
        return (await r.json()).data;
    }
    if(process.env.S05_STALE==='1'){
        const {post,get,reason,A}=await import('./s05-base.mjs');
        const {createHash,randomUUID}=await import('node:crypto');
        const c=sites.STREET;
        const u=await get('managera','reservations?projectId='+A);
        const when=Date.parse(u.now),iso=ms=>new Date(when+ms).toISOString();
        const window={orderId:c.id,orderRevision:c.rev,segmentId:c.segments.FULL,activity:c.activity,vendorId:c.vendor,mode:c.mode,
            mapRevision:c.mapRevision,timeZone:u.zone,start:iso(0),end:iso(1800000)};
        const ref='QA-'+randomUUID(),bytes=Buffer.from(ref),file={content:bytes.toString('base64'),source:ref,fileName:'synthetic.txt',digest:createHash('sha256').update(bytes).digest('hex')};
        let booked=u.bookings.find(r=>r.orderId===c.id&&Date.parse(r.start)===when&&r.status==='RESERVED');
        let verified=u.permits.find(p=>p.status==='VERIFIED'&&Date.parse(p.start)===when&&u.scopes.some(x=>x.permitId===p.id&&x.orderId===c.id));
        if(!verified){
            const permit=await post('coordinatora','permits/record',{window,issuerId:A+'org',kind:'ROAD',reference:ref,conditions:reason,
                opens:'09:00:00',closes:'12:00:00',file,lead:c.lead,reason});
            verified=await post('verifiera','permits/verify',{id:permit.id,decision:'VERIFY',reason},permit.revision);
        }
        booked??=await post('plannera','reservations/reserve',{window,reason},c.rev);
        const p=await open(key+'leada','/operations/reservations','[name=workOrder]');
        await p.locator('[name=workOrder]').selectOption(c.id);
        await p.getByLabel('Time and location').selectOption(booked.id);
        const caption='Record site occupation';
        await p.getByRole('button',{name:caption,exact:true}).waitFor();
        await post('verifiera','permits/withdraw',{id:verified.id,reason,decision:'WITHDRAWN'},verified.revision);
        await send(p,'lead',caption,'/reservations/occupy',422);
        const feedback=await p.locator('.reg > [role=status]').innerText();
        assert(feedback.includes('permit does not cover')&&feedback.includes('அனுமதி'));
        await p.screenshot({path:dir+'/stale-denied.png',mask:[p.locator('aside,header,.leaflet-container')],maskColor:'#e2e8f0'});
        const after=await get('managera','reservations?projectId='+A);
        assert.equal(after.bookings.find(b=>b.id===booked.id).status,'RESERVED');
        await post('managera','reservations/cancel',{id:booked.id,reason},booked.revision);
        console.log('PASS stale browser denied, reservation unchanged');return;
    }
    for(const [role,route,caption] of [['planner','reservations','Check availability'],['lead','permits','Check access now']]){
        const p=await open(key+role+'a','/operations/'+route,'[name=workOrder]');
        await p.locator('[name=workOrder]').selectOption(sites.WEST.id);
        const button=p.getByRole('button',{name:caption,exact:true});
        await button.waitFor();
        assert(await p.locator('.reg input:visible,.reg select:visible').evaluateAll(list=>list.every(e=>e.labels.length>0)));
        if(role==='planner'){
            const list=p.getByText('Location list',{exact:true});
            await list.press('Enter');await p.getByText(/A1 · 0–80 m/).first().waitFor();await list.press('Enter');
        }
        await measure(p,role,button,'Keyboard focus and 200% zoom, '+caption);
        const result=await send(p,role,caption,role==='planner'?'/reservations/check':'/permits/validate',200,85);
        if(role==='planner'){
            await p.getByText('Make a reservation',{exact:true}).press('Enter');
            const booked=await send(p,role,'Reserve slot','/reservations/reserve',result.ready?200:409,85);
            if(result.ready)assert.equal(booked.status,'RESERVED');
            assert.equal((await send(p,role,caption,'/reservations/check',200,85)).ready,false);
        }else{
            assert.equal(result.ready,false);
            await p.getByText(/Road · v2 · A1/).first().waitFor();
            await p.locator('[name=workOrder]').selectOption(sites.STREET.id);
            await p.getByText(/WITHDRAWN · RESOLVED/).first().waitFor();
            await p.getByText(/· Street$/).first().waitFor();
        }
        assert((await p.locator('.reg > [role=status]').innerText()).includes('அனுமதி'));
    }
    for(const [route,role] of [['work-zones','officer'],['work-allocation','officer'],['work-allocation/s01-work-A','officer'],['my-work','vendorA'],['work-dependencies','officer']]){
        const box='section[aria-label="Site access"]';
        const account=role==='officer'&&!route.includes('/')?key+'managera':role==='vendorA'?key+'vendora':role;
        const p=await open(account,'/'+route,box);
        const toggle=p.locator(box+' summary');
        await toggle.press('Enter');await p.locator(box+' details[open]').waitFor();
        await measure(p,account.replace(key,'')+(route.includes('/')?'-detail':''),toggle,'Open access details with Enter');
        await p.locator(box+' a').first().press('Enter');await p.waitForURL(u=>u.pathname==='/operations/reservations');
        await p.getByRole('heading',{name:'Spatial reservations'}).waitFor();
        await p.close();delete sessions[account];
    }
    assert.deepEqual(errors,[]);assert.equal(rows.filter(r=>r[5]!=='PASS').length,0);
    console.log('PASS',rows.length,'measurements, focus, labels, translated feedback, advisory checks and conflict');
}
