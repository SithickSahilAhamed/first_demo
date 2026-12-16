import {chromium} from 'playwright';
import assert from 'node:assert/strict';
const origin='http://localhost:4282';
const browser=await chromium.launch();
const errors=[];
const captions={en:['Welcome back','My tasks','Contractor'],hi:['फिर से स्वागत है','मेरे कार्य','ठेकेदार'],ta:['மீண்டும் வருக','என் பணிகள்','ஒப்பந்ததாரர்']};
async function widths(p,name,code){
    for(const width of [320,390,1366]){
        await p.setViewportSize({width,height:860});
        await p.waitForTimeout(130);
        const size=await p.evaluate(()=>document.documentElement.scrollWidth);
        if(size>width+1)errors.push([code,name,width,size]);
        if(process.env.UX_SNAPSHOTS && width!==320)
            await p.screenshot({path:'qa-evidence/languages/'+code+'-'+name+'-'+width+'.png'});
    }
}
try{
    for(const code of ['hi','ta']){
        const p=await browser.newPage({viewport:{width:390,height:860}});
        p.setDefaultTimeout(24000);
        p.on('pageerror',e=>errors.push(e.message));
        p.on('response',r=>{if(r.status()>=400&&!r.url().endsWith('/auth/refresh'))errors.push([new URL(r.url()).pathname,r.status()])});
        const picker=p.locator('.ip-language select').first();
        await p.goto(origin+'/login');
        await p.locator('.login-accounts button').nth(3).waitFor();
        assert.deepEqual(await picker.locator('option').allTextContents(),['English','हिन्दी','தமிழ்']);
        await picker.selectOption(code);
        await p.getByText(captions[code][0],{exact:true}).waitFor();
        await widths(p,'login',code);
        await p.reload();
        await p.locator('.login-accounts button').nth(3).waitFor();
        assert.equal(await picker.inputValue(),code);
        const account=p.locator('.login-accounts button').nth(1);
        assert.equal(await account.locator('span').first().innerText(),captions[code][2]);
        await account.click();
        await p.waitForFunction(()=>document.getElementById('password').value.length>0);
        await picker.selectOption('en');
        await p.getByText('Welcome back',{exact:true}).waitFor();
        assert.equal(await p.locator('#password').getAttribute('type'),'password');
        assert(await p.locator('#password').inputValue());
        await picker.selectOption(code);
        await p.locator('.login-submit').click();
        await p.waitForURL('**/my-work');
        await p.getByText('WA-001',{exact:true}).first().waitFor();
        await widths(p,'orders',code);
        await p.locator('.ip-desktop a[href="/my-tasks"]').first().click();
        await p.locator('.ip-focus li a').first().waitFor();
        assert.equal(await p.locator('h1').first().innerText(),captions[code][1]);
        await widths(p,'tasks',code);
        await p.locator('.ip-focus li a').first().click();
        await p.locator('select[name=job]').waitFor();
        const id=await p.locator('select[name=job]').inputValue();
        await p.getByRole('button',{name:code==='hi'?'काम स्वीकार करें':'பணியை ஏற்கவும்',exact:true}).waitFor();
        await widths(p,'shift',code);
        await picker.selectOption('en');
        await p.getByRole('button',{name:'Accept assignment',exact:true}).waitFor();
        assert.equal(await p.locator('select[name=job]').inputValue(),id);
        await picker.selectOption(code);
        for(const route of ['tenders','community']){
            await p.goto(origin+'/'+route);
            await picker.waitFor();
            assert.equal(await picker.inputValue(),code);
            assert.equal(await p.locator('html').getAttribute('lang'),code);
            await widths(p,route,code);
        }
        console.log('PASS',code,'language selection, reload, role autofill, same record, public pages',errors);
        await p.close();
    }
    const manager=await browser.newPage();
    manager.setDefaultTimeout(24000);
    await manager.goto(origin+'/login');
    await manager.locator('.login-accounts button').first().click();
    await manager.waitForFunction(()=>document.querySelector('#password').value.length>0);
    await manager.locator('.login-submit').click();
    await manager.locator('.ip-stats .ip-stat strong').first().filter({hasText:/^1$/}).waitFor();
    for(const code of ['hi','ta','en']){
        await manager.locator('.ip-top .ip-language select').selectOption(code);
        const title={hi:'काम का सारांश',ta:'பணிக் கண்ணோட்டம்',en:'Operations overview'}[code];
        await manager.getByRole('heading',{name:title,exact:true}).waitFor();
        assert.equal(await manager.locator('.ip-stats .ip-stat strong').first().innerText(),'1');
        await widths(manager,'dashboard',code);
        await manager.keyboard.press('Control+k');
        await manager.locator('.ip-search input').fill(captions[code][1]);
        await manager.locator('.ip-results button').filter({hasText:captions[code][1]}).first().waitFor();
        await manager.keyboard.press('Escape');
    }
    console.log('PASS dashboard and translated search',errors);
    assert.deepEqual(errors,[]);
}finally{await browser.close()}
