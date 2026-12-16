const cache='infrapulse-field-v2';
const paths=['/field/drafts.html','/field/reader.js'];
self.addEventListener('install',e=>e.waitUntil(caches.open(cache).then(c=>c.addAll(paths)).then(()=>self.skipWaiting())));
self.addEventListener('activate',e=>e.waitUntil(Promise.all([self.clients.claim(),caches.delete('infrapulse-field-v1')])));
self.addEventListener('fetch',e=>{
    const u=new URL(e.request.url);
    if(e.request.method==='GET'&&u.origin===location.origin&&paths.includes(u.pathname))
        e.respondWith(caches.open(cache).then(c=>c.match(u.pathname)).then(r=>r||fetch(e.request)));
});
