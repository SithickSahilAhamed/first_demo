import assert from 'node:assert/strict';
import fs from 'node:fs';
import {credentials,factor,hash} from './qa.mjs';

export async function verify(browser,origin){
    const key=process.env.S03_RUN,dir=process.env.S03_DIR+'/mobile',pages={},errors=[];
    assert(/^q[0-9a-f]{8}$/.test(key));
    fs.mkdirSync(dir,{recursive:true});
    const file=dir+'/matrix.json',reopen=process.argv.includes('reopen');
    const rows=reopen?JSON.parse(fs.readFileSync(file,'utf8')):[];
    const by=(p,caption)=>p.getByRole('button',{name:caption,exact:true});
    const form=(p,caption)=>p.getByRole('form',{name:caption,exact:true});
    async function open(actor,register){
        let p=pages[actor];
        if(!p){
            p=await browser.newPage({viewport:{width:1280,height:850}});
            pages[actor]=p;p.setDefaultTimeout(28000);
            p.on('pageerror',e=>{errors.push(e.name);console.error(e.name,e.message.slice(0,70))});
            await p.route('https://**/*',r=>r.abort());
            const name=key+actor+'a';
            process.env['S01_'+name]=process.env.S03_PASS;
            const c=credentials(name);
            await p.goto(origin+'/login');
            await p.waitForSelector('button[type=submit]:enabled');
            await p.locator('#email').fill(c.email);
            await p.locator('#password').fill(c.password);
            await p.locator('#password').press('Enter');
            await p.waitForURL(u=>u.pathname!=='/login');
        }
        await p.goto(origin+'/operations/'+register);
        await p.waitForSelector('.reg h2');
        console.log('OPEN',register,actor);
        return p;
    }
    async function check(p,actor,caption,scenario){
        for(const width of [320,360,390,768,1280]){
            await p.setViewportSize({width,height:850});
            await p.waitForTimeout(150);
            const btn=by(p,caption).first();
            await btn.focus();await btn.scrollIntoViewIfNeeded();
            await btn.click({trial:true});
            const r=await btn.evaluate(b=>{
                const rect=b.getBoundingClientRect();
                return [document.documentElement.scrollWidth-innerWidth,rect.x>=-1&&rect.right<=innerWidth+1&&b===document.activeElement&&!b.disabled&&b.scrollWidth<=b.clientWidth+1];
            });
            const route=new URL(p.url()).pathname;
            const evidence=actor+'-'+scenario+'-'+width+'.png';
            await p.screenshot({path:dir+'/'+evidence,mask:[p.locator('aside, header, dialog')]});
            const pass=r[0]<=0&&r[1];
            rows.push([route,actor,width,scenario,r[0],r[1]?'reachable':'clipped',pass?'PASS':'FAIL',evidence]);
            fs.writeFileSync(file,JSON.stringify(rows));assert(pass,scenario+' '+width+' '+r);
        }
    }
    async function fill(f,values){
        for(const [name,value] of Object.entries(values)){
            const field=f.locator('[name="'+name+'"]');
            if(await field.evaluate(x=>x.tagName==='SELECT'))await field.selectOption(value);
            else await field.fill(value);
        }
    }
    async function send(p,actor,caption,route,expected=200,container=p){
        const f=form(container,caption);
        await fill(f,{reason:'Synthetic UI decision'});
        const response=p.waitForResponse(r=>r.url().endsWith('/'+route)&&r.request().method()==='POST');
        const submit=by(f,caption);
        await submit.focus();await submit.press('Enter');
        const challenge=p.locator('dialog input');
        await challenge.waitFor();
        await challenge.fill(factor(key+actor+'a'));
        await p.locator('dialog button[value=verify]').click();
        const r=await response;
        console.log('UI',route,r.status());
        assert.equal(r.status(),expected);
        await p.waitForFunction(()=>document.querySelector('.reg > [role=status]')===document.activeElement);
        await p.locator('.reg > button:enabled').first().waitFor();
        return (await r.json()).data;
    }
    const heading=(p,text)=>p.locator('summary').filter({hasText:text}).first();
    const src=(p,id)=>p.locator('[data-source="'+id+'"]');
    const row=(p,id)=>p.locator('[data-order="'+id+'"]');
    const memo=dir+'/flow.json';
    const day=n=>new Date(Date.now()+n*86400000).toISOString().slice(0,10);
    const text='TEST UI AGREEMENT\nThe contractor shall install 120 m of duct at INR 2,000 per metre, tolerance 0 m.\fTest-only density must be at least 95% by TEST-01.';
    if(!reopen){
        const a=await open('author','terms');
        const upload=async(data,idx)=>{
            const summary=heading(a,key+'-UI');
            if(!await summary.evaluate(el=>el.parentElement.open))await summary.click();
            const f=form(a,'Receive source');
            await fill(f,{start:day(0),end:day(4)});
            await f.locator('[name=file]').setInputFiles({name:'fixture.txt',mimeType:'text/plain',buffer:Buffer.from(data)});
            if(idx===0)await check(a,'author','Receive source','upload');
            const t=await send(a,'author','Receive source','terms/version');
            const article=src(a,t.id);
            await by(article,'Open source').click();
            const result=await send(a,'author','Classify','terms/classify');
            assert.equal(result.active,0);
            if(data!==text){
                assert.equal(result.candidates,0);
                await article.getByText(/No supported clause was found/).first().waitFor();
            }else assert.equal(result.candidates,2);
            return t;
        };
        const examples=['Agenda for a team meeting. No construction requirements supplied.','Weekly meeting minutes. Review the roster.','We discussed excavation last week.'];
        for(const [i,data] of examples.entries())await upload(data,i);
        console.log('PASS S04-02 browser three abstentions and visible reasons');
        const t=await upload(text,3);
        const r=await open('reviewer','terms');
        await by(src(r,t.id),'Open source').click();
        await by(r,'Zoom in').press('Enter');
        await r.waitForFunction(()=>document.querySelector('.reg pre')?.style.fontSize==='125%');
        await check(r,'reviewer','Record clause decision','viewer');
        for(const [i,title] of ['duct','Density'].entries()){
            await by(r,'Page '+(i+1)+' · '+title).press('Enter');
            await r.waitForFunction(title=>document.querySelector('.reg mark')?.textContent.toLowerCase().includes(title.toLowerCase()),title);
            const mark=await r.locator('.reg mark').textContent();
            assert(text.split('\f')[i].includes(mark));
            await send(r,'reviewer','Record clause decision','terms/annotate');
            await r.locator('.reg mark').waitFor();
        }
        await send(r,'reviewer','Confirm review','terms/confirm');
        const orders=await open('author','orders');
        await heading(orders,'Draft · '+key+'-UI').click();
        await fill(form(orders,'Save order draft'),{code:'UI-01'});
        await form(orders,'Save order draft').locator('[name=segmentId]').selectOption({label:'WO-01 · 0–120 m · revision 5'});
        const w=await send(orders,'author','Save order draft','orders/draft');
        const f=form(orders,'Save BOQ');
        await fill(f,{ref1:'LONG-REFERENCE-FOR-RESPONSIVE-LAYOUT-CHECK-00000001',description1:'duct',quantity1:'120',rate1:'2000',tolerance1:'0'});
        assert.match(await f.locator('output').innerText(),/2,40,000/);
        await check(orders,'author','Save BOQ','pricing');
        const priced=await send(orders,'author','Save BOQ','orders/boq');
        assert.equal(priced.total,240000);
        const plan=form(orders,'Submit quality plan');
        await fill(plan,{activity1:'TRENCHING',views1:'BEFORE,DURING,AFTER,OPEN_TRENCH',minimum1:'95',maximum1:'100',unit1:'%',sampling1:'QA lot',lab1:'QA lab',witness1:'ENGINEER',correction1:'Resubmit'});
        await send(orders,'author','Submit quality plan','orders/plan',422);
        await orders.getByText('The quality plan is incomplete. Define the missing test before mobilisation.',{exact:true}).waitFor();
        await check(orders,'author','Submit quality plan','validation');
        await fill(plan,{method1:'TEST-01'});
        await send(orders,'author','Submit quality plan','orders/plan');
        for(const [role,caption,route] of [['engineer','Sign plan','approve'],['issuer','Issue order','issue'],['vendor','Record response','respond']]){
            const p=await open(role,'orders'),card=row(p,w.id);
            await card.locator('summary').filter({hasText:'BOQ'}).first().click();
            await check(p,role,caption,route);
            const saved=await send(p,role,caption,'orders/'+route,200,card);
            assert.equal(saved.id,w.id);
            if(role==='vendor'){
                assert.equal(saved.status,'ACCEPTED');
                await send(p,role,'Review concealment','orders/field',422,card);
                await p.getByText(/Engineer must verify the open-trench photograph/).waitFor();
                await p.reload();
                await card.getByText(/ACCEPTED/).first().waitFor();
            }
        }
        fs.writeFileSync(memo,JSON.stringify({order:w.id,source:t.id}));
    }else{
        const ids=JSON.parse(fs.readFileSync(memo,'utf8'));
        const vendor=await open('vendor','orders');
        await row(vendor,ids.order).getByText(/ACCEPTED.*2,40,000/).waitFor();
        const r=await open('reviewer','terms');
        await by(src(r,ids.source),'Open source').click();
        await r.getByText(hash(text),{exact:true}).first().waitFor();
        await src(r,ids.source).getByText(/APPROVED/).first().waitFor();
        console.log('PASS S04-15 browser reopened digest, approval, current accepted amount');
    }
    assert.deepEqual(errors,[]);
    console.log('PASS UI',rows.length,'width checks');
}
