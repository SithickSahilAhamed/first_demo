import {call,login} from './qa-client.mjs';
await login();
for(const path of ['/v1/human-reviews','/v1/milestones','/v1/payment-requests','/v1/evidence','/v1/work-assignments']){
 const data=await call(path);
 const row=(data.content||data.evidence||data.assignments||data)[0];
 console.log(path,Object.keys(data),Object.keys(row??{}).join(' '));
 if(row && path.includes('reviews')){
 const r=await call(path+'/'+row.id);
 console.log(Object.keys(r).join(' '));
 for(const [k,v] of Object.entries(r)) if(Array.isArray(v)) console.log(k,Object.keys(v[0]??{}).join(' '));
 }
}