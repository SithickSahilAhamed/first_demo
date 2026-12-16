import {key,A,B,dir,get,post,reason} from './s05-base.mjs';
import fs from 'node:fs';
import assert from 'node:assert/strict';
const stamp=seconds=>new Date(Date.now()+seconds*1000).toISOString(),date=days=>stamp(days*86400).slice(0,10);
const funding={corridor:'QA-'+key,objective:'Synthetic',sanction:'QA',currency:'INR',amount:950000,start:date(-1),end:date(180),submit:true};
const split={code:'P1',category:'TRENCHING',measure:'120 m',start:date(0),end:date(120),amount:300000,dependencies:[],stages:[{activity:'Excavate',measure:'120 m',amount:300000,due:date(90)}]};
for(const side of ['a','b']){
    const own={...funding,partnerId:side==='a'?B+'org':undefined};
    const sent=await post('manager'+side,'packages/sanction',own);
    await post('sponsor'+side,'packages/approve',{...own,reason,decisionType:'APPROVE'},sent.revision);
    await post('manager'+side,'packages/approve',{reason,decisionType:'ACTIVATE'},sent.revision+1);
}
const polygon=(lo,hi,y=18.93,h=.0002)=>({type:'Polygon',coordinates:[[[lo,y],[hi,y],[hi,y+h],[lo,y+h],[lo,y]]]});
const sites={};
const offset=process.env.DAY_SPATIAL==='1'?0.03:0;
async function create(side,code,zone,lo,mode='SEGMENT'){
    lo+=offset;
    const project=key+side,pin=zone==='B1'?'400002':'400001';
    const send=(role,url,body,v=1)=>post(role+side,url,{reason,...body},v);
    const p=await send('manager','packages/split',{...split,code,ownerId:'s01-'+key+'manager'+side});
    const n=await send('tender','notices/publish',{reference:key+code,title:'QA '+code,category:'TRENCHING',eligibility:'Registered prime',packageId:p.id,packageVersion:1,
        open:stamp(-7200),close:stamp(-300),due:stamp(86400*4),source:'https://example.invalid/test',pins:[pin],latitude:18.93,longitude:lo});
    const x={id:n.id,issuerId:project+'org',reference:key+'-'+code,packageId:p.id,vendorId:project+'v',scope:'120 m',amount:240000,currency:'INR',decision:stamp(-20),evidence:'QA signed register'};
    await send('manager','notices/award-source',x);
    const award=await send('tender','notices/confirm-award',x);
    const parts=[['FULL',0,120],['A1',0,80],['A2',80,120]];
    const segments=parts.map(([name,start,end])=>({name,start,end,geometry:polygon(lo+.00002+start*.000009+(name==='A2'?.000005:0),
        lo+.00002+end*.000009-(name==='A1'?.000005:0),name==='FULL'?18.93001:18.93002,name==='FULL'?.00015:.0001)}));
    const sketch={zoneId:key+zone,pins:[pin],side:'LEFT',start:0,end:120,buffer:code==='STREET'?2:0,geometry:polygon(lo,lo+.00114),segments,
        features:code==='WEST'||code==='EAST'?[{name:'J1-'+key,kind:'JUNCTION',longitude:72.8312+offset,latitude:18.93002,radius:4}]:[]};
    const m=await send('planner','extents/map',sketch);
    await send('planner','extents/policy',{id:m.id,mode,access:'SEPARATE',endpoints:'SHARED'});
    await send('planner','extents/submit',{id:m.id},2);
    await send('road','extents/approve-map',{id:m.id},3);
    const map=await send('utility','extents/approve-map',{id:m.id},4);
    const period={start:date(0),end:date(115)};
    const text='TEST AGREEMENT '+code+'\nThe contractor shall install 120 m of duct at INR 2000 per metre, tolerance 0 m.\fTest-only density must be at least 95% by TEST-01.';
    const t=await send('author','terms/version',{awardId:award.id,kind:'AGREEMENT',...period,file:{name:'QA.txt',content:Buffer.from(text).toString('base64')}});
    await send('author','terms/classify',{id:t.id});
    const detail=()=>get('reviewer'+side,'terms/detail?projectId='+project+'&id='+t.id);
    const {clauses}=await detail();assert.equal(clauses.length,2);
    for(const [i,c] of clauses.entries())await send('reviewer','terms/annotate',{id:t.id,clauseId:c.id,decision:'ACCEPT'},2+i);
    await send('reviewer','terms/confirm',{id:t.id,decision:'APPROVE',impactDigest:(await detail()).impactDigest},4);
    const overview=await get('author'+side,'orders?projectId='+project);
    const ids=Object.fromEntries(overview.segments.filter(s=>s.zoneId===key+zone).map(s=>[s.name,s.id]));
    const {id}=await send('author','orders/draft',{sourceId:t.id,awardId:award.id,packageId:p.id,vendorId:award.vendorId,segmentId:ids.FULL,
        mapRevision:map.revision,scope:award.scope,currency:'INR',code,pricing:'MEASURED',...period});
    const milestoneId=overview.stages.find(s=>s.packageId===p.id).id;
    await send('author','orders/boq',{id,lines:[{ref:'Q1',unit:'m',description:'duct',quantity:120,rate:2000,currency:'INR',method:'LENGTH',tolerance:0,clauseId:clauses[0].id,milestoneId}]});
    await send('author','orders/plan',{id,stages:[{sequence:1,activity:'TRENCHING',views:'BEFORE,DURING,AFTER,OPEN_TRENCH',check:'DENSITY',method:'TEST-01',minimum:95,maximum:100,unit:'%',
        sampling:'Synthetic test',lab:'QA',witness:'ENGINEER',engineerId:'s01-'+key+'engineer'+side,conceal:true,correction:'Resubmit',milestoneId}]},2);
    await send('engineer','orders/approve',{id,decision:'APPROVE'},3);
    await send('issuer','orders/issue',{id,decision:'ISSUE'},4);
    const w=await send('vendor','orders/respond',{id,decision:'ACCEPT'},5);
    assert.equal(w.status,'ACCEPTED');
    sites[code]={id,rev:w.revision,side,mode,segments:ids,map:map.id,sketch,mapRevision:map.revision,activity:w.activity,vendor:w.vendorId,lead:'s01-'+key+'lead'+side};
    console.log('PASS authenticated award/map/terms/BOQ/plan/issue/acceptance',code);
}
await create('a','WEST','A1',72.83);
await create('b','EAST','B1',72.83126,'ZONE');
await create('a','STREET','Street',72.838);
await create('a','EDGE','A2',72.83911);
fs.writeFileSync(dir+'/sites.json',JSON.stringify({sites,key,today:date(0)}));
