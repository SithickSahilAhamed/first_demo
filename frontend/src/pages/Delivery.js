import {uiText} from '../i18n/language';
import {LanguagePicker} from '../i18n/LanguagePicker';
import {siteTime,workLabel} from './workDisplay';
import {canOpen,projectLink} from '../auth/projectDuties';
import {element as h,localSignal,authState,observe} from '../view';
import {Register,fields,rows,button,detail,title} from './Registers';
import {grid,input,select,action,val} from './ReviewedWork';
import {Capture} from './CaptureDraft';
import {backendClient as api} from '../services/api';

const operations={
    VENDOR:{CHALLENGE:'',REPAIR:'reference terms',CONTEST:'reference terms',APPEAL:'reference',ACK:'reference',DISPUTE:'reference',DRAFT:'reference',SUBMIT_BILL:'reference',CLAIM:'reference quantity from until terms'},
    REVIEWER:{EXCEPTION:'reference quantity terms',CLAIM_REVIEW:'reference terms',REASSESS:'reference'},
    ENGINEER:{REINSPECT:'reference terms',TEST:'reference quantity batch party terms target unit',RETURN:'reference terms until',VERIFY:'reference',REVOKE:'reference',MEASURE:'reference quantity other terms',LATER_DEFECT:'reference party terms until'},
    ROAD:{RECEIVE_SITE:'reference terms',OBJECT:'reference terms until',WITHDRAW:'reference'},
    LEAD:{QUOTE:'reference party rate terms',QUARANTINE:'reference batch terms',CHECK:'reference quantity',PURCHASE:'reference party quantity rate until terms',RECEIVE:'reference quantity other batch terms',ISSUE:'reference batch quantity',WASTE:'reference batch quantity',TRANSFER:'reference batch quantity party terms',HOURS:'reference quantity other meterStart meterEnd',LABOUR:'reference party from until other terms'},
    MANAGER:{CREDIT_COST:'reference target quantity',RELEASE_STOCK:'reference batch terms',CASE_REVIEW:'reference terms',ORDER:'reference',MATCH:'reference quantity',HIRE:'reference from until party rate terms',SPECIALIST:'reference party quantity other',
        PUBLISH:'reference terms',CASE_ACK:'reference',CASE_RESOLVE:'reference',CASE_REOPEN:'reference terms',TRANSFER_ASSET:'reference target party terms until'},
    ISSUER:{CERTIFICATE:'reference',RETURN_BILL:'reference',CERTIFY:'reference rate until terms',AUTHORISE:'reference',REVERSE:'reference',RETAIN:'reference',TIME:'reference terms',COST:'reference terms',RESOLVE_CLAIM:'reference terms',CLOSE:'reference'},
    SPONSOR:{PREPARE:'reference quantity party until',PENDING:'reference',SETTLE:'reference'}
};
operations.UTILITY=operations.ROAD;
const captions={CHALLENGE:'Issue capture challenge',EXCEPTION:'Review supplementary views',TEST:'Record signed test',VERIFY:'Verify inspection',MEASURE:'Record measurement',ACK:'Acknowledge measurement',CHECK:'Check measurement',CERTIFICATE:'Issue certificate',DRAFT:'Draft invoice',SUBMIT_BILL:'Submit bill',CERTIFY:'Certify bill',PREPARE:'Prepare simulation',AUTHORISE:'Authorise simulation',PENDING:'Simulate pending response',SETTLE:'Reconcile simulated credit',REVERSE:'Reverse simulation',MATCH:'Match supplier invoice',HOURS:'Review hours',PUBLISH:'Publish disruption',RECEIVE_SITE:'Accept handover'};
const label=k=>captions[k]||k[0]+k.slice(1).toLowerCase().replaceAll('_',' ');
const hints={
    EXCEPTION:{quantity:'Independent visual score out of 100',reference:'Signed assessment reference',terms:'Field observations and treatment of flagged views'},
    OBJECT:{terms:'Location and objection',until:'Joint review deadline'},
    CASE_REVIEW:{terms:'Mapped owner and intervening works checked'},

    HOURS:{quantity:'Active hours',other:'Disputed idle hours',meterStart:'Initial meter',meterEnd:'Final meter'},
    MEASURE:{quantity:'Measured length',other:'Start chainage',terms:'BOQ unit'},TEST:{reference:'Check name',party:'Laboratory',terms:'Test method',target:'Signed sample and layer reference',quantity:'Result'},
    CERTIFY:{rate:'Retention percent',until:'Retention expiry',terms:'Retention terms'},PREPARE:{quantity:'Instalment amount',party:'Approved vendor ID',until:'Due date'},
    CLAIM:{terms:'Mitigation and party position'},COST:{terms:'Decision (DENY or request amendment)'},RECEIVE:{quantity:'Received',other:'Rejected',terms:'Inspection and certificate'},
    PURCHASE:{terms:'Comparison and specification'},HIRE:{terms:'Operator, fuel and standby terms'},
    LABOUR:{reference:'Worker reference',party:'Agency',other:'Disputed hours',terms:'Assigned crew and output'},SPECIALIST:{quantity:'Independent obligation',other:'Documented credit'},TRANSFER_ASSET:{reference:'As-built and final inspection',target:'Permit closure',party:'Maintenance owner',terms:'Remaining duties and warranties',until:'Liability expiry'}
};
function save(blob,name){
    const url=URL.createObjectURL(blob),a=document.createElement('a');a.href=url;a.download=name;a.click();setTimeout(()=>URL.revokeObjectURL(url),10000);
}
function Workflow(ctx){
    const {items,sandbox,now}=ctx.data,[chosen,pick]=localSignal(new URLSearchParams(location.search).get('item')),[kind,set]=localSignal(''),[filter,query]=localSignal('');
    const duty=authState().user.role==='VENDOR'?'VENDOR':ctx.g.duty;
    const cmds=operations[duty]||{},list=Object.keys(cmds),op=cmds[kind]!==undefined?kind:list[0];
    const matches=items.filter(i=>[i.assignmentCode,i.vendorId,i.activity,uiText(workLabel(i.activity)),uiText(workLabel(i.status)),i.zoneId,i.status,i.currency,...i.entries.map(e=>e.kind)].join(' ').replaceAll('_',' ').toLowerCase().includes(filter.trim().replaceAll('_',' ').toLowerCase()));
    const j=chosen?matches.find(i=>i.id===chosen):matches.find(j=>j.entries.some(e=>e.kind==='VERIFY'))||matches.find(j=>j.entries.length>0)||matches[0];
    const control=op&&cmds[op].split(' ').filter(Boolean);
    function field(k){
        const name=hints[op]?.[k]||label(k);
        if(op==='CREDIT_COST'&&k==='target')return select(k,'Outstanding obligation',j.costs.filter(c=>c.outstanding>0).map(c=>({id:c.id,label:c.reference+' · '+c.outstanding+' '+c.currency})));
        if(op==='PUBLISH'&&k==='terms')return select(k,'Public disruption',['LANE_CLOSURE','PEDESTRIAN_DIVERSION','NO_CLOSURE']);
        if(['RECEIVE_SITE','OBJECT','WITHDRAW'].includes(op)&&k==='reference')return select(k,'Verified predecessor',j.prior.map(p=>({id:p.priorId,label:p.zoneId+' · '+p.priorId})));
        if(op.startsWith('CASE_')&&k==='reference')return select(k,'Case',j.tickets.map(t=>({id:t.id,label:t.status+' · '+t.id})));
        if(['quantity','rate','other','meterStart','meterEnd'].includes(k))return input(k,name,'','number',true,{min:0,step:'any'});
        if(['from','until'].includes(k))return input(k,name+' (local time)','','datetime-local');
        return input(k,name,k==='party'&&op==='PREPARE'?j.vendorId:k==='terms'&&op==='MEASURE'?j.unit:'');
    }
    async function download(id){
        try{const r=await api.get('/v1/delivery/original',{params:{id,projectId:ctx.g.projectId},responseType:'blob'});save(r.data,'original-'+id+(r.data.type==='image/png'?'.png':'.jpg'))}
        catch{ctx.announce('Original unavailable. Check access and retry.')}
    }
    async function report(){
        try{
            const fresh=(await api.get('/v1/delivery',{params:{projectId:ctx.g.projectId}})).data.data;
            const redacted=fresh.items.filter(i=>matches.some(j=>j.id===i.id)).map(i=>({assignment:i.assignmentCode,activity:i.activity,status:i.status,
                confirmed:i.dailyConfirmed,simulatedBalance:i.outstanding,currency:i.currency,history:i.entries.map(e=>[e.kind,e.revision,e.at])}));
            save(new Blob([JSON.stringify({at:fresh.now,simulated:true,redacted},null,2)],{type:'application/json'}),'infra-summary.json');
        }catch{ctx.announce('Cannot verify access for export.')}
    }
    const queue=[];
    for(const i of matches){
        const latest=(...kinds)=>i.entries.filter(e=>kinds.includes(e.kind)).at(-1);
        const add=(label,owner,due=null)=>queue.push({i,label,owner,due,late:due&&Date.parse(due)<Date.parse(now)});
        if(i.hold)add('Site hold','Manager');
        if(i.status==='SUBMITTED_FOR_REVIEW'&&!i.verified)add('Inspection','Engineer',latest('RETURN')?.details?.until);
        if(i.waiting&&i.status==='ACCEPTED')add('Check releases','Receiver',i.start);
        if(latest('CLAIM','RESOLVE_CLAIM')?.kind==='CLAIM')add('Claim','Issuer');
        if(i.outstanding>0)add('Balance','Sponsor',i.pendingDue);
        if(i.tickets.some(t=>t.status!=='RESOLVED'))add('Resident issue','Manager');
        if(latest('LATER_DEFECT','REINSPECT')?.kind==='LATER_DEFECT')add('Repair','Maintenance owner');
        if(i.accessIssue)add('Permit response','Site lead');
        if(i.jointDue)add('Joint review','Receiver',i.jointDue);
    }
    const ticket=j?.entries.filter(e=>e.kind==='CHALLENGE').at(-1);
    return h('section',{className:'ip-inspections'},
        h('p',{className:'ip-simulation'},sandbox?'QA simulation only · No funds move':'Financial simulation unavailable'),
        h('p',{},uiText('Updated')+' '+siteTime(now)+' · '+(matches.length===1?'1 matching assignment':matches.length+' matching assignments')),
        h('label',{},'Filter by vendor, zone, status, currency or decision',h('input',{type:'search',placeholder:'Search by assignment, vendor, zone or decision',value:filter,onInput:e=>{pick('');set('');query(e.target.value)}})),
        detail('Open decisions ('+queue.length+')',h('p',{},'One entry per matching assignment and decision type at '+siteTime(now)+'. Deadlines do not grant approval.'),
            queue.map(({i,label,owner,due,late})=>h('p',{key:i.id+label},h('a',{href:'/operations/'+(canOpen('execution',ctx.g,duty)&&['Site hold','Permit response'].includes(label)?'execution?assignment='+i.assignmentId:'delivery?item='+i.id)+'&projectId='+encodeURIComponent(ctx.g.projectId)},
                i.assignmentCode+' · '+label+' · '+owner+(due?' · '+due:'')+(late?' · Overdue':''))))),

        !j&&h('p',{role:'status'},chosen?'This assignment is unavailable. ':'No assignments found.',chosen&&button('Show available assignments',()=>pick(''))),
        j&&h('label',{},'Assignment',h('select',{name:'deliveryJob',onChange:e=>{pick(e.target.value);set('')}},matches.map(i=>h('option',{key:i.id,value:i.id,selected:i===j},i.assignmentCode+' · '+workLabel(i.activity)+' · '+workLabel(i.status))))),
        j&&h('article',{key:j.id+'-'+j.revision},title(j.assignmentCode+' · '+workLabel(j.status)),
            canOpen('execution',ctx.g,duty)&&h('a',{className:'ip-action',href:projectLink('execution',ctx.g,{assignment:j.assignmentId})},'View shift and progress'),
            fields(j,['dailyConfirmed','unit','currency','rate','simulatedPaid','outstanding'].filter(k=>j[k]!=null).join(' ')),
            detail('Assignment details',fields(j,'vendorId zoneId segmentId ownerAgeDays pendingDue overdue disputed unbilledCommitment')),
            duty==='MANAGER'&&rows('Supplier and equipment balances',j.costs,'kind reference currency amount credited outstanding ageDays'),
            rows('Predecessor summary',j.prior,'zoneId segment from until acceptedAt mapDigest'),
            j.verified&&h('p',{},'Inspection signed. Measurement and site release each require separate approval.'),
            j.hold&&h('p',{role:'alert'},j.hold),rows('Scope controls',j.scope,'revision state extra'),
            h('p',{},'Missing views · '+(j.due.filter(v=>!j.entries.some(e=>e.kind==='PHOTO'&&e.reference===v)).map(v=>uiText(v)).join(', ')||'None outstanding')),
            rows('Acceptance plan',j.plan,'check method unit minimum maximum lab'),rows('Mapped cases',j.tickets,'id status description longitude latitude responsibilityReview residentFeedback'),
            duty==='VENDOR'&&ticket&&!j.verified&&detail('Capture and sync',h(Capture,{ctx,j,ticket})),
            op&&h('label',{},'Action',h('select',{name:'command',onChange:e=>set(e.target.value)},list.map(k=>h('option',{value:k,key:k,selected:op===k},label(k))))),
            op&&action(ctx,label(op),'record',j.revision,f=>({id:j.id,kind:op,...Object.fromEntries(control.map(k=>{
                const v=val(f,k);return [k,['from','until'].includes(k)?new Date(v).toISOString():['quantity','rate','other','meterStart','meterEnd'].includes(k)?Number(v):v]
            }))}),grid(...control.map(field))),
            title('Decision history'),!j.entries.length&&h('p',{},'No decisions recorded yet.'),
            [...j.entries].reverse().map(e=>detail('v'+e.revision+' · '+label(e.kind)+' · '+(e.reference||''),
                fields(e,'at reason quantity amount'),e.photoId&&button('Download original',()=>download(e.photoId)),e.details&&h('pre',{},JSON.stringify(e.details,null,2))))),
        h('div',{className:'ip-actions'},button('Export redacted summary',report),h('a',{href:'/community'},'Community notices')));
}
export const DeliveryPage=()=>h(Register,{name:'delivery',caption:'Evidence, inspection and bills',page:Workflow});
export function CommunityPage(){
    const [list,show]=localSignal([]),[msg,tell]=localSignal('Loading…');
    observe(()=>{api.get('/v1/community').then(r=>{show(r.data.data);tell(r.data.data.length?'':'No published works.')}).catch(()=>tell('Public service unavailable.'))},[]);
    function form(caption,publicationId){
        return h('form',{'aria-label':caption,onSubmit:async e=>{
            e.preventDefault();const f=new FormData(e.target);
            try{
                const r=(await api.post('/v1/community'+(publicationId?'':'/track'),publicationId?{publicationId,description:val(f,'description'),latitude:Number(val(f,'latitude')),longitude:Number(val(f,'longitude'))}:{reference:val(f,'reference'),proof:val(f,'proof'),feedback:val(f,'feedback')})).data.data;
                tell([r.status,r.reference&&'Reference '+r.reference,r.proof&&'Private proof '+r.proof].filter(Boolean).join(' · '));
            }catch{tell('Check the point or tracking reference.')}
        }},publicationId?grid(input('description','Issue (exclude personal details)'),input('longitude','Longitude','','number',true,{step:'any'}),input('latitude','Latitude','','number',true,{step:'any'})):grid(input('reference','Case reference'),input('proof','Private tracking proof','','password'),input('feedback','After resolution, optional feedback','','text',false)),h('button',{type:'submit'},caption));
    }
    return h('main',{className:'reg public-register'},h('nav',{className:'ip-public-links'},h(LanguagePicker,{}),h('a',{href:'/tenders'},'Tender search'),h('a',{href:'/login'},'Operator login')),h('h1',{},'Community notices'),h('p',{role:'status'},msg),form('Track issue'),
        list.map(n=>h('article',{key:n.id},title(n.pincode),fields(n.notice,'category start end progress disruption contact'),form('Report issue',n.id))));
}
