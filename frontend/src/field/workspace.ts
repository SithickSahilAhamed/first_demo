import {SitePhotos} from './site-photos';
import {Component,inject,signal,OnDestroy} from '@angular/core';
import {DatePipe} from '@angular/common';
import {Router,CanActivateFn} from '@angular/router';
import {toObservable} from '@angular/core/rxjs-interop';
import {filter,map,take} from 'rxjs';
import {PageView,SessionService} from '../page';
import {backendClient} from '../services/api';

export const siteGuard:CanActivateFn=()=>{
 const session=inject(SessionService), router=inject(Router);
 return toObservable(session.auth).pipe(filter(a=>!a.isLoading),take(1),
  map(a=>a.permissions.includes('SITE_WORKSPACE')||router.parseUrl(a.isAuthenticated?'/unauthorized':'/login')));
};
@Component({templateUrl:'./workspace.html',styleUrl:'./workspace.css',imports:[DatePipe,SitePhotos]})
export class FieldWorkspace extends PageView implements OnDestroy {
 session=inject(SessionService);
 data=signal<any>(null); busy=signal(false); error=signal(''); feedback=signal('');
 project=''; selected=''; tab=''; query=''; action=''; mode='All'; previous=''; pending='';
 loading=false; timer:any;
 constructor(){super(null);this.load();this.timer=setInterval(()=>{if(!document.hidden&&!this.action&&!this.busy())this.load(true)},30000)}
 ngOnDestroy(){clearInterval(this.timer)}
 get d(){return this.data()}
 get duty(){return this.d?.duty}
 get admin(){return this.duty==='Registry'}
 get finance(){return ['Accounts','Approver'].includes(this.duty)}
 get main(){return ({Registry:'Vendor registry',Planner:'Dispatch board',Supervisor:'Shift review',Inspector:'Inspection planning',Contractor:'My work',Accounts:'Budget register',Approver:'Approval register','Contract officer':'Scope decisions'} as any)[this.duty]||'My work'}
 get menu(){
  if(this.d.journey){
   switch(this.duty){
    case 'Planner':return [this.main,'Projects','Activity'];
    case 'Inspector':case 'Contractor':return [this.main,'Inbox'];
    default:return [this.main];
   }
  }
  return [this.main,...(this.admin?['Accounts','Organisations']:[]),'Projects','Inbox','Activity']}
 get projects(){return this.d.projects}
 get current(){return this.projects.find(p=>p.id===this.project)}
 get rows(){return this.d.rows.filter(r=>!this.project||r.projectId===this.project)}
 get row(){return this.rows.find(r=>r.id===this.selected)}
 get work(){
  const q=this.query.trim().toLowerCase();
  return this.rows.filter(r=>(this.mode==='All'||this.mode==='Action needed'&&this.task(r)||this.mode==='Blocked'&&r.reason||this.mode==='Photos to review'&&this.photoCount([r],'Pending')||this.mode==='Running'&&r.state==='IN_PROGRESS')
   && [r.id,r.activity,r.zoneName,this.company(r)?.companyName,this.job(r)?.primaryPincode,r.state,r.reason].join(' ').toLowerCase().includes(q))
   .sort((a,b)=>Number(this.task(b))-Number(this.task(a))||a.id.localeCompare(b.id))
 }
 get unread(){return this.d.notices.filter(n=>!n.readAt&&!n.resolvedAt).length}
 get diagram(){
  const zones=this.d.segments??[...new Map<string,any>(this.rows.filter(r=>r.projectId===this.row?.projectId).map(r=>[r.zoneId,r])).values()];
  const vertices=zones.flatMap(z=>JSON.parse(z.boundaryPolygonJson));
  const west=Math.min(...vertices.map(p=>p[0])), east=Math.max(...vertices.map(p=>p[0]));
  const north=Math.max(...vertices.map(p=>p[1])), south=Math.min(...vertices.map(p=>p[1]));
  const scale=Math.min(540/(east-west),50/(north-south));
  const xy=(lng,lat)=>[300+(lng-(east+west)/2)*scale,55+((north+south)/2-lat)*scale];
  return zones.map(z=>({label:z.zoneName.replace('Segment ',''),zone:z.zoneId,
   x:xy(z.centerLongitude,z.centerLatitude)[0],points:JSON.parse(z.boundaryPolygonJson).map(p=>xy(p[0],p[1]).join(',')).join(' '),
   target:this.rows.find(r=>r.zoneId===z.zoneId&&r.activity===this.row.activity)?.id||z.id}));
 }
 progress(id:string){
   if(this.d.journey)return this.projects.find(p=>p.id===id)?.progress??0;
   const list=this.d.rows.filter(r=>r.projectId===id),sum=(k:string)=>list.reduce((a,r)=>a+r[k],0);
   return sum('quantity')?Math.round(1000*sum('done')/sum('quantity'))/10:0;
 }
 photoCount(rows:any[],decision:string){
  return rows.reduce((sum,r)=>sum+(r.photos?.filter(p=>p.decision===decision).length||0),0);
 }
 projectPhotos(id:string,decision:string){
  return this.photoCount(this.d.rows.filter(r=>r.projectId===id),decision);
 }
 get stats(){
  const count=(fn:any)=>this.rows.filter(fn).length;
  if(this.admin)return [['Projects',this.projects.length],['Vendors',this.d.companies.length],['Awaiting checks',this.d.companies.filter(c=>c.status==='PENDING_VERIFICATION').length],['Accounts',this.d.accounts.length]];
  if(this.finance)return [['Projects',this.projects.length],['Approved budget',this.money(this.projects.reduce((s,p)=>s+p.budget,0))],['Allocated',this.money(this.projects.reduce((s,p)=>s+p.allocated,0))]];
  if(this.d.journey){
   const r=this.rows[0];
   if(this.duty==='Planner')return [['Project',this.projects[0]?.projectCode],...this.d.segments.map(z=>[z.zoneName,z.quantity+' m'])];
   if(this.duty==='Inspector')return [['Photos to review',this.photoCount(this.rows,'Pending')],['Photos accepted',this.photoCount(this.rows,'Accepted')],['Work order',r?.id]];
   return r?[['Work order',r.id],['Assigned',r.quantity+' '+r.unit],['Confirmed',r.done+' '+r.unit]]:[];
  }
  if(this.duty==='Supervisor')return [['Reports to check',count(r=>r.next==='Submitted')],['Returned',count(r=>r.next==='Returned')],['Active crews',count(r=>!!r.started)]];
  if(this.duty==='Inspector')return [['Photos to review',this.photoCount(this.rows,'Pending')],['Planned checks',this.rows.reduce((s,r)=>s+r.checks.length,0)],['Started',count(r=>r.started)],['Scope holds',count(r=>r.changes[0]?.state==='Pending')]];
  return [['Activities',this.rows.length],['Action needed',count(r=>this.task(r))],['Running',count(r=>r.state==='IN_PROGRESS')],['Blocked',count(r=>r.reason)]];
 }
 task(r:any){
  switch(this.duty){
   case 'Inspector':return this.photoCount([r],'Pending')>0;
   case 'Planner':return r.state==='PLANNED'||!!r.reason?.match(/Planner|Permit issuer/);
   case 'Supervisor':return r.next==='Submitted';
   case 'Contract officer':return r.changes[0]?.state==='Pending';
   case 'Contractor':return this.photoCount([r],'Returned')>0||r.state==='ASSIGNED'||r.next==='Returned'||!r.reason&&r.state==='ACCEPTED';
   default:return false;
  }
 }
 company(r:any){return this.d.companies.find(c=>c.id===r.vendorId)}
 job(r:any){return this.projects.find(p=>p.id===r.projectId)}
 money(n:number){return '₹'+n.toLocaleString('en-IN')}
 go(tab:string){this.tab=tab;this.selected='';this.query='';this.mode='All';this.action='';this.error.set('');this.feedback.set('')}
 select(id:string){this.selected=id;this.action='';this.error.set('');this.feedback.set('');window.scrollTo(0,0)}
 showProject(p:any){this.project=p.id;this.go(this.finance||this.admin?'Projects':this.main)}
 async load(silent=false){
  if(this.loading)return;this.loading=true;
  try{
   const res=await backendClient.get('/v1/site');
   if(silent&&(this.action||this.busy()))return;
   this.data.set(res.data.data);
   if(!this.tab)this.tab=this.main;
   if(!silent)this.error.set('');
  }catch{this.error.set('Connection lost. Refresh to check the latest record before retrying.')}
  finally{this.loading=false}
 }
 async read(n:any){
  try{
   await backendClient.post('/v1/site/notices/'+n.id+'/read',{});
   await this.load();
   if(n.itemId){this.project='';this.go(this.main);this.select(n.itemId)}
   else this.go(this.admin?this.main:'Projects');
  }catch(e){this.error.set(e.message)}
 }
 begin(action:string){this.action=action;this.feedback.set('');this.error.set('')}
 async execute(verb:string,r:any,form?:HTMLFormElement){
  if(this.busy())return;
  if(this.loading){this.error.set('Refreshing records. Try again in a moment.');return}
  const body:any={id:r.id,version:r.version??r.profile.version};
  if(form)new FormData(form).forEach((v,k)=>body[k]=['quantity','idleMinutes'].includes(k)?Number(v):['from','until'].includes(k)?new Date(String(v)).toISOString():v);
  const signature=verb+JSON.stringify(body);
  if(signature!==this.previous){this.previous=signature;this.pending=crypto.randomUUID()}
  body.operation=this.pending;
  this.busy.set(true);this.error.set('');this.feedback.set('');
  try{
   const response=await backendClient.post('/v1/site/commands/'+verb,body);
   this.previous='';this.action='';
   this.feedback.set(response.data.message);await this.load();
  }catch(e){
   if(e.response){this.previous='';if(e.response.status===409){this.action='';await this.load()}}
   this.error.set(e.response?.data?.message||'Connection lost. Retry the same request to check its outcome.');
  }finally{this.busy.set(false)}
 }
 download(){
  const a=document.createElement('a');a.href=URL.createObjectURL(new Blob([JSON.stringify(this.d.events,null,2)],{type:'application/json'}));
  a.download='InfraPulse-demo-history.json';a.click();setTimeout(()=>URL.revokeObjectURL(a.href),500);
 }
}
