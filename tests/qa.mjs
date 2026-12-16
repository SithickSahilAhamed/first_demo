import {createHash,createHmac,randomUUID} from 'node:crypto';
import assert from 'node:assert/strict';
const origin=process.env.FIELD_API==='8196'?'http://127.0.0.1:8196':process.env.S02_MOBILE_PORT==='8182'?'http://127.0.0.1:8182':'http://127.0.0.1:8181';
export const hash=data=>createHash('sha256').update(data).digest('hex');
export const credentials=name=>({email:name.toLowerCase()+'@example.invalid',password:process.env['S01_'+name]});
export async function request(session,path,body,status=200,headers={},method=body?'POST':'GET'){
    const response=await fetch(origin+'/api'+path,{method,headers:{...(session?.token?{Authorization:'Bearer '+session.token}:{}),
        'Content-Type':'application/json',...headers},body:body?JSON.stringify(body):undefined,signal:AbortSignal.timeout(30000)});
    assert([status].flat().includes(response.status),method+' '+path+' expected '+status+' received '+response.status);
    const cookie=response.headers.get('set-cookie')?.split(';')[0];
    if(!response.headers.get('content-type')?.includes('json'))return {bytes:Buffer.from(await response.arrayBuffer())};
    const json=await response.json();
    return {status:response.status,data:json.data??json,cookie,message:json.message};
}
export async function login(name){
    const {data,cookie}=await request(null,'/auth/login',credentials(name));
    assert(data.user.id==='s01-'+name);
    return {name,token:data.accessToken,cookie};
}
export const factor=name=>createHmac('sha256',process.env.INFRAPULSE_QA_FACTOR).update('s01-'+name+':'+Math.floor(Date.now()/30000)).digest('hex').slice(0,12);
export async function proof(session,grantId,path,body,revision=1,method='POST',operationId=randomUUID()){
    const {data}=await request(session,'/v1/delegations/step-up',{grantId,method,path:'/api'+path,revision,
        operationId,digest:hash(JSON.stringify(body)),factor:factor(session.name)});
    return {'X-Grant-Id':grantId,'X-Operation-Id':operationId,'X-Revision':String(revision),'X-Proof':data.proof};
}
