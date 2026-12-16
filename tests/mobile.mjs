import fs from 'node:fs';
import path from 'node:path';
import {credentials,factor} from './qa.mjs';
import assert from 'node:assert/strict';
const titles=['Email','Insufficient Role','Infrastructure Operations Overview','Infrastructure Projects','QA corridor shared','Project Activity','Geographical Work Zones','PIN-Code-Based','QA work A','QA work A','Infrastructure Work Dependency','Vendor Work Orders','Contractor & Vendor','QA contractor A','Contractor Operational Audit','WorkerTrust','InfraPulse Intelligence','AI Visual Quality','Quality Inspection & Human','QA-S02','Corrective Action & Rework','Vendor Remediation','Photographic Evidence','Milestone & Payment','Operational Analytics','Contractor Performance','QA contractor A','Multi-Contractor','Project Performance','Centralized Enterprise','Centralized Enterprise','Enterprise Data','Platform User','Organisations and representatives','Record assurance','Operator Profile','Route Not Found'];
const all=[...fs.readFileSync('frontend/src/routes.ts','utf8').matchAll(/\{path:"([^"]+)",component:/g)].map(m=>m[1]).filter(r=>!['tenders','operations/packages','operations/extents','operations/terms','operations/orders','operations/reservations','operations/permits','operations/notices'].includes(r));
const csv=row=>row.map(v=>'"'+String(v).replaceAll('"','""').replaceAll('\n',' ')+'"').join(',')+'\n';
export async function mobile(browser,origin){
    const setup=await (await fetch(origin+'/api/health/setup')).json();
    assert.equal(setup.qa,true);
    assert.equal(setup.code,'READY');
    assert.equal(titles.length,all.length);
    const phase=process.argv.includes('--baseline')?'before':'after';
    const output=path.join(process.env.LOCALAPPDATA,'InfraPulse Recovery 02',phase);
    fs.mkdirSync(output,{recursive:true});
    const filename=path.join(output,'measures.csv');
    fs.writeFileSync(filename,'');
    let fails=0;
    const sessions={};
    async function session(role){
        if(sessions[role])return sessions[role];
        const page=await browser.newPage({viewport:{width:390,height:850}});
        await page.route('https://**/*',r=>r.abort());
        if(role!=='guest'){
            const c=credentials(role);
            await page.goto(origin+'/login');
            await page.locator('#email').fill(c.email);
            await page.locator('#password').fill(c.password);
            await page.waitForSelector('button[type=submit]:enabled');
            await page.locator('#password').press('Enter');
            await page.waitForURL(url=>url.pathname!=='/login');
        }
        return sessions[role]=page;
    }
    for(const [index,route] of all.entries()){
        if(phase==='before'&&route.startsWith('operations/'))continue;
        const role=route==='login'?'guest':route==='users'?'admin':['my-work','my-corrective-actions','evidence'].includes(route)?'vendorA':
            route.startsWith('human-review')||route==='quality-inspection'||route==='corrective-actions'?'alternate':'officer';
        const page=await session(role);
        const dest='/'+route.replace(':reviewId','s02-review').replace(':id',route.startsWith('projects')?'s01-shared':route.includes('vendors')?'s01-vendorA':'s01-work-A').replace('**','missing-qa-route');
        await page.setViewportSize({width:390,height:850});
        await page.goto(origin+dest);
        const expected=titles[index];
        const selector=['login','unauthorized'].includes(route)?'body':'main';
        await page.waitForFunction(([s,x])=>document.querySelector(s)?.innerText.toLowerCase().includes(x.toLowerCase()),[selector,expected],{timeout:5000}).catch(()=>{});
        await page.waitForTimeout(250);
        for(const width of phase==='before'?[390]:[320,360,390,768,1366]){
            await page.setViewportSize({width,height:850});
            await page.waitForTimeout(130);
            const actual=await page.evaluate(([selector,expected])=>{
                const root=document.querySelector(selector);
                const visible=n=>n.getBoundingClientRect().width>0&&n.getBoundingClientRect().height>0;
                const d=document.documentElement;
                const hits=[...document.querySelectorAll('body *')].filter(n=>{
                    const box=n.getBoundingClientRect();
                    return box.right>innerWidth+1 && box.left<innerWidth && visible(n)&&!n.closest('table, .leaflet-pane');
                }).sort((a,b)=>b.getBoundingClientRect().right-a.getBoundingClientRect().right);
                const worst=hits[0];
                const cause=worst?[worst.tagName, String(worst.className).slice(0,68),Math.round(worst.getBoundingClientRect().right)].join(' '):'none';
                const valid=root?.innerText.toLowerCase().includes(expected.toLowerCase());
                const nodes=[...root?.querySelectorAll('button,a[href],input,select,textarea')||[]].filter(n=>!n.disabled&&visible(n));
                const primary=selector==='body'&&document.querySelector('#email')||nodes.find(n=>n.innerText?.trim()||n.getAttribute('aria-label')||n.title)||nodes[0];
                let reachable=false,label='none';
                if(primary){
                    label=(primary.innerText||primary.getAttribute('aria-label')||primary.title||primary.name||primary.tagName).trim().slice(0,55);
                    primary.focus({preventScroll:true});
                    primary.scrollIntoView({block:'center',inline:'nearest'});
                    const b=primary.getBoundingClientRect();
                    reachable=document.activeElement===primary && b.left>=-1 && b.right<=innerWidth+1 && b.bottom<=innerHeight+1;
                    primary.blur();scrollTo(0,0);
                }
                return {valid,reachable,label,viewport:innerWidth,doc:d.scrollWidth,delta:d.scrollWidth-innerWidth,cause,heading:root?.querySelector('h1,h2')?.innerText?.slice(0,70)};
            },[selector,expected]);
            const ok=actual.valid && actual.viewport===width && actual.delta===0 && actual.reachable && new URL(page.url()).pathname===dest;
            const proof=index+'-'+width+'.jpg';
            await page.screenshot({path:path.join(output,proof),type:'jpeg',quality:54,animations:'disabled',timeout:9000});
            const cause=!actual.valid?'Expected '+expected+' observed '+(actual.heading||'missing'):actual.delta?actual.cause:!actual.reachable?'Control unreachable':actual.cause==='none'?'Fits':'Contained '+actual.cause;
            fs.appendFileSync(filename,csv([phase,dest,role,'heading '+expected,actual.viewport,actual.doc,actual.delta,cause,actual.label,ok?'PASS':'FAIL',phase+'/'+proof]));
            if(!ok){fails++;console.log('FAIL',route,width,actual.delta,cause,actual.label);}
        }
    }
    if(phase==='after'){
        const scenario=async (role,route,width,height,name,expected,run)=>{
            const page=await session(role);
            let cause='Fits',status='PASS';
            const proof='check-'+name+'.jpg';
            try{
                await page.setViewportSize({width,height});
                await run(page);
                assert.equal(new URL(page.url()).pathname,route);
            }catch(e){cause=e.name+' '+e.message.split('\n')[0].slice(0,110);status='FAIL';}
            const [viewport,doc]=await page.evaluate(()=>[innerWidth,document.documentElement.scrollWidth]);
            if(doc!==viewport){cause='page overflow';status='FAIL';}
            if(status!=='PASS'){fails++;console.log('FAIL',name,cause);}
            await page.screenshot({path:path.join(output,proof),type:'jpeg',quality:60,animations:'disabled'});
            fs.appendFileSync(filename,csv([phase,route,role,name,viewport,doc,doc-viewport,cause,expected,status,phase+'/'+proof]));
        };
        await scenario('officer','/work-allocation',390,850,'allocation-filter','No assignment to an unverified or specialist party',async p=>{
            const response=p.waitForResponse(r=>r.url().endsWith('/v1/parties'),{timeout:15000});
            await p.goto(origin+'/work-allocation');
            assert.equal((await response).status(),200);
            const control=p.getByLabel('Eligible vendor',{exact:true});
            await control.waitFor({timeout:5000});
            assert(await control.isDisabled());
            assert.equal(await control.locator('option[value="s01-vendorA"],option[value="s01-vendorB"]').count(),0);
        });
        await scenario('officer','/operations/parties',360,800,'register-party','Register and reload organisation',async p=>{
            await p.goto(origin+'/operations/parties');
            const form=p.locator('form').filter({hasText:'Register qualification'});
            const ref='Mobile'+Date.now();
            const date=days=>new Date(Date.now()+days*86400000).toISOString().slice(0,16);
            await form.locator('[name=kind]').selectOption('DEPARTMENT',{timeout:10000});
            for(const [key,value] of Object.entries({name:ref,issuer:'QA',legalReference:ref,contact:'QA',categories:'TRENCHING',pins:'400001',evidence:'QA-document',validFrom:date(-1),validTo:date(3)}))
                await form.locator('[name='+key+']').fill(value,{timeout:4000});
            await form.getByRole('button').click();
            await p.locator('dialog input').fill(factor('officer'),{timeout:6000});
            const response=p.waitForResponse(r=>r.url().endsWith('/parties/qualify'),{timeout:10000});
            await p.locator('dialog button[value=verify]').click();
            assert.equal((await response).status(),200);
            await p.reload();
            await p.getByText('Review '+ref,{exact:true}).waitFor({timeout:10000});
        });
        await scenario('officer','/operations/assurance',390,800,'preserve-release','Preserve and release QA evidence',async p=>{
            await p.goto(origin+'/operations/assurance');
            const reason='Temporary synthetic check '+Date.now();
            const verify=async(action,button)=>{
                await button.click({timeout:6000});
                await p.locator('dialog input').fill(factor('officer'),{timeout:6000});
                const response=p.waitForResponse(r=>r.url().endsWith('/assurance/'+action),{timeout:10000});
                await p.locator('dialog button[value=verify]').click();
                assert.equal((await response).status(),200);
            };
            const form=p.locator('form').filter({hasText:'Preserve records'});
            await form.locator('[name=projectId]').fill('s01-shared',{timeout:10000});
            await form.locator('[name=evidenceId]').fill('s01-media-B');
            await form.locator('[name=reason]').fill(reason);
            await verify('preserve',form.getByRole('button'));
            const held=p.locator('article').filter({hasText:reason});
            await held.locator('[name=reason]').fill('QA release',{timeout:10000});
            await verify('release',held.getByRole('button'));
            await held.getByText(/Released/).waitFor({timeout:10000});
        });
        await scenario('officer','/work-dependencies',390,850,'long-content','Read and filter project',async p=>{
            await p.goto(origin+'/work-dependencies');
            const select=p.getByLabel('Project scope',{exact:true});
            await select.waitFor({timeout:6000});
            const bounds=await select.evaluate(n=>{
                n.options[0].textContent='Synthetic project '+'W'.repeat(120);
                const before=n.getBoundingClientRect().right;
                n.style.maxWidth='none';n.parentElement.style.maxWidth='none';n.style.flexShrink='0';
                const natural=n.getBoundingClientRect().right;
                n.style.removeProperty('max-width');n.parentElement.style.removeProperty('max-width');n.style.removeProperty('flex-shrink');
                const header=document.querySelector('header>div');
                const wrapped=header.scrollWidth;
                header.style.flexWrap='nowrap';
                const unwrapped=header.scrollWidth;
                header.style.removeProperty('flex-wrap');
                return {before,natural,wrapped,unwrapped};
            });
            console.log('Controlled widths',JSON.stringify(bounds));
            assert(bounds.before<=390);
            await select.focus();
            await p.keyboard.press('ArrowDown');
        });
        await scenario('officer','/work-dependencies',320,740,'keyboard','Open and escape navigation',async p=>{
            const button=p.getByRole('button',{name:'Open navigation menu'});
            await button.focus({timeout:6000});await p.keyboard.press('Enter');
            await p.getByText('Close navigation',{exact:true}).waitFor({timeout:3000});
            await p.keyboard.press('Escape');
            assert(await button.evaluate(b=>b===document.activeElement));
        });
        for(const mode of ['denied','unsupported']){
            await scenario('vendorA','/evidence',320,760,mode,'Read capture status and instructions',async p=>{
                await p.addInitScript(mode=>Object.defineProperty(navigator,'geolocation',{configurable:true,
                    value:mode==='denied'?{getCurrentPosition:(_,deny)=>deny({code:1})}:undefined}),mode);
                await p.goto(origin+'/evidence');
                const capture=p.getByText('Mobile Field Capture',{exact:true});
                await capture.click({timeout:10000});
                const modal=p.getByRole('dialog');
                await modal.getByText(mode==='denied'?/Location permission denied/:/Unsupported on this device/).first().waitFor({timeout:4000});
                const overflow=await modal.evaluate(n=>n.scrollWidth-n.clientWidth);
                assert.equal(overflow,0,'dialog overflow '+overflow);
                const tree=await modal.ariaSnapshot();
                assert(tree.includes('Close dialog')&&tree.includes('Work assignment')&&tree.includes('Field inspection notes'));
                await modal.getByLabel(/Instructions/).selectOption('ta',{timeout:3000});
                assert(await modal.locator('[lang=ta]').first().isVisible());
                await modal.getByLabel('Field inspection notes').fill('QA draft');
            });
            await scenario('vendorA','/evidence',760,320,'rotate-'+mode,'Restore focus and retain draft',async p=>{
                const modal=p.getByRole('dialog');
                assert.equal(await modal.evaluate(n=>n.scrollWidth-n.clientWidth),0,'rotated dialog overflow');
                assert.equal(await modal.getByLabel('Field inspection notes').inputValue({timeout:2000}),'QA draft');
                await p.keyboard.press('Escape');
                await modal.waitFor({state:'hidden',timeout:2000});
                assert(await p.evaluate(()=>document.activeElement.innerText.includes('Mobile Field Capture')));
            });
        }
    }
    console.log(phase,'matrix failures',fails);
    if(phase==='after'&&fails)process.exitCode=1;
}
