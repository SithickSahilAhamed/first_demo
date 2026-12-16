import {uiText} from '../i18n/language';
import {siteTime,workLabel} from './workDisplay';
import {canOpen,projectLink} from '../auth/projectDuties';
import {element as h,localSignal,authState} from '../view';
import {Register,fields,detail,rows,title} from './Registers';
import {grid,input,select,action,val} from './ReviewedWork';

const time=t=>siteTime(t).replace(' IST','');
const picker=(name,label,all,id,set)=>h('label',{},label,h('select',{name,onChange:e=>set(e.target.value)},
    all.map(o=>h('option',{key:o.id,value:o.id,selected:id===o.id},o.label))));
const slot=b=>b.code+' · '+b.segment+' · '+time(b.start)+' IST · '+b.ref;
function daily(ctx,j,old,draft=false){
    const correction=old&&old.state!=='Draft';
    return action(ctx,draft?'Save shift draft':correction?'Correct progress':'Report daily progress',draft?'draft':correction?'correct':'report',j.revision,f=>({
        id:j.id,shiftId:correction?old.id:undefined,quantity:Number(val(f,'quantity')),unit:j.unit,idleMinutes:Number(val(f,'idleMinutes')),
        ...Object.fromEntries(['crew','plant','batch','weather','obstruction','handover'].map(k=>[k,val(f,k)]))
    }),grid(input('quantity','Reported quantity ('+j.unit+')',old?.quantity,'number',true,{min:0,step:0.01}),
        input('idleMinutes','Idle minutes within intervals',old?.idleMinutes||0,'number',true,{min:0}),
        input('crew','Crew',old?.crew),input('weather','Weather',old?.weather),
        ...['plant','batch','obstruction','handover'].map(k=>input(k,k==='obstruction'?'Delay or obstruction':k[0].toUpperCase()+k.slice(1),old?.[k],'text',false))));
}
function planning(ctx,j,waves){
    const manager=ctx.g.duty==='MANAGER',canEdit=!j.started&&j.status!=='REJECTED';
    const other=ctx.data.items.filter(i=>i.id!==j.id).map(i=>({id:i.id,label:i.assignmentCode+' · '+workLabel(i.activity)+' · '+time(i.start)}));
    const prior=other.filter(i=>j.predecessors.includes(i.id)),available=other.filter(i=>!j.predecessors.includes(i.id));
    const next=waves.filter(b=>b.orderId===j.orderId&&b.segmentId===j.segmentId).map(b=>({id:b.bookingId,label:b.label}));
    const form=(title,path,keys,...children)=>action(ctx,title,path,j.revision,f=>({id:j.id,...Object.fromEntries(keys.map(k=>[k,val(f,k)]))}),...children);
    return detail('Sequence, holds and replanning',
        manager&&form(j.hold?'Clear hold':'Freeze work',j.hold?'clear':'freeze',[]),
        canEdit&&available.length>0&&form('Add prerequisite','link',['prior'],select('prior','Required predecessor',available)),
        manager&&canEdit&&j.status==='ASSIGNED'&&prior.length>0&&[
            form('Remove planning link','unlink',['prior'],select('prior','Link to remove',prior)),
            available.length>0&&form('Revise planning link','revise-link',['replaceId','prior'],select('replaceId','Existing activity',prior),select('prior','New activity',available))],
        manager&&canEdit&&next.length>0&&form('Replan and request acceptance','replan',['bookingId'],select('bookingId','Replacement reservation',next)));
}
function changes(ctx,j,waves,vendor){
    const latest=j.variations[0];
    const issue=ctx.g.duty==='ISSUER'&&latest;
    const decision=(label,op)=>action(ctx,label,op,j.revision,f=>({id:j.id,quote:latest.revision,instruction:val(f,'instruction'),bookingId:val(f,'bookingId')}),
        input('instruction','Written register reference (WR-…)',latest.instruction),
        op==='authorise'&&select('bookingId','Revised order reservation for revalidation',waves.filter(b=>b.orderId!==j.orderId&&b.vendorId===j.vendorId).map(b=>({id:b.bookingId,label:b.label})),true));
    return detail('Scope changes',h('p',{},'A written reference alone cannot increase the signed order.'),
        rows('Revision history',j.variations,'revision state reason extra instruction amount currency'),
        vendor&&(!latest||latest.state==='Rejected')&&!j.ended&&j.status!=='REJECTED'&&action(ctx,'Propose change','quote',j.revision,
            f=>({id:j.id,quantity:Number(val(f,'quantity')),unit:j.unit}),input('quantity','Additional '+j.unit,'','number',true,{step:0.01,min:0.01})),
        issue&&['Pending','SignedHeld'].includes(latest.state)&&decision('Record written decision','authorise'),
        issue&&latest.state==='Pending'&&decision('Reject change','decline'));
}
function Board(ctx){
    const {items,choices,notices,now}=ctx.data,manager=ctx.g.duty==='MANAGER',lead=ctx.g.duty==='LEAD',vendor=authState().user.role==='VENDOR';
    const [chosen,pick]=localSignal(new URLSearchParams(location.search).get('assignment')),[slotId,setSlot]=localSignal('');
    const [filter,setFilter]=localSignal('');
    const visible=items.filter(i=>[i.assignmentCode,i.activity,uiText(workLabel(i.activity)),uiText(workLabel(i.status)),i.vendorId,i.zoneId,i.status,i.booking]
        .join(' ').replaceAll('_',' ').toLowerCase().includes(filter.trim().replaceAll('_',' ').toLowerCase()));
    const waves=choices.filter(b=>Date.parse(b.end)>Date.parse(now)).sort((a,b)=>Date.parse(a.start)-Date.parse(b.start))
        .map(b=>({...b,id:b.bookingId+'/'+b.lineId,label:slot(b)}));
    const selected=waves.find(b=>b.id===slotId)||waves[0];
    const j=chosen?visible.find(i=>i.assignmentId===chosen):visible.find(i=>i.open)||visible.find(i=>Date.parse(i.start)<=Date.parse(now)&&Date.parse(now)<Date.parse(i.end))||visible.find(i=>i.reported>0)||visible.at(-1);
    const doIt=(label,path,data={})=>action(ctx,label,path,j.revision,()=>({id:j.id,...data}));
    const current=j?.reports.filter(r=>!j.reports.some(n=>n.correctsId===r.id))||[];
    const live=j?.status==='IN_PROGRESS';
    const today=current.find(r=>r.workDay===new Date(Date.parse(now)+19800000).toISOString().slice(0,10));
    const draft=today?.state==='Draft'?today:null;
    const focused=new URLSearchParams(location.search).has('assignment');
    const allocation=()=>
        manager&&selected&&h('article',{key:selected.id,className:'ip-allocate'},title('Allocate reserved work'),
            picker('slot','Accepted order, segment and start',waves,selected.id,setSlot),fields({...selected,end:siteTime(selected.end)},'vendorId zoneId end unit'),
            action(ctx,'Allocate work','allocate',selected.revision,f=>({bookingId:selected.bookingId,orderId:selected.orderId,lineId:selected.lineId,
                vendorId:selected.vendorId,zoneId:selected.zoneId,priority:val(f,'priority')}),select('priority','Priority',['MEDIUM','HIGH','CRITICAL','LOW'])));
    return h('section',{className:'ip-shifts'},
        h('p',{},time(now)+' IST · '+(items.length===1?'1 assignment':items.length+' assignments')+' · '+items.filter(i=>i.open).length+' working · '+items.filter(i=>i.hold||i.holds.length).length+' on hold'),
        !focused&&allocation(),
        items.length>0&&h('label',{},'Find an assignment',h('input',{type:'search',value:filter,
            placeholder:'Search by code, activity, vendor, zone or status',onInput:e=>{pick('');setFilter(e.target.value)}})),
        !j&&h('p',{role:'status'},chosen?'This assignment is unavailable. ':items.length?'No matching assignments. Clear the search to see all shifts.':'No assigned shifts for this project.',chosen&&h('button',{onClick:()=>pick('')},'Show available shifts')),
        j&&picker('job','Assignment ('+visible.length+')',visible.map(i=>({id:i.assignmentId,label:i.assignmentCode+' · '+workLabel(i.activity)+' · '+time(i.start)+' · '+workLabel(i.status)})),j.assignmentId,pick),
        j&&h('article',{key:j.id+'-'+j.revision},title(j.assignmentCode+' · '+workLabel(j.activity)+' · '+workLabel(j.status)+(j.paused&&live?' · Paused':'')),
            h('p',{},time(j.start)+' – '+time(j.end)+' IST · '+j.booking+' · '+j.priority+' · v'+j.revision),
            h('div',{className:'ip-quantities'},['Reported','Confirmed','Planned'].map((name,i)=>
                h('div',{key:name},name,h('strong',{},[j.reported,j.confirmed,j.limit][i]+' '+j.unit)))),
            j.hold&&h('p',{role:'alert'},j.hold),j.holds.map(k=>h('p',{key:k},k)),
            vendor&&j.status==='ASSIGNED'&&[doIt('Accept assignment','accept'),doIt('Reject assignment','reject')],
            (manager||lead||vendor||ctx.g.duty==='PLANNER')&&(j.status==='ACCEPTED'||live&&j.paused)&&doIt('Check readiness','check'),
            vendor&&j.status==='ACCEPTED'&&doIt('Start work','start'),
            vendor&&live&&(!today||draft)&&(j.open?doIt('Pause work','pause'):doIt('Resume work','resume')),
            vendor&&live&&(!today||draft)&&[daily(ctx,j,draft),detail('Save for later',daily(ctx,j,draft,true))],
            h('p',{},'Predecessors · '+(j.prerequisites.join(', ')||'Check site and activity rules before starting')),
            detail('Order, drawing and site',fields(j,'assignmentCode zoneId segment segmentId vendorId started ended lastReason'),fields(j.order||{},'code sourceId drawingId drawingDigest mapRevision')),
            h('p',{},'Between intervals · '+j.pausedMinutes+' min · '+uiText('Remaining on BOQ line')+' '+j.remaining+' '+j.unit),
            j.variations[0]&&h('p',{},'Scope revision '+j.variations[0].revision+' · '+j.variations[0].state),
            rows('My readiness decisions',j.decisions,'at code owner next revision orderRevision bookingRevision mapRevision correlationId'),
            (manager||ctx.g.duty==='PLANNER')&&planning(ctx,j,waves),
            changes(ctx,j,waves,vendor),
            canOpen('delivery',ctx.g,vendor?'VENDOR':'')&&h('a',{className:'ip-action primary',href:projectLink('delivery',ctx.g,{item:j.id})},'Evidence, inspection and bills'),
            rows('Permit history for this order',j.permissions,'kind segmentId status start end opens closes conditions'),
            rows('Quality checks',j.plan,'sequence check views correction'),
            rows('Intervals',j.hours,'beginAt stopAt startReason stopReason'),
            rows('Progress history',j.reports,'workDay edition state quantity crew weather plant batch obstruction idleMinutes handover priorId opened closed feedback'),
            current.map(r=>h('section',{key:r.id},h('p',{},r.workDay+' · v'+r.edition+' · '+r.state+' · '+r.quantity+' '+j.unit+' · '+(r.feedback||'')),
                lead&&['Submitted','Discrepancy'].includes(r.state)&&[r.state==='Submitted'&&doIt('Confirm progress','confirm',{shiftId:r.id}),doIt('Return progress','return',{shiftId:r.id})],
                vendor&&live&&['Returned','Confirmed'].includes(r.state)&&daily(ctx,j,r))),
            vendor&&live&&j.paused&&current.length>0&&current.every(r=>r.state==='Confirmed')&&doIt('Submit for inspection','submit')),
        focused&&allocation(),
        rows('Site notifications',notices,'at action detail reference'));
}
export const ExecutionPage=()=>h(Register,{name:'execution',caption:'Dispatch and daily progress',page:Board});
