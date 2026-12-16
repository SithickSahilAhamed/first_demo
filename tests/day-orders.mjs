import {key,A,B,dir,get,post,reason} from './s05-base.mjs';
import fs from 'node:fs';
import assert from 'node:assert/strict';
const stamp=seconds=>new Date(Date.now()+seconds*1000).toISOString(),date=days=>stamp(days*86400).slice(0,10);
const capRun=process.env.FIELD_ORDER==='CapSeed',amend=process.env.FIELD_ORDER==='Amend';
const prior=amend?JSON.parse(fs.readFileSync(dir+'/sites.json')).sites.Earth:null;
const units=amend?48:capRun?40:120;
const funding={corridor:'QA-'+key,objective:'Synthetic',sanction:'QA',currency:'INR',amount:950000,start:date(-1),end:date(180),submit:true};
const split={code:'P1',category:'TRENCHING',measure:'120 m',start:date(0),end:date(120),amount:300000,dependencies:[],stages:[{activity:'Excavate',measure:'120 m',amount:300000,due:date(90)}]};
if(!amend)for(const side of ['a']){
    const own={...funding,partnerId:undefined};
    const sent=await post('manager'+side,'packages/sanction',own);
    await post('sponsor'+side,'packages/approve',{...own,reason,decisionType:'APPROVE'},sent.revision);
    await post('manager'+side,'packages/approve',{reason,decisionType:'ACTIVATE'},sent.revision+1);
}
const polygon=(lo,hi,y=13.08,h=.0002)=>({type:'Polygon',coordinates:[[[lo,y],[hi,y],[hi,y+h],[lo,y+h],[lo,y]]]});
const sites={};
async function create(side,code,zone,lo,vendor,category,mode='SEGMENT'){
    const project=key+side,pin='600001';
    const send=(role,url,body,v=1)=>post(role+(role==='vendor'?vendor:side),url,{reason,...body},v);
    let p,award,map;
    if(!amend){
    p=await send('manager','packages/split',{...split,category,code,stages:[{...split.stages[0],activity:category}],ownerId:'s01-'+key+'manager'+side});
    const n=await send('tender','notices/publish',{reference:key+code,title:'QA '+code,category,eligibility:'Registered prime',packageId:p.id,packageVersion:1,
        open:stamp(-7200),close:stamp(-300),due:stamp(86400*4),source:'https://example.invalid/test',pins:[pin],latitude:13.08,longitude:lo});
    const x={id:n.id,issuerId:project+'org',reference:key+'-'+code,packageId:p.id,vendorId:key+vendor+'v',scope:'120 m',amount:240000,currency:'INR',decision:stamp(-20),evidence:'QA signed register'};
    await send('manager','notices/award-source',x);
    award=await send('tender','notices/confirm-award',x);
    const parts=[['FULL',0,120],['A1',0,80],['A2',80,120]];
    const segments=parts.map(([name,start,end])=>({name,start,end,geometry:polygon(lo+.00002+start*.000009+(name==='A2'?.000005:0),
        lo+.00002+end*.000009-(name==='A1'?.000005:0),name==='FULL'?13.08001:13.08002,name==='FULL'?.00015:.0001)}));
    var sketch={zoneId:key+zone,pins:[pin],side:'LEFT',start:0,end:120,buffer:1,geometry:polygon(lo,lo+.00114),segments,
        features:code==='Earth'||code==='Cable'?[{name:'J1-'+key,kind:'JUNCTION',longitude:80.2712,latitude:13.08002,radius:4}]:[]};
    const m=await send('planner','extents/map',sketch);
    await send('planner','extents/policy',{id:m.id,mode,access:'SEPARATE',endpoints:'SHARED'});
    await send('planner','extents/submit',{id:m.id},2);
    await send('road','extents/approve-map',{id:m.id},3);
    map=await send('utility','extents/approve-map',{id:m.id},4);
    }else{
        p={id:prior.packageId};award={id:prior.awardId,vendorId:prior.vendor,scope:'120 m'};
        map={revision:prior.mapRevision,id:prior.map};sketch=prior.sketch;
    }
    const period={start:date(0),end:date(115)};
    const text='TEST AGREEMENT '+code+'\nThe contractor shall install '+units+' m of duct at INR 2000 per metre, tolerance 0 m.\fTest-only density must be at least 95% by TEST-01.';
    const old=prior&&(await get('reviewer'+side,'terms/detail?projectId='+project+'&id='+prior.sourceId)).source;
    const path=dir+'/amend-steps.json';
    const saved=amend&&fs.existsSync(path)?JSON.parse(fs.readFileSync(path)):{};
    const step=async(role,op,body,v)=>{
        const label=op+(op==='terms/annotate'?v:'');
        if(amend&&saved[label])return saved[label];
        const result=await send(role,op,body,v);
        if(amend){saved[label]=result||true;fs.writeFileSync(path,JSON.stringify(saved))}
        return result;
    };
    const t=await step('author','terms/version',{awardId:award.id,kind:amend?'AMENDMENT':'AGREEMENT',previousId:prior?.sourceId,...period,drawing:{name:'QA-plan.txt',content:Buffer.from('QA alignment '+code+units).toString('base64')},file:{name:'QA.txt',content:Buffer.from(text).toString('base64')}},old?.revision);
    await step('author','terms/classify',{id:t.id});
    const detail=()=>get('reviewer'+side,'terms/detail?projectId='+project+'&id='+t.id);
    const {clauses}=await detail();assert.equal(clauses.length,2);
    for(const [i,c] of clauses.entries())await step('reviewer','terms/annotate',{id:t.id,clauseId:c.id,decision:'ACCEPT'},2+i);
    await step('reviewer','terms/confirm',{id:t.id,decision:'APPROVE',impactDigest:(await detail()).impactDigest},4);
    const overview=await get('author'+side,'orders?projectId='+project);
    const ids=Object.fromEntries(overview.segments.filter(s=>s.zoneId===key+zone).map(s=>[s.name,s.id]));
    const {id}=await step('author','orders/draft',{sourceId:t.id,previousId:prior?.id,awardId:award.id,packageId:p.id,vendorId:award.vendorId,segmentId:ids.FULL,
        mapRevision:map.revision,scope:award.scope,currency:'INR',code,pricing:'MEASURED',...period},overview.orders.find(o=>o.id===prior?.id)?.revision);
    const milestoneId=overview.stages.find(s=>s.packageId===p.id).id;
    await step('author','orders/boq',{id,lines:[{ref:'Q1',unit:'m',description:'duct',quantity:units,rate:2000,currency:'INR',method:'LENGTH',tolerance:0,clauseId:clauses[0].id,milestoneId}]});
    await step('author','orders/plan',{id,stages:[{sequence:1,activity:category,views:'BEFORE,DURING,AFTER,OPEN_TRENCH',check:'DENSITY',method:'TEST-01',minimum:95,maximum:100,unit:'%',
        sampling:'Synthetic test',lab:'QA',witness:'ENGINEER',engineerId:'s01-'+key+'engineer'+side,conceal:true,correction:'Resubmit',milestoneId}]},2);
    const holds=owner=>overview.holds.filter(x=>x.orderId===prior?.id&&x.owner===owner).map(x=>x.id);
    await step('engineer','orders/approve',{id,holdIds:holds('ENGINEER'),decision:'APPROVE'},3);
    await step('issuer','orders/issue',{id,holdIds:holds('ISSUER'),decision:'ISSUE'},4);
    const w=await step('vendor','orders/respond',{id,holdIds:holds('VENDOR'),decision:'ACCEPT'},5);
    assert.equal(w.status,'ACCEPTED');
    sites[code]={id,sourceId:t.id,packageId:p.id,awardId:award.id,company:vendor,zoneId:key+zone,rev:w.revision,side,mode,segments:ids,map:map.id,sketch,mapRevision:map.revision,activity:w.activity,vendor:w.vendorId,lead:'s01-'+key+'lead'+side};
    console.log('PASS authenticated award/map/terms/BOQ/plan/issue/acceptance',code);
}

await create('a','Earth','A1',80.27,'a','TRENCHING');
if(!capRun&&!amend)await create('a','Cable','A2',80.27126,'b','UNDERGROUND_CABLE_INSTALLATION');
if(!capRun&&!amend)await create('a','Surface','Street',80.275,'c','ROAD_RESURFACING');
fs.writeFileSync(dir+(amend?'/amended.json':'/sites.json'),JSON.stringify({sites,key,today:date(0)}));
