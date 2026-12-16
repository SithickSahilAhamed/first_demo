import {chromium} from 'playwright';
import assert from 'node:assert/strict';

const origin='http://127.0.0.1:4281';
const browser=await chromium.launch();
try{
    const page=await browser.newPage();
    const setup=await page.request.get(origin+'/api/health/setup');
    const config=await setup.json();
    assert(config.qa && config.code==='READY');
    assert.equal(config.demoAccounts.length,14);
    assert.equal(new Set(config.demoAccounts.map(x=>x.email)).size,14);
    for(const x of config.demoAccounts){
        assert.deepEqual(Object.keys(x).sort(),['alias','email','title']);
        assert(x.alias && x.title && x.email.endsWith('@example.invalid'));
    }
    let requests=0, submissions=0;
    page.on('request',r=>{
        if(r.url().includes('/auth/demo-credentials/'))requests++;
        if(r.url().includes('/auth/login'))submissions++;
    });
    const waitForFill=(tab,email)=>tab.waitForFunction(email=>document.querySelector('#email').value===email &&
        document.querySelector('#password').value.length===32,email,{timeout:15000});
    await page.goto(origin+'/login');
    const rows=page.locator('.login-accounts button');
    await rows.first().waitFor();
    assert.equal(await rows.count(),14);
    assert.equal(await page.locator('.login-directory input').count(),0);
    assert.equal(await page.locator('#demo-role').count(),0);
    for(const width of [1440,1024,768,390,320]){
        await page.setViewportSize({width,height:900});
        const submit=await page.locator('.login-submit').boundingBox();
        const list=await page.locator('.login-directory').boundingBox();
        assert(list.y>=submit.y+submit.height);
        assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1&&
            [...document.querySelectorAll('.login-accounts button')].every(b=>b.scrollWidth<=b.clientWidth+1)));
        console.log('PASS role directory below sign-in',width);
    }
    let previous='';
    for(const [i,account] of config.demoAccounts.entries()){
        await rows.nth(i).click();
        await waitForFill(page,account.email);
        const filled=await page.locator('#password').inputValue();
        assert(filled!==previous);
        previous=filled;
        assert.equal(await page.locator('#password').getAttribute('type'),'password');
        assert.equal(await rows.nth(i).getAttribute('aria-pressed'),'true');
    }
    assert.equal(requests,14);
    assert.equal(submissions,0);
    console.log('PASS all 14 roles fill email and fresh masked password without automatic submission');
    await page.locator('#email').fill('manual@example.invalid');
    assert(!(await page.locator('#password').inputValue()));
    assert.equal(await page.locator('#password').getAttribute('autocomplete'),'current-password');
    console.log('PASS editing email clears demo password and restores manual sign-in');
    await rows.first().click();
    await waitForFill(page,config.demoAccounts[0].email);
    await page.route('**/api/auth/demo-credentials/*',r=>r.fulfill({status:403}),{times:1});
    await rows.nth(1).click();
    await page.locator('.login-error').waitFor();
    assert(!(await page.locator('#password').inputValue()));
    assert(!(await page.locator('#email').inputValue()));
    console.log('PASS simulated unavailable selection clears both fields');
    await page.route('**/api/health/setup',route=>route.fulfill({json:{...config,qa:false}}));
    await page.reload();
    await page.locator('.login-submit:enabled').waitFor();
    assert.equal(await rows.count(),0);
    console.log('PASS simulated non-QA response hides directory');
    for(const alias of ['vendora','managera']){
        const tab=await browser.newPage();
        const {email}=config.demoAccounts.find(a=>a.alias===alias);
        await tab.goto(origin+'/login');
        await tab.locator('.login-accounts button').filter({hasText:email}).click();
        await waitForFill(tab,email);
        const ticket=await tab.locator('#password').inputValue();
        const response=tab.waitForResponse(r=>r.url().endsWith('/api/auth/login'));
        await tab.locator('.login-submit').click();
        assert.equal((await response).status(),200);
        await tab.waitForURL(u=>u.pathname!=='/login');
        console.log('PASS signed in',alias,new URL(tab.url()).pathname);
        const reuse=await tab.request.post(origin+'/api/auth/login',{headers:{Origin:origin},data:{email,password:ticket}});
        assert([400,401].includes(reuse.status()));
        console.log('PASS rejected reused password');
        await tab.close();
    }
}finally{await browser.close()}
