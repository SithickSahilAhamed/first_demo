// Read-only smoke tests against the local QA demo directory.
import {chromium} from 'playwright';
import assert from 'node:assert/strict';
const origin='http://localhost:4282';
const browser=await chromium.launch();
const problems=[];
const allRoles=process.argv.includes('--all-roles');
async function sign(role){
    const p=await browser.newPage({viewport:{width:1366,height:860}});
    p.setDefaultTimeout(18000);
    p.on('pageerror',error=>problems.push(error.name));
    p.on('response',r=>{
        const path=new URL(r.url()).pathname;
        if(r.status()>=400 && path!=='/api/auth/refresh')problems.push([path,r.status()]);
    });
    await p.goto(origin+'/login');
    await p.locator('.login-accounts button').filter({hasText:role}).first().click();
    await p.waitForFunction(()=>document.querySelector('#password').value.length>0);
    const response=p.waitForResponse(r=>r.url().endsWith('/api/auth/login'));
    await p.locator('.login-submit').click();
    assert.equal((await response).status(),200);
    await p.waitForURL(u=>u.pathname!=='/login');
    return p;
}

try{
 const initial=await browser.newPage();
 const setup=await (await initial.request.get(origin+'/api/health/setup')).json();
 assert(setup.qa && setup.demoAccounts.length===(allRoles?12:4));
 const core=['managera','vendora','leada','engineera'];
 if(!allRoles){
    assert.deepEqual(setup.demoAccounts.map(a=>a.alias),core);
    await initial.goto(origin+'/login');
    await initial.locator('.login-accounts button').nth(3).waitFor();
    assert.equal(await initial.locator('.login-accounts button').count(),4);
    for(const width of [320,390,1366]){
        await initial.setViewportSize({width,height:860});
        const directory=initial.locator('.login-accounts');
        assert(await directory.evaluate(el=>el.scrollHeight<=el.clientHeight+1));
        assert(await initial.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1));
        if(width!==320)await initial.screenshot({path:'qa-evidence/one-demo/mvp-login-'+width+'.png',fullPage:true});
    }
    console.log('PASS four roles fit the login list without nested scrolling');
 }
 await initial.close();
 const expected={
    managera:['Project manager','execution'],vendora:['Contractor','execution'],
    leada:['Site supervisor','execution'],engineera:['Field engineer','delivery'],reviewera:['Quality reviewer','terms'],
    sponsora:['Finance officer','delivery'],issuera:['Contract officer','orders'],plannera:['Work planner','reservations'],
    roada:['Road authority','extents'],utilitya:['Utility authority','extents'],coordinatora:['Permit coordinator','permits'],verifiera:['Permit verifier','permits']
 };
 if(allRoles)assert.deepEqual(setup.demoAccounts.map(a=>a.alias).sort(),Object.keys(expected).sort());
 for(const {title,alias} of setup.demoAccounts) {
    const [duty,tool]=expected[alias];
    const p=await sign(title);
    await p.setViewportSize({width:390,height:824});
    const start=alias==='managera'?'/overview':duty==='Contractor'?'/my-work':'/my-tasks';
    assert.equal(new URL(p.url()).pathname,start);
    if(alias==='managera'){
        await p.locator('.ip-stats .ip-stat strong').first().filter({hasText:/^1$/}).waitFor();
        await p.getByText('Chennai Underground Fibre',{exact:true}).first().waitFor();
        console.log('Dashboard',await p.locator('.ip-stats').innerText());
        await p.setViewportSize({width:1366,height:860});
        await p.screenshot({path:'qa-evidence/one-demo/manager.png'});
        await p.setViewportSize({width:390,height:824});
    }
    if(alias==='vendora'){
        await p.locator('.ip-tabs button').first().locator('span').filter({hasText:/^1$/}).waitFor();
        await p.getByText('WA-001',{exact:true}).first().waitFor();
        await p.screenshot({path:'qa-evidence/one-demo/contractor.png'});
    }
    if(start!=='/my-tasks')await p.locator('.ip-bottom a[href="/my-tasks"]').click();
    await p.locator('.ip-focus h2 span').waitFor();
    assert.equal((await p.locator('.ip-role-card h2').innerText()).trim(),duty);
    const count=Number(await p.locator('.ip-focus h2 span').textContent());
    assert.equal(count,['vendora','plannera'].includes(alias)?1:0);
    const link=count?p.locator('.ip-focus li a').first():p.locator('.ip-role-card nav a').first();
    const target=new URL(await link.getAttribute('href'),origin);
    assert.equal(target.pathname,'/operations/'+tool);
    await link.click();
    await p.locator('.ip-register>section').first().waitFor();
    for(const [key,name] of [['assignment','job'],['order','workOrder'],['booking','booking']]){
        if(target.searchParams.has(key))assert.equal(await p.locator('select[name='+name+']').inputValue(),target.searchParams.get(key));
    }
    if(tool==='execution'||tool==='delivery'){
        const selector=tool==='execution'?'job':'deliveryJob';
        const option=p.locator('select[name='+selector+'] option');
        assert.equal(await option.count(),1);
        assert.match(await option.innerText(),/WA-001/);
    }
    if(alias==='vendora'){
        await p.getByRole('button',{name:'Accept assignment',exact:true}).waitFor();
        assert.match(await p.locator('.ip-quantities').innerText(),/120 m/);
        await p.reload();
        await p.getByRole('button',{name:'Accept assignment',exact:true}).waitFor();
        await p.locator('.ip-quantities').scrollIntoViewIfNeeded();
        await p.screenshot({path:'qa-evidence/one-demo/shift.png'});
    }
    console.log('PASS',alias,duty,tool,count);
    await p.close();
 }
 assert.deepEqual(problems,[]);
}finally{await browser.close()}
