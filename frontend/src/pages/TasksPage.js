import {language} from '../i18n/language';
import {element as h,authState,localSignal,observe} from '../view';
import {Link} from '../navigation';
import {backendClient} from '../services/api';
import {duties,dutyFor,projectLink} from '../auth/projectDuties';
import {ArrowRight,ChevronRight,RefreshCw,Users,Briefcase} from '../icons';

// Project summaries only. Eligibility for a particular decision is checked in the register.
export function focusList(duty,data,code='en'){
    const items=data.items||[];
    const description=i=>[i.activity?.replaceAll('_',' ').toLowerCase().replace(/^./,s=>s.toUpperCase()),
        i.start&&new Date(i.start).toLocaleDateString(code==='en'?'en-GB':code+'-IN',{day:'numeric',month:'short',timeZone:'Asia/Kolkata'})].filter(Boolean).join(' · ');
    const shifts=(label,rows)=>[label,rows.map(i=>[i.assignmentCode,description(i),{assignment:i.assignmentId}])];
    const inspections=(label,rows)=>[label,rows.map(i=>[i.assignmentCode,description(i),{item:i.id}])];
    switch(duty){
        case 'MANAGER':return shifts('Assignments on hold',items.filter(i=>i.hold||i.holds?.length));
        case 'VENDOR':return shifts('Waiting for your response',items.filter(i=>i.status==='ASSIGNED'));
        case 'LEAD':return shifts('Assignments with progress to check',items.filter(i=>i.reports.some(r=>
            ['Submitted','Discrepancy'].includes(r.state)&&!i.reports.some(n=>n.correctsId===r.id))));
        case 'ENGINEER':return inspections('Submitted for inspection',items.filter(i=>i.status==='SUBMITTED_FOR_REVIEW'&&!i.verified));
        case 'SPONSOR':return inspections('Assignments with outstanding balances',items.filter(i=>i.outstanding>0));
        case 'ISSUER':return ['Orders awaiting issue or clarification',data.orders.filter(o=>['APPROVED','CLARIFICATION'].includes(o.status))
            .map(o=>[o.code,o.status,{order:o.id}])];
        case 'AUTHOR':case 'REVIEWER':return ['Agreements to check',data.sources.filter(t=>duty==='AUTHOR'?
            ['RECEIVED','FAILED'].includes(t.status):t.status==='DRAFT_CLAUSES').map(t=>['Edition '+t.edition,t.status,{source:t.id}])];
        case 'ROAD':case 'UTILITY':return ['Submitted boundaries awaiting your authority',data.maps.filter(m=>m.status==='SUBMITTED'&&
            !data.approvals.some(a=>a.extentId===m.id&&a.duty===duty)).map(m=>[data.zones?.find(z=>z.id===m.zoneId)?.zoneName||m.zoneId,'Boundary review',{boundary:m.id}])];
        case 'PLANNER':case 'EMERGENCY':return ['Reserved site bookings',data.bookings.filter(b=>b.status==='RESERVED').sort((a,b)=>Date.parse(a.start)-Date.parse(b.start))
            .map(b=>[data.orders.find(o=>o.id===b.orderId)?.code||b.activity,
                new Date(b.start).toLocaleString(code+'-IN',{timeZone:'Asia/Kolkata'})+' IST',{order:b.orderId,booking:b.id}])];
        case 'COORDINATOR':case 'VERIFIER':return [duty==='VERIFIER'?'Permits pending verification':'Permits sent for verification',
            data.permits.filter(p=>p.status==='PENDING').map(p=>[p.reference,p.kind,{permit:p.id,order:data.scopes.find(s=>s.permitId===p.id)?.orderId||''}])];
        default:return null;
    }
}

function Focus({grant,duty,tool}){
    const [result,set]=localSignal(null);
    const [revision,refresh]=localSignal(0);
    const [limit,more]=localSignal(5);
    observe(()=>{
        let live=true;
        set(null);more(5);
        backendClient.get('/v1/'+tool,{params:{projectId:grant.projectId},timeout:18000})
            .then(({data})=>{if(live)set({data:data.data})})
            .catch(()=>{if(live)set({error:true})});
        return ()=>{live=false};
    },[grant.grantId,duty,tool,revision]);
    const list=result?.data&&focusList(duty,result.data,language());
    const [heading,rows]=list||['Project records',[]];
    return h('section',{className:'ip-focus','aria-label':'Project records'},
        h('div',{},h('h2',{},heading,list&&h('span',{},rows.length)),
            h('button',{'aria-label':'Refresh tasks',disabled:!result,onClick:()=>refresh(n=>n+1)},h(RefreshCw,{size:16}),'Refresh')),
        !result?h('p',{role:'status'},'Checking project records…'):
        result.error?h('p',{role:'alert'},'Could not load these records. Refresh or check your project access.'):
        !rows.length?h('p',{role:'status'},'No matching records for this project. You can still open the register above.'):
        h('ul',{},rows.slice(0,limit).map(([name,status,params],i)=>h('li',{key:i},
            h(Link,{to:projectLink(tool,grant,params)},h('strong',{},name),h('span',{},status?.replaceAll('_',' ').replace(/^[A-Z ]+$/,v=>v[0]+v.slice(1).toLowerCase())),h(ChevronRight,{size:16}))))),
        rows.length>limit&&h('button',{className:'ip-action',onClick:()=>more(n=>n+10)},'Show more'));
}

export function TasksPage(){
    const {user,grants,activeGrant:g,selectGrant,accessLoading,accessError,refreshAccess,hasPermission}=authState();
    const duty=dutyFor(g,user.role),info=duties[duty];
    const options=grants.map(grant=>h('option',{key:grant.grantId,value:grant.grantId},
        grant.projectName+' · '+(duties[dutyFor(grant,user.role)]?.[0]||'Project access')));
    if(accessLoading)return h('p',{role:'status'},'Checking your project duties…');
    return h('section',{className:'ip-tasks'},
        h('div',{className:'ip-page-heading'},h('div',{},h('h1',{},'My tasks'),g&&h('p',{translate:'no'},g.projectName)),
            grants.length>1&&h('label',{},'Project and duty',h('select',{value:g.grantId,onChange:e=>selectGrant(e.target.value)},options))),
        !info||!g?h('div',{className:'ip-role-card'},
            h('h2',{},accessError?'Project access unavailable':'No assigned project duty'),
            h('p',{},accessError?'Try again to load your duties.':'Check your profile or contact your organisation administrator.'),
            h('div',{className:'ip-actions'},h('button',{className:'ip-action',onClick:refreshAccess},'Check again'),
                h(Link,{className:'ip-action',to:'/profile'},'My profile'),
                hasPermission('REVIEW_EVIDENCE')&&h(Link,{className:'ip-action',to:'/quality-inspection'},'Quality inspection'))):
        h('div',{className:'ip-task-grid'},
            h('div',{},
                h('section',{className:'ip-role-card'},
                    h('h2',{},h(Briefcase,{size:21}),info[0]),h('p',{},info[1]),
                    h('nav',{className:'ip-actions','aria-label':'My responsibilities'},
                        info.slice(3).map(([id,label],i)=>h(Link,{key:id,to:projectLink(id,g),
                            className:'ip-action'+(i?'':' primary')},label,h(ArrowRight,{size:16}))))),
                duty!=='TENDER'&&h(Focus,{key:g.grantId,grant:g,duty,tool:info[3][0]})),
            h('aside',{className:'ip-handoff'},
                h('h2',{},h(Users,{size:20}),'Next steps'),h('p',{},info[2]),
                h(Link,{to:'/profile'},'View my permissions',h(ChevronRight,{size:16})))));
}