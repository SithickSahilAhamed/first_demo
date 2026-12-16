import assert from 'node:assert/strict';
import {chromium} from 'playwright';
import {readFileSync} from 'node:fs';
const base='http://127.0.0.1:4266', order='P01-A1-0';
const path='/api/v1/site/'+order+'/photos';
const image=process.argv[2], correction=process.argv[3];
const setup=await (await fetch(base+'/api/health/setup')).json();
assert.ok(setup.qa&&setup.demoRoles?.length);
const browser=await chromium.launch({channel:'chrome',headless:true});
const errors=[];
async function login(alias){
 const page=await browser.newPage({viewport:alias==='vijay'?{width:390,height:844}:{width:1366,height:850}});
 page.setDefaultTimeout(45000);
 console.log('Testing',alias);
 page.on('pageerror',e=>{errors.push(e.message);console.log('page error',e.message)});
 page.on('response',async r=>{if(r.url().includes('/photos')&&!r.ok())console.log(r.status(),(await r.json()).message)});
 await page.goto(base+'/login',{waitUntil:'domcontentloaded'});
 await page.selectOption('#demo-role',alias);
 await page.waitForFunction(a=>document.querySelector('#email')?.value===a+'@demo.invalid'&&!!document.querySelector('#password')?.value,alias);
 const loaded=page.waitForResponse(r=>r.url().endsWith('/api/v1/site'));
 await page.click('button[type=submit]');
 const response=await loaded;
 assert.equal(response.status(),200);
 const auth=await response.request().headerValue('authorization');
 const data=(await response.json()).data;
 console.log(alias,'ready');
 return {page,headers:{authorization:auth},data};
}
async function open(page){
 await page.click('[data-id="'+order+'"]');
 await page.locator('site-photos').waitFor();
}
async function send(page,filename){
 await page.selectOption('select[name=stage]','During');
 await page.setInputFiles('input[name=photo]',filename);
 const submit=page.waitForResponse(r=>r.url().endsWith(path)&&r.request().method()==='POST');
 await page.getByText('Analyse and submit',{exact:true}).click();
 const result=await submit;
 assert.equal(result.status(),200);
 await page.locator('site-photos img').first().waitFor();
 assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1));
 return (await result.json()).data;
}
try{
 const v=await login('vijay');
 const item=v.data.rows.find(x=>x.id===order);
 await open(v.page);
 const gallery=async()=>await (await v.page.request.get(base+path,{headers:v.headers})).json();
 let photo=(await gallery()).data.find(x=>x.stage==='During');
 if(!photo&&image){
  await send(v.page,image);
  photo=(await gallery()).data[0];
 }
 assert.ok(photo);
 assert.equal(photo.analysis.assessment,'Indeterminate');
 assert.equal(photo.analysis.model,'YOLOv8n COCO');
 console.log('PASS persisted inference',photo.analysis.detections.length,'objects');
 const feedback=base+path+'/'+photo.id+'/feedback';
 const data={decision:'Returned',comment:'QA fixture only. Supply a geotagged photo of this excavation.'};
 assert.equal((await v.page.request.post(feedback,{headers:v.headers,data})).status(),403);
 if(image){
  const result=await v.page.request.post(base+path,{headers:v.headers,multipart:{version:String(item.version),stage:'During',photo:{name:'test.jpg',mimeType:'image/jpeg',buffer:readFileSync(image)}}});
  assert.equal(result.status(),200);
  assert.equal((await result.json()).message,'Already submitted. No duplicate created.');
 }
 const bad=await v.page.request.post(base+path,{headers:v.headers,multipart:{version:String(item.version),stage:'After',photo:{name:'test.jpg',mimeType:'image/jpeg',buffer:Buffer.from('invalid')}}});
 assert.equal(bad.status(),422);
 console.log('PASS invalid file and vendor review blocked');
 const m=await login('meera');
 if(!photo.review)await m.page.getByLabel('Queue').selectOption('Photos to review');
 await open(m.page);
 await m.page.locator('site-photos img').first().waitFor();
 await m.page.locator('site-photos').screenshot({path:'qa-evidence/s06/photo-check.png'});
 if(!photo.review&&photo.revision===1&&image){
  await m.page.selectOption('select[name=decision]','Returned');
  await m.page.fill('input[name=comment]',data.comment);
  await m.page.getByText('Save photo review').click();
  await m.page.getByText(data.comment,{exact:true}).waitFor();
  assert.equal((await m.page.request.post(feedback,{headers:m.headers,data})).status(),409);
  await v.page.getByText('Refresh',{exact:true}).click();
  await v.page.getByText(data.comment,{exact:true}).waitFor();
  console.log('PASS inspector return, immutable review, vendor feedback');
 }
 if(correction&&(await gallery()).data.length===1){
  await send(v.page,correction);
  assert.equal((await gallery()).data[0].revision,2);
  console.log('PASS correction preserved first revision');
 }
 await v.page.context().close();await m.page.context().close();
 for(const alias of ['ravi','arun','nila','iqbal']){
  const u=await login(alias);
  const r=await u.page.request.get(base+path+'/'+photo.id,{headers:u.headers});
  assert.ok([403,404].includes(r.status()),alias+' cannot view private image');
  if(alias==='arun'||alias==='nila'){
   await u.page.getByRole('button',{name:'Projects',exact:true}).click();
   await u.page.getByText(/Site photos ·/).first().waitFor();
  }
  await u.page.context().close();
 }
 assert.deepEqual(errors,[]);
 console.log('PASS photo permissions and manager summaries');
}finally{await browser.close()}
