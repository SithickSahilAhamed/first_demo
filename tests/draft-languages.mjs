import {chromium} from 'playwright';
import assert from 'node:assert/strict';
const browser=await chromium.launch();
try{
    const p=await browser.newPage();
    p.setDefaultTimeout(18000);
    await p.goto('http://localhost:4282/login');
    for(const [code,lock] of [['hi','लॉक करें'],['ta','பூட்டு'],['en','Lock']]){
        await p.locator('.ip-language select').selectOption(code);
        await p.evaluate(async()=>{
            const registration=await navigator.serviceWorker.register('/field/worker.js',{scope:'/field/'});
            if(!registration.active)await new Promise((resolve,reject)=>{
                const w=registration.installing||registration.waiting;
                w.addEventListener('statechange',()=>{
                    if(w.state==='activated')resolve();
                    if(w.state==='redundant')reject(Error('Worker did not activate'));
                });
            });
        });
        await p.context().setOffline(true);
        await p.goto('http://localhost:4282/field/drafts.html');
        assert.equal(await p.locator('html').getAttribute('lang'),code);
        await p.getByRole('button',{name:lock,exact:true}).click();
        assert(await p.getByRole('status').innerText());
        await p.context().setOffline(false);
        console.log('PASS offline field drafts',code);
        await p.goto('http://localhost:4282/login');
    }
}finally{await browser.close()}
