import assert from 'node:assert/strict';
import {chromium} from 'playwright';

const base='http://127.0.0.1:4266';
const targets={
  nila:'Vendor registry', arun:'Dispatch board', ravi:'My work', banu:'My work', vijay:'My work',
  meera:'Inspection planning', iqbal:'Budget register', farah:'Shift review', sana:'Scope decisions', neel:'Approval register'
};
const browser=await chromium.launch({channel:'chrome',headless:true});
try {
  const page=await browser.newPage({viewport:{width:1440,height:900}});
  page.setDefaultTimeout(16000);
  const errors=[];
  page.on('pageerror',e=>errors.push(e.message));
  await page.goto(base+'/login',{waitUntil:'domcontentloaded'});
  const select=page.locator('#demo-role');
  const email=page.locator('#email'),password=page.locator('#password');
  async function choose(alias){
    const next=page.waitForResponse(r=>r.url().endsWith('/demo-credentials/'+alias));
    await select.selectOption(alias);
    const response=await next;
    assert.equal(response.status(),200,alias+' credential request');
    await page.waitForFunction(a=>document.querySelector('#email')?.value===a+'@demo.invalid'&&
      !!document.querySelector('#password')?.value,alias);
    assert.equal(await password.getAttribute('type'),'password');
    assert.equal(page.url(),base+'/login');
  }
  await choose('arun');
  await choose('nila');
  await select.selectOption('');
  await page.waitForFunction(()=>!document.querySelector('#password').value);
  assert.equal(await email.inputValue(),'');
  for(const [alias,title] of Object.entries(targets)){
    await choose(alias);
    if(alias==='arun')await page.screenshot({path:'qa-evidence/signin/selected.png'});
    await page.locator('button[type=submit]').click();
    await page.getByRole('heading',{level:1,name:title,exact:true}).waitFor();
    await page.getByRole('button',{name:'Sign out',exact:true}).click();
    await select.waitFor();
    assert.equal(await password.inputValue(),'');
    assert.equal(await email.inputValue(),'');
    assert.equal(await select.inputValue(),'');
    console.log('PASS',alias,title,'and sign out');
  }
  assert.deepEqual(errors,[]);
  await page.route('**/api/health/setup',route=>route.fulfill({json:{code:'READY',qa:false}}));
  await page.reload({waitUntil:'domcontentloaded'});
  await page.locator('button[type=submit]:enabled').waitFor();
  assert.equal(await select.count(),0);
  console.log('PASS selector hidden on non-demo setup response');
} finally {await browser.close()}

