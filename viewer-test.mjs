import {chromium} from 'playwright';
import {pathToFileURL} from 'node:url';
import assert from 'node:assert/strict';
const browser=await chromium.launch();
try{
 const page=await browser.newPage({viewport:{width:1366,height:768}});
 const errors=[];
 page.on('pageerror',e=>errors.push(e.message));
 await page.goto(pathToFileURL('visual/compare.html').href);
 assert.equal(await page.locator('#capture option').count(),850);
 await page.selectOption('#width','1920');await page.selectOption('#role','PROJECT_MANAGER');
 assert.equal(await page.locator('#capture option').count(),34);
 await page.selectOption('#filter','different');
 await page.click('#next');
 for(const mode of ['Swipe','Difference','Side by side']){
  await page.selectOption('#mode',mode);
  assert.ok(await page.isVisible(mode==='Side by side'?'#pair':'#overlay'));
 }
 await page.selectOption('#role','');await page.selectOption('#filter','');await page.selectOption('#width','');
 for(const run of await page.locator('#run option').allTextContents()){
  await page.selectOption('#run',run);
  await page.evaluate(()=>Promise.all([...document.images].map(i=>i.decode())));
  console.log(run,await page.locator('#capture option').count());
 }
 assert.deepEqual(errors,[]);
}finally{await browser.close()}