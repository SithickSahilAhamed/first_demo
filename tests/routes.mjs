import {execFileSync} from 'node:child_process';
import assert from 'node:assert/strict';
import {request} from './qa.mjs';

const setup=(await request(null,'/health/setup')).data;
assert(setup.qa===true && setup.code==='READY');
const site=process.env.S02_MOBILE_PORT==='8182'&&process.env.S05_QA==='1';
const lines=execFileSync('dotnet',[site?(process.env.DAY_ASSEMBLY||'backend/bin/Site/net10.0/InfraPulse.dll'):'backend/bin/S01/net10.0/InfraPulse.dll','--inventory'],{encoding:'utf8'})
    .split(/\r?\n/).filter(l=>l.startsWith('ROUTE|'));
const publicPaths=new Set(['/api/v1/notices','/api/health','/api/health/setup','/api/auth/register','/api/auth/login','/api/auth/logout','/api/auth/refresh']);
const pilot=lines.some(l=>l.includes('|Execution|Portfolio'));
if(pilot){publicPaths.add('/api/v1/community');publicPaths.add('/api/v1/community/track')}
const protectedPaths=lines.map(l=>l.split('|')).filter(([,method,path])=>!publicPaths.has(path));
assert.equal(protectedPaths.length,pilot?383:350);
if(pilot)assert.equal(protectedPaths.filter(p=>p[3]==='Execution').length,28);
for(const [,method,path] of protectedPaths){
    const url=path.replace(/\{[^}]+:guid\}/g,'11111111-1111-4111-8111-111111111111').replace(/\{[^}]+:long\}/g,'1').replace(/\{[^}]+\}/g,'s01-out-of-scope');
    const res=await fetch('http://127.0.0.1:'+(site&&process.env.FIELD_API==='8196'?8196:site?8182:8181)+url,{method,redirect:'error',signal:AbortSignal.timeout(15000)});
    assert.equal(res.status,pilot&&path==='/api/auth/demo-credentials/{alias}'?404:401,method+' '+path);
    assert(!('data' in await res.json()));
}
console.log('PASS',protectedPaths.length,'anonymous rejection probes without data',pilot?'382 protected paths and one disabled demo login':'');
