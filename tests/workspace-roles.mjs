// Read-only smoke tests against the local QA demo directory.
import {chromium} from 'playwright';
import assert from 'node:assert/strict';
const origin='http://127.0.0.1:4281';
const browser=await chromium.launch();
const problems=[];
async function sign(role){
    const p=await browser.newPage({viewport:{width:1366,height:860}});
    p.setDefaultTimeout(18000);
    p.on('pageerror',error=>problems.push(error.name));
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
 assert(setup.qa && setup.demoAccounts.length===14);
 await initial.close();
 const expected={
    managera:['Project manager','execution'],vendora:['Contractor','execution'],vendorb:['Contractor','execution'],vendorc:['Contractor','execution'],
    leada:['Site supervisor','execution'],engineera:['Field engineer','delivery'],reviewera:['Quality reviewer','terms'],
    sponsora:['Finance officer','delivery'],issuera:['Contract officer','orders'],plannera:['Work planner','reservations'],
    roada:['Road authority','extents'],utilitya:['Utility authority','extents'],coordinatora:['Permit coordinator','permits'],verifiera:['Permit verifier','permits']
 };
 for(const {title,alias} of setup.demoAccounts) {
    const [duty,tool]=expected[alias];
    const p=await sign(title);
    await p.setViewportSize({width:390,height:824});
    const start=alias==='managera'?'/overview':duty==='Contractor'?'/my-work':'/my-tasks';
    assert.equal(new URL(p.url()).pathname,start);
    if(start==='/my-work'){
        await p.locator('.ip-tabs button').first().locator('span').filter({hasText:/[1-9]/}).waitFor();
        console.log('My work total',await p.locator('.ip-tabs span').first().textContent());
    }
    if(start!=='/my-tasks')await p.locator('.ip-bottom a[href="/my-tasks"]').click();
    await p.locator('.ip-focus h2 span').waitFor();
    assert.equal((await p.locator('.ip-role-card h2').innerText()).trim(),duty);
    const links=p.locator('.ip-role-card nav a');
    const first=new URL(await links.first().getAttribute('href'),origin);
    assert.equal(first.pathname,'/operations/'+tool);
    assert(first.searchParams.has('projectId')&&first.searchParams.has('grant'));
    const count=Number(await p.locator('.ip-focus h2 span').textContent());
    console.log('PASS',alias,duty,tool,count);
    for(const width of [320,390,1366]){
        await p.setViewportSize({width,height:844});
        if(await p.evaluate(()=>document.documentElement.scrollWidth>innerWidth+1))problems.push(title+' width '+width);
        if(process.env.UX_SNAPSHOTS&&[390,1366].includes(width)&&['verifiera','plannera','engineera'].includes(alias)){
            await p.screenshot({path:'qa-evidence/workspace/'+alias+'-'+width+'.png'});
        }
    }
    if(alias==='verifiera'){
        await p.locator('.ip-collapse').click();
        assert.equal(await p.locator('.ip-desktop nav a[href^="/operations/packages"]').count(),0);
        assert.equal(await p.locator('.ip-desktop nav a[href^="/operations/delivery"]').count(),0);
    }
    const row=p.locator('.ip-focus li a').first();
    const action=count?row:links.first();
    const requested=new URL(await action.getAttribute('href'),origin);
    await action.click();
    await p.locator('.ip-register .ip-project select').waitFor();
    await p.locator('.ip-register>section').first().waitFor();
    assert.equal(await p.locator('.ip-register .ip-project select').inputValue(),first.searchParams.get('grant'));
    for(const [key,selector] of [['assignment','job'],['item','deliveryJob'],['order','workOrder'],['booking','booking']]){
        if(requested.searchParams.has(key)&&['execution','delivery','reservations','permits'].includes(tool))
            assert.equal(await p.locator('select[name='+selector+']').inputValue(),requested.searchParams.get(key));
    }
    if(alias==='engineera'){
        const bad=new URL(requested);
        bad.searchParams.set('item','unavailable');
        await p.goto(bad.href);
        await p.getByText('This assignment is unavailable.',{exact:false}).first().waitFor();
        assert.equal(await p.locator('select[name=deliveryJob]').count(),0);
        await p.getByRole('button',{name:'Show available assignments'}).click();
        await p.locator('select[name=deliveryJob]').waitFor();
        console.log('PASS stale inspection and recovery');
    }
    if(alias==='vendora'){
        const summary=p.locator('.ip-quantities');
        assert.equal(await summary.locator('strong').count(),3);
        if(process.env.UX_SNAPSHOTS){
            await summary.scrollIntoViewIfNeeded();
            await p.screenshot({path:'qa-evidence/workspace/assignment-task.png'});
        }
    }
    if(alias==='vendorb'){
        const bad=new URL(requested);
        bad.searchParams.set('assignment','unavailable');
        await p.goto(bad.href);
        await p.getByText('This assignment is unavailable.',{exact:false}).first().waitFor();
        assert.equal(await p.locator('select[name=job]').count(),0);
        await p.getByRole('button',{name:'Show available shifts'}).click();
        await p.locator('select[name=job]').waitFor();
        console.log('PASS stale assignment and recovery');
    }
    if(alias==='plannera'){
        assert(requested.searchParams.has('booking'));
        if(process.env.UX_SNAPSHOTS)await p.screenshot({path:'qa-evidence/workspace/reservation-task.png'});
        console.log('PASS exact booking selected');
        await p.goto(origin+'/operations/reservations?projectId=missing-project');
        await p.getByText(/unavailable for the selected project/).waitFor();
        assert.equal(await p.locator('.ip-project select').count(),0);
        console.log('PASS stale project blocked');
    }
    await p.close();
 }
 assert.deepEqual(problems,[]);
}finally{await browser.close()}
