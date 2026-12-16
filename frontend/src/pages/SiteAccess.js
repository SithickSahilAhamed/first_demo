import {siteTime,workLabel} from './workDisplay';
import {uiText} from '../i18n/language';
import {grantFor,projectLink} from '../auth/projectDuties';
import {element as h,localSignal,observe,authState} from '../view';
import {backendClient as api} from '../services/api';
import {Footprint,Register,button,detail,recordDetail,rows,title,fields} from './Registers';
import {grid,input,select,action,file,val} from './ReviewedWork';

const local=t=>new Date(Date.parse(t)+19800000).toISOString().slice(0,16);
const instant=(f,k)=>val(f,k)+'+05:30';
const date=(k,label,t)=>input(k,label+' (IST)',local(t),'datetime-local');
const dates=(start,end,prefix='')=>grid(date(prefix+'start','From',start),date(prefix+'end','Until',end));
const id=(list,k)=>list.find(x=>x.id===k);
const open=b=>['RESERVED','REQUESTED','OCCUPIED','OVERRUN'].includes(b.status);
const status=(d,b)=>[b.status,...d.tasks.filter(t=>t.bookingId===b.id&&t.status!=='RESOLVED').map(t=>t.kind+' · '+t.status)].join(' / ');
export function SiteSummary({assignment}){
    const session=authState();
    const grant=grantFor(session,'reservations',assignment?.projectId);
    const [state,set]=localSignal('Checking site records…');
    observe(()=>{
        let live=true;
        async function read(){
            if(!grant)return;
            const projects=[grant.projectId];
            set('Checking site records…');
            const results=await Promise.allSettled(projects.map(projectId=>api.get('/v1/reservations',{params:{projectId}})));
            const list=[];
            for(const r of results){
                if(r.status!=='fulfilled')continue;
                const d=r.value.data.data;
                for(const w of d.orders.filter(w=>!assignment||d.links.some(l=>l.assignmentId===assignment.id&&l.orderId===w.id))){
                    const records=d.bookings.filter(b=>open(b)&&b.orderId===w.id);
                    const permits=d.permits.filter(p=>d.scopes.some(s=>s.permitId===p.id&&s.orderId===w.id));
                    list.push(w.code+' · '+(records.map(b=>status(d,b)).join(', ')||'No open booking')+' · '+(permits.map(p=>p.kind+' v'+p.edition+' '+p.status).join(', ')||'Permit check required'));
                }
            }
            if(live)set(list.join(' | ')||'No linked site clearance visible. Check with the site lead.');
        }
        void read().catch(()=>{if(live)set('Access unknown. Check the register before starting.')});return ()=>{live=false};
    },[assignment?.id,grant?.grantId]);
    if(!grant)return null;
    return h('section',{className:'reg ip-site mb-4','aria-label':'Site access'},
        h('a',{href:projectLink('reservations',grant)},'Reservations'),
        h('a',{href:projectLink('permits',grant)},'Site permits'),
        h('a',{href:projectLink('execution',grant,assignment?{assignment:assignment.id}:{})},'Dispatch and daily progress'),detail('Site access · verify before starting',h('p',{},state)));
}
function buildWindow(d,o,f,prefix=''){
    return {orderId:o.id,orderRevision:o.revision,vendorId:o.vendorId,activity:o.activity,mapRevision:o.mapRevision,
        mode:id(d.maps,o.extentId).mode,segmentId:val(f,prefix+'part'),start:instant(f,prefix+'start'),end:instant(f,prefix+'end'),timeZone:d.zone};
}
const scope=(d,o,prefix='',optional=false)=>select(prefix+'part',prefix?'Second segment (optional)':'Approved segment',
    d.segments.filter(s=>s.extentId===o.extentId&&(s.id===o.segmentId||id(d.maps,o.extentId).mode==='SEGMENT')).map(s=>({id:s.id,label:s.name+' · '+s.start+'–'+s.end+' m'})),optional);
const controls=(d,o,b)=>[scope(d,o),dates(b?.start||d.now,b?.end||new Date(Date.parse(d.now)+3600000).toISOString())];
function timeline(ctx){
    const {data:d,g,command,o}=ctx;
    const params=new URLSearchParams(location.search);
    const [filter,change]=localSignal('OPEN'),[selected,pick]=localSignal(params.get('order')===o.id?params.get('booking')||'':'');
    const lead=g.duty==='LEAD',manager=g.duty==='MANAGER';
    const entries=d.bookings.filter(b=>b.orderId===o.id).sort((a,b)=>a.start.localeCompare(b.start));
    const list=entries.filter(b=>filter==='ALL'||(filter==='OPEN'?open(b):filter===b.status));
    const b=selected?id(list,selected):list[0];
    const choices=d.orders.filter(w=>w.extentId===o.extentId);
    const form=(name,path,spec='reason')=>command(name,path,spec,{},b.revision,{id:b.id});
    const label=r=>siteTime(r.start).replace(' IST','')+' – '+(local(r.start).slice(0,10)===local(r.end).slice(0,10)?local(r.end).slice(11):siteTime(r.end).replace(' IST',''))+' · '+id(d.segments,r.segmentId)?.name+' · '+workLabel(status(d,r));
    return h('section',{},title('Booking timeline · IST'),
        h('label',{},'Show bookings',h('select',{value:filter,onChange:e=>{pick('');change(e.target.value)}},['OPEN','ALL','OVERRUN','RESERVED','OCCUPIED','RELEASED','REQUESTED','CANCELLED','REPLACED'].map(s=>h('option',{value:s,key:s},s)))),
        !b?h('p',{},selected?'This booking is unavailable. ':'No matching bookings.',selected&&button('Show available bookings',()=>pick(''))):h('article',{key:b.id+b.revision},
            h('label',{},'Time and location',h('select',{name:'booking',value:b.id,onChange:e=>pick(e.target.value)},list.map(r=>h('option',{key:r.id,value:r.id},label(r))))),
            fields(b,'reason'+(b.occupiedAt?' occupiedAt':'')+(b.clearedAt?' clearedAt':'')+(b.clearance?' clearance':'')),
            detail('Booking reference and revisions',fields(b,'id revision mapRevision parentId')),
            rows('Reservation history',d.history.filter(e=>e.bookingId===b.id),'kind at reason actorId permitVersions'),
            rows('Response holds',d.tasks.filter(t=>t.bookingId===b.id),'kind owner due status'),
            manager&&['RESERVED','REQUESTED'].includes(b.status)&&detail('Resolve or move',
                action(ctx,'Commit replacements','reschedule',b.revision,f=>{
                    const order=id(choices,val(f,'order'));
                    const windows=[buildWindow(d,order,f)];
                    if(val(f,'secondpart'))windows.push(buildWindow(d,order,f,'second'));
                    return {id:b.id,windows,disposition:val(f,'disposition')};
                },select('order','Approved replacement order',[o,...choices.filter(w=>w!==o)].map(w=>({id:w.id,label:w.code+' · '+w.vendorId}))),
                ...controls(d,o,b),scope(d,o,'second',true),dates(b.start,b.end,'second'),input('disposition','Disposition for transfer or gap','','text',false)),
                form('Cancel booking','cancel')),
            lead&&b.status==='RESERVED'&&form('Record site occupation','occupy'),
            lead&&b.status==='OCCUPIED'&&form('Resume after checks','resume'),
            (manager||lead)&&b.status==='OCCUPIED'&&form('Report overrun','overrun'),
            lead&&b.occupiedAt&&!b.clearedAt&&form('Record physical clearance','release','evidence reason')));
}
function Reservations(ctx){
    const {data:d,g,o}=ctx,m=id(d.maps,o.extentId);
    const locations=d.segments.filter(s=>s.extentId===m.id);
    const proposal=only=>action(ctx,only?'Request review':'Reserve slot','reserve',o.revision,f=>({window:buildWindow(d,o,f),requestOnly:only}),...controls(d,o));
    const focused=new URLSearchParams(location.search).has('booking');
    return h('section',{},focused&&h(timeline,{...ctx,key:o.id}),title('Conflict map'),h('p',{},'Your approved extent only. Other projects appear as private conflict references.'),
        h(Footprint,{maps:[m]}),fields(m,'status mode side access endpoints buffer'),
        detail('Location list',locations.map(s=>h('p',{key:s.id},s.name+' · '+s.start+'–'+s.end+' m')),d.features.filter(s=>s.extentId===m.id).map(s=>h('p',{key:s.name},s.kind+' · '+s.name))),
        action(ctx,'Check availability','check',o.revision,f=>buildWindow(d,o,f),...controls(d,o)),
        g.duty==='PLANNER'&&detail('Make a reservation',proposal(false),proposal(true)),
        !focused&&h(timeline,{...ctx,key:o.id}),rows('My notifications',d.alerts,'bookingId kind createdAt'));
}
async function signedFile(f){
    const attachment=f.get('document'),raw=await file(attachment);
    const digest=Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',await attachment.arrayBuffer())),n=>n.toString(16).padStart(2,'0')).join('');
    return {...raw,fileName:raw.name,digest,source:val(f,'source')};
}
function application(ctx,p){
    const {o,d,policy}=ctx;
    return action(ctx,p?'Submit renewal':'Record permit','record',p?.revision||1,async f=>({
        window:buildWindow(d,o,f),lead:policy.lead,issuerId:policy.issuerId,kind:p?.kind||val(f,'kind'),reference:p?.reference||val(f,'reference'),
        opens:val(f,'opens')+':00',closes:val(f,'closes')+':00',previousId:p?.id,conditions:val(f,'conditions'),file:await signedFile(f)
    }),!p&&grid(select('kind','Permit type',policy.types.split(',')),input('reference','Official reference')),
    ...controls(d,o),grid(input('opens','Opens (IST)','09:00','time'),input('closes','Closes (IST)','12:00','time'),
        input('source','Signed source ID'),input('document','Signed document (up to 512 KiB)','','file'),input('conditions','Conditions',p?.conditions)));
}
function Permits(ctx){
    const {g,o,d,policy,command}=ctx;
    const bookings=d.bookings.filter(b=>b.orderId===o.id);
    const records=d.permits.filter(p=>d.scopes.some(s=>s.permitId===p.id&&s.orderId===o.id));
    const download=async p=>{
        try{
            const {data}=await api.get('/v1/permits/document',{params:{id:p.id,projectId:g.projectId},responseType:'blob'});
            const link=document.createElement('a');link.href=URL.createObjectURL(data);link.download='signed-permit.bin';link.click();
            setTimeout(()=>URL.revokeObjectURL(link.href),10000);
        }catch{ctx.announce('Source unavailable. Check your delegation.')}
    };
    const outcome=(p,decision)=>command(decision.toLowerCase(),'verify'===decision.toLowerCase()?'verify':'withdraw','reason',{},p.revision,{id:p.id,decision});
    return h('section',{},!policy&&g.duty==='MANAGER'&&action(ctx,'Set permit requirements','policy',o.revision,f=>({
        orderId:o.id,orderRevision:o.revision,lead:val(f,'lead'),types:val(f,'types').toUpperCase().split(',').map(v=>v.trim())
    }),select('lead','Site lead',d.leads),input('types','Required types, comma separated')),
    policy&&fields(policy,'issuerId lead types'),policy&&action(ctx,'Check access now','validate',o.revision,f=>buildWindow(d,o,f),...controls(d,o)),
    policy&&g.duty==='COORDINATOR'&&detail('New signed source',application(ctx)),
    title('Validity calendar · IST'),records.sort((a,b)=>b.start.localeCompare(a.start)).map(p=>{
        const s=id(d.segments,d.scopes.find(x=>x.permitId===p.id).segmentId),prev=id(records,p.previousId);
        return recordDetail('permit',p.id,p.reference+' · v'+p.edition+' · '+s.name+' · '+p.status,
            h('p',{},local(p.start)+' – '+local(p.end)+' · '+p.opens+' – '+p.closes),
            fields(p,'kind conditions signedAt verifier digest reason'),
            prev&&detail('Compare prior version',fields(prev,'edition status conditions start end opens closes digest'),fields(d.scopes.find(x=>x.permitId===prev.id),'orderRevision segmentId mapRevision')),
            ['MANAGER','LEAD','COORDINATOR','VERIFIER'].includes(g.duty)&&button('Download signed source',()=>download(p)),
            g.duty==='VERIFIER'&&(p.status==='PENDING'?outcome(p,'VERIFY'):p.status==='VERIFIED'&&grid(outcome(p,'SUSPENDED'),outcome(p,'WITHDRAWN'))),
            g.duty==='COORDINATOR'&&policy&&p.status!=='PENDING'&&!records.some(q=>q.previousId===p.id)&&application(ctx,p));
    }),title('Site responses'),d.tasks.filter(t=>id(bookings,t.bookingId)).map(t=>detail(t.kind+' · '+t.status+' · '+local(t.due),
        fields(t,'bookingId owner due escalateAt acknowledgedAt response'),g.duty==='LEAD'&&t.status!=='RESOLVED'&&(!t.acknowledgedAt||t.kind!=='PREDECESSOR')&&
        command(t.acknowledgedAt?'Record response':'Acknowledge','response','reason',{},t.revision,{id:t.id,decision:t.acknowledgedAt?'RESOLVE':'ACKNOWLEDGE'}))),
    title('Emergency log'),h('p',{},'Follow the designated authority immediately. Record the intervention afterwards.'),
    g.duty==='EMERGENCY'&&bookings.length>0&&h(Incident,{ctx,bookings}),
    d.emergencies.filter(e=>id(bookings,e.bookingId)).map(e=>detail(local(e.incident)+' · '+e.area,fields(e,'recorded until response reason reassessedAt'),
        !e.reassessedAt&&g.duty==='MANAGER'&&command('Reassess re-entry','reassess','reason',{},e.revision,{id:e.id,bookingId:e.bookingId,bookingRevision:id(bookings,e.bookingId).revision}))));
}
function Incident({ctx,bookings}){
    const [chosen,pick]=localSignal('');
    const b=id(bookings,chosen)||bookings[0];
    return h('article',{},h('label',{},'Affected booking',h('select',{value:b.id,onChange:e=>pick(e.target.value)},bookings.map(x=>h('option',{key:x.id,value:x.id},local(x.start)+' · '+x.id)))),
        action(ctx,'Record intervention','emergency',b.revision,f=>({id:b.id,incidentAt:instant(f,'start'),until:instant(f,'end'),area:val(f,'area'),response:val(f,'response'),authority:ctx.g.partyId}),
        dates(b.start,b.end),input('area','Temporary area'),input('response','External response')));
}
function Site(ctx){
    const {data:d}=ctx;
    const [chosen,pick]=localSignal(new URLSearchParams(location.search).get('order')||'');
    const o=chosen?id(d.orders,chosen):d.orders[0];
    if(chosen&&!o)return h('p',{role:'status'},'This order is unavailable. ',button('Show available orders',()=>pick('')));
    if(!o)return title('No accepted orders in this scope');
    const policy=d.policies.find(p=>p.orderId===o.id);
    return h('section',{},title('Accepted work'),h('label',{},'Work order',h('select',{name:'workOrder',value:o.id,onChange:e=>pick(e.target.value)},
        d.orders.map(w=>h('option',{key:w.id,value:w.id},w.code+' · '+workLabel(w.activity)+' · v'+w.revision)))),
        h('p',{},uiText('Server time')+' '+siteTime(d.now)+' · '+uiText('Contractor')+' '+o.vendorId),
        h('p',{},'Checks are advisory. Site occupation requires current permits and physical clearance.'),
        !policy&&h('p',{role:'alert'},'Permit policy missing. Contact the manager.'),
        h(ctx.screen,{...ctx,key:o.id,d,o,policy}));
}
const Booking=ctx=>h(Site,{...ctx,screen:Reservations});
const Access=ctx=>h(Site,{...ctx,screen:Permits});
export const ReservationsPage=()=>h(Register,{name:'reservations',caption:'Spatial reservations',page:Booking});
export const PermitsPage=()=>h(Register,{name:'permits',caption:'Site permits',page:Access});
