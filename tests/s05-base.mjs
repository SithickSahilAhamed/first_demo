import assert from 'node:assert/strict';
import fs from 'node:fs';
import {login,proof,request} from './qa.mjs';
const key=process.env.S03_RUN,A=key+'a',B=key+'b',path=process.env.S03_DIR+'/session.json';
assert(/^q[0-9a-f]{8}$/.test(key)&&process.env.S02_MOBILE_PORT==='8182'&&process.env.S05_QA==='1');
const setup=(await request(null,'/health/setup')).data;assert(setup.qa&&setup.code==='READY');
const sessions={};
async function who(name){
    if(!name)return null;
    if(!sessions[name]){
        process.env['S01_'+key+name]=process.env.S03_PASS;
        sessions[name]=await login(key+name);
    }
    return sessions[name];
}
const get=async(name,url,status)=> (await request(await who(name),'/v1/'+url,null,status)).data;
const pack=(name,id)=>get(name,'packages?projectId='+id);
const maps=()=>get('plannera','extents?projectId='+A);
const reg=()=>get('tendera','notices/register?projectId='+A);
async function post(name,url,body,revision=1,expected=200,retry=false){
    const s=await who(name),route='/v1/'+url;
    const h=await proof(s,key+name,route,body,revision);
    const result=await request(s,route,body,expected,h);
    if(retry){
        const repeat=await request(s,route,body,expected,h);
        assert.deepEqual(result.data,repeat.data);
        await request(s,route,{...body,reason:'changed'},409,h);
    }
    return result.data;
}

export {key,A,B,get,post,who,request,proof};
export const dir=process.env.S03_DIR,reason='Synthetic site decision';
