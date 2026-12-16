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
    await p.locator('.login-submit').click();
    await p.waitForURL(u=>u.pathname!=='/login');
    return p;
}
async function widths(p){
    for(const width of [320,390,768,1024,1366]){
        await p.setViewportSize({width,height:860});
        await p.waitForTimeout(170);
        const size=await p.evaluate(()=>document.documentElement.scrollWidth);
        if(size>width+1)problems.push(new URL(p.url()).pathname+' at '+width+' expanded to '+size);
        if(width===390&&process.env.UX_SNAPSHOTS)await p.screenshot({path:process.env.TEMP+'/ipux-m-'+new URL(p.url()).pathname.split('/').at(-1)+'.png'});
    }
    console.log('Layout checked',new URL(p.url()).pathname);
}
try{
    const p=await sign('Project manager');
    await p.locator('.ip-stats').waitFor();
    await widths(p);
    await p.getByRole('button',{name:'Operator menu'}).click();
    await p.getByRole('button',{name:'Dark Mode',exact:true}).click();
    await p.locator('html.dark').waitFor({state:'attached'});
    await p.getByRole('button',{name:'Light Mode',exact:true}).click();
    await p.locator('html:not(.dark)').waitFor({state:'attached'});
    await p.keyboard.press('Escape');
    await p.getByRole('button',{name:'Operational Notifications'}).click();
    await p.getByLabel('Filter alerts by project').waitFor();
    await p.keyboard.press('Escape');
    await p.getByRole('button',{name:'Quick search'}).click();
    await p.locator('.ip-search input').fill('Permits');
    await p.locator('.ip-results button').filter({hasText:'Site permits'}).first().waitFor();
    await p.keyboard.press('Escape');
    await p.locator('.ip-search').waitFor({state:'hidden'});
    console.log('PASS appearance controls, project alerts and task search');
    const more=p.getByRole('button',{name:'More tools'});
    await more.click();
    await p.locator('.ip-desktop').getByRole('button',{name:'Planning'}).click();
    await p.locator('.ip-desktop').getByRole('link',{name:'Site permits'}).waitFor();
    await more.click();
    await p.locator('.ip-desktop').getByRole('link',{name:'Site permits'}).waitFor({state:'hidden'});
    console.log('PASS additional tools remain available');
    await p.getByRole('button',{name:'Collapse sidebar'}).click();
    await p.locator('.ip-side.mini').waitFor();
    await p.getByRole('button',{name:'Expand sidebar'}).click();
    await p.locator('.ip-chart button').filter({hasText:'Accepted'}).first().click();
    await p.waitForURL('**/work-allocation?status=ACCEPTED');
    assert.equal(await p.getByLabel('Filter by assignment status').inputValue(),'ACCEPTED');
    console.log('PASS dashboard opens the selected assignment status');
    await p.keyboard.press('Control+k');
    const search=p.locator('.ip-search input');
    await search.fill('daily shift');
    await search.press('Enter');
    await p.locator('select[name=job]').waitFor();
    await widths(p);
    const input=p.getByLabel('Find an assignment');
    await input.fill('no-such-record-9999');
    await p.getByText(/No matching assignments/).waitFor();
    await input.fill('');
    const job=p.locator('select[name=job]');
    const code=(await job.locator('option:checked').innerText()).split(' · ')[0];
    await input.fill(code);
    assert.equal(await job.locator('option').count(),1);
    const assignment=await job.inputValue();
    await p.getByRole('link',{name:'Evidence, inspection and bills',exact:true}).click();
    await p.locator('select[name=deliveryJob]').waitFor();
    assert((await p.locator('select[name=deliveryJob] option:checked').innerText()).startsWith(code));
    await widths(p);
    const back=p.getByRole('link',{name:'View shift and progress'});
    assert.equal(new URL(await back.getAttribute('href'),origin).searchParams.get('assignment'),assignment);
    await back.click();
    await job.waitFor();
    assert.equal(await job.inputValue(),assignment);
    console.log('PASS keyboard search, dispatch filtering and round trip to same assignment');
    await p.setViewportSize({width:390,height:844});
    const menu=p.getByRole('button',{name:'Open navigation menu'});
    await menu.click();
    await p.getByRole('button',{name:'Close navigation'}).waitFor();
    await p.keyboard.press('Escape');
    await p.locator('#mobile-sidebar[inert]').waitFor({state:'attached'});
    await menu.click();
    await p.locator('#mobile-sidebar a[href="/projects"]').click();
    await p.locator('[data-project-item]').first().waitFor();
    await widths(p);
    await p.locator('[data-project-item]').first().click();
    await p.waitForURL(/projects\/.+/);
    await p.locator('#workspace h1').first().waitFor();
    await widths(p);
    const id=new URL(p.url()).pathname.split('/').pop();
    await p.getByRole('navigation',{name:'Project workflow'}).getByText('Work orders',{exact:true}).click();
    await p.locator('.ip-project select').waitFor();
    const stages=p.locator('nav.ip-path>a');
    assert.equal(await stages.count(),9);
    for(const link of await stages.all()){
        assert.equal(new URL(await link.getAttribute('href'),origin).searchParams.get('projectId'),id);
    }
    console.log('PASS mobile drawer, project details and all nine workflow links keep the project');
    await p.close();
    const v=await sign('Vendor A');
    await v.locator('.ip-vendor a[href*="assignment="]').first().waitFor();
    await widths(v);
    const tab=v.locator('.ip-tabs button').filter({hasText:'In review'});
    await tab.click();
    await v.locator('.ip-tabs button[aria-pressed=true]').filter({hasText:'In review'}).waitFor();
    assert.equal(await tab.getAttribute('aria-pressed'),'true');
    assert.equal(await v.locator('.ip-vendor a[href^="/work-allocation/"]').count(),Number(await tab.locator('span').innerText()));
    await v.locator('.ip-vendor a[href*="assignment="]').first().click();
    await v.locator('select[name=job]').waitFor();
    console.log('PASS vendor review filter and shift link');
    await v.locator('.ip-desktop [aria-label="Log Out"]').click();
    await v.waitForURL('**/login');
    await v.locator('.login-accounts button').first().waitFor();
    for(const route of ['/tenders','/community']){
        await v.locator('a[href="'+route+'"]').first().click();
        await v.locator('.public-register h1').waitFor();
        await widths(v);
        await v.getByText('Operator login').click();
        await v.waitForURL('**/login');
    }
    console.log('PASS logout, public tender and community links');
    assert.deepEqual(problems,[]);
}finally{await browser.close()}
