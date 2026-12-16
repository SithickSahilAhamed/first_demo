import assert from 'node:assert/strict';
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
const port=process.env.FIELD_API==='8196'?8196:process.env.S02_MOBILE_PORT==='8182'?8182:8181;
const root = path.resolve(process.argv[2] || 'dist/field/browser');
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
  const resource=req.url.split('?')[0];
  if(['/field/worker.js','/field/reader.js','/field/drafts.html'].includes(resource)){
    res.setHeader('Content-Type',resource.endsWith('.js')?'text/javascript':'text/html');
    return fs.createReadStream(path.join(root,resource)).pipe(res);
  }
  const name = path.basename(resource);
  const file = path.join(root, /\.(js|css|svg)$/.test(name)?name:'index.html');
  if (!fs.existsSync(file)) return res.writeHead(404).end();
  res.setHeader('Content-Type',({'.js':'text/javascript','.css':'text/css','.svg':'image/svg+xml'})[path.extname(file)]||'text/html');
  fs.createReadStream(file).pipe(res);
});
server.listen(4281,'127.0.0.1');
