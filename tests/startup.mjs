import {chromium} from 'playwright';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
const port=process.env.S02_MOBILE_PORT==='8182'?8182:8181;
const root = path.resolve(process.argv[2] || 'dist/frontend/browser');
assert(!fs.existsSync(path.join(root,'local.js')));
const server = http.createServer(async (req,res)=>{
  if (req.url.startsWith('/api/')) {
    if (!process.env.S01_BROWSER) return res.writeHead(503).end();
    const headers = {...req.headers,connection:'close'}; delete headers.host;
    const upstream = http.request('http://127.0.0.1:'+port+req.url,{method:req.method,headers},r=>{
      res.writeHead(r.statusCode,r.headers);r.pipe(res);
    });
    upstream.on('error',()=>res.writeHead(503).end());
    res.on('close',()=>upstream.destroy());
    req.pipe(upstream);return;
  }
  const name = path.basename(req.url.split('?')[0]);
  const file = path.join(root, /\.(js|css|svg)$/.test(name)?name:'index.html');
  if (!fs.existsSync(file)) return res.writeHead(404).end();
  res.setHeader('Content-Type',({'.js':'text/javascript','.css':'text/css','.svg':'image/svg+xml'})[path.extname(file)]||'text/html');
  fs.createReadStream(file).pipe(res);
});
const browser=await chromium.launch();
try {
  await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
  const origin='http://127.0.0.1:'+server.address().port;
  const page=await browser.newPage();
  page.on('pageerror',err=>console.error(err.message.slice(0,100)));
  await page.route('https://**/*',r=>r.abort());
  await page.goto(origin+'/login');
  await page.locator('#email').waitFor({timeout:5000});
  assert(await page.locator('#password').isVisible());
  if(!process.env.S01_BROWSER){
    await page.getByRole('button',{name:'Retry'}).click({timeout:8000});
    assert(await page.locator('button[type=submit]').isDisabled());
    console.log('PASS login renders offline and offers retry');
  } else if(process.argv.includes('--baseline')||process.argv.includes('--mobile'))await (await import('./mobile.mjs')).mobile(browser,origin);
  else if(process.argv.includes('--s05'))await (await import('./s05-browser.mjs')).verify(browser,origin);
  else if(process.argv.includes('--s04'))await (await import('./s04-browser.mjs')).verify(browser,origin);
  else if(process.argv.includes('--s03'))await (await import('./s03-browser.mjs')).verify(browser,origin);
  else if(process.argv.includes('--handoff')) await (await import('./handoff.mjs')).handoff(browser,origin);
  else if(process.argv.includes('--role-change')) await (await import('./open-session.mjs')).roleChange(page,origin);
  else await (await import('./browser.mjs')).run(browser,page,origin);
} finally {await browser.close();server.close();server.closeAllConnections();}
