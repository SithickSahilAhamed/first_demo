import {LanguagePicker} from '../i18n/LanguagePicker';
import {uiText} from '../i18n/language';
import {duties,dutyFor,projectChoices,projectLink,canOpen} from '../auth/projectDuties';
import {element as h,observe,reference,localSignal,authState} from '../view';
import {backendClient as api} from '../services/api';
import L from 'leaflet';
import {routeNavigate} from '../navigation';
import {RefreshCw} from '../icons';
import {validateRegister} from './registerValidation';

const button=(text,click,disabled=false)=>h('button',{type:'button',onClick:click,disabled},text);
const link=(href,name)=>h('a',{href,className:href==='/my-tasks'?'ip-action':undefined},name);
const label=k=>({pin:'PIN',id:'Record ID',packageId:'Package ID',partyId:'Authority',pins:'PINs · comma separated',due:'Next source verification',source:'Source reference',start:'Start',end:'End',amount:'Amount',decisionType:'Decision',effectiveAt:'Effective at',sanction:'Sanction reference',adjustmentOf:'Reverse posted entry ID',map:'Boundary',open:'Opens',close:'Closes',geometry:'GeoJSON polygon · longitude first',reason:'Reason',segments:'Segments · JSON array of name, start, end, geometry',features:'Features · JSON array of kind, name, latitude, longitude, radius',stages:'Milestones · JSON array of activity, measure, due, amount',dependencies:'Predecessor IDs · comma separated'}[k]||k.replace(/([A-Z])/g,' $1').replace(/^./,s=>s.toUpperCase()));
const title=t=>h('h2',{},t);
const detail=(name,...body)=>h('details',{key:name},h('summary',{},name),...body);
export const recordDetail=(param,id,name,...body)=>h('details',{key:id,open:new URLSearchParams(location.search).get(param)===id},
    h('summary',{},name),...body);
function fields(record,keys){
    return h('dl',{},keys.split(' ').map(k=>h('div',{key:k},h('dt',{},label(k)),h('dd',{translate:record[k]!=null&&!['status','action','kind','activity','priority','state','decision'].includes(k)?'no':undefined},String(record[k]??'Unavailable')))));
}
function rows(name,list,keys){
    return detail(name+' ('+list.length+')',list.length?list.map(row=>h('article',{key:row.id},fields(row,keys))):h('p',{},'No records.'));
}
const dateFields=['open','close','decision','due','effectiveAt','deadline'];
function localTime(input){
    const d=new Date(input);return new Date(d.getTime()-d.getTimezoneOffset()*60000).toISOString().slice(0,19);
}
function Form({caption,spec,initial={},send,busy}){
    const [error,tell]=localSignal('');
    const inputs=spec.split(' ').filter(Boolean).map(f=>{
        const [key,...choices]=f.replace('?','').split(':');
        const type=choices.length?'select':dateFields.includes(key)?'datetime-local':
            ['start','end'].includes(key)&&!spec.includes('geometry')?'date':
            ['start','end','buffer','amount','latitude','longitude','packageVersion','north','south','east','west'].includes(key)?'number':
            ['stages','features','segments','geometry'].includes(key)?'json':'text';
        return {key,choices,type,optional:f.includes('?')};
    });
    function submit(e){
        e.preventDefault();tell('');
        const raw=new FormData(e.target),body={};
        try{
            for(const {key,type} of inputs){
                const value=raw.get(key)?.trim();
                if(!value)continue;
                if(type==='json'){
                    try{body[key]=JSON.parse(value)}catch{throw Error(label(key)+' requires valid JSON.')}
                    if(key==='geometry'?body[key]?.type!=='Polygon'||!Array.isArray(body[key]?.coordinates):!Array.isArray(body[key]))throw Error('Check '+label(key));
                }else if(['pins','dependencies'].includes(key))body[key]=[...new Set(value.split(',').map(x=>x.trim()))];
                else body[key]=type==='number'?Number(value):type==='datetime-local'?new Date(value).toISOString():value;
            }
            validateRegister(body);
            void send(body);
        }catch(e){tell(e.message)}
    }
    const render=({key,type,choices,optional})=>{
        const value=initial[key],attrs={name:key,required:!optional};
        const text=type==='json'?JSON.stringify(value??(key==='geometry'?{type:'Polygon',coordinates:[]}:[]),null,2):
            type==='datetime-local'&&value?localTime(value):value??'';
        return h('label',{key},label(key)+(optional?' (optional)':''),
            type==='json'?h('textarea',{...attrs,rows:6,defaultValue:text,spellCheck:false}):
            type==='select'?h('select',attrs,choices.map(v=>h('option',{key:v,value:v,selected:v===value},v))):
            h('input',{...attrs,type,defaultValue:text,step:type==='number'?(key==='amount'?'0.0001':'0.000001'):type==='datetime-local'?1:undefined,
                min:key==='amount'?0.0001:['start','end','buffer'].includes(key)&&type==='number'?0:undefined,
                pattern:key==='pin'?'[1-9][0-9]{5}':undefined}));
    };
    const discovery=spec.startsWith('pin? issuer? category?');
    return h('form',{onSubmit:submit},
        h('div',{className:'reg-inputs'},(discovery?inputs.slice(0,3):inputs).map(render)),
        discovery&&detail('More filters',h('div',{className:'reg-inputs'},inputs.slice(3).map(render))),
        error&&h('p',{role:'alert'},error),h('button',{type:'submit',disabled:busy},caption));
}
const form=(caption,spec,initial,send,busy)=>h(Form,{key:caption,caption,spec,initial,send,busy});
function Funding({g,data:d,command}){
    const p=d.programme||{},manager=g.duty==='MANAGER',v=p.revision||1;
    const editor=a=>detail(a?'Edit '+a.package.code:'New package',
        command('Save schedule','split','code ownerId category measure start end amount dependencies? stages',
            a?{...a.package,amount:a.package.limit,stages:a.stages,dependencies:a.dependencies}:{ownerId:g.projectManagerId,start:p.start,end:p.end,stages:[{activity:'',measure:'',due:p.end,amount:0}]},
            a?.package.revision||1,{id:a?.package.id}));
    return h('section',{},title(g.projectName),fields(g,'projectType primaryPincode partyId projectManagerId'),
        !d.programme&&h('p',{},'Programme missing · review required.'),
        fields(p,'status revision objective sanction currency proposed start end sponsorId cancellation'),
        d.corridor&&fields(d.corridor,'code authorityId partnerId start end'),
        title('Budget position'),fields(d,'approved committed available certified paid retained'),
        h('p',{},'Available = approved funding less posted commitments, including reversals. No live payments.'),
        manager&&(!p.status||['DRAFT','RETURNED','REJECTED'].includes(p.status))&&detail('Programme',
            ...[false,true].map(submit=>command(submit?'Submit sanction':'Save draft','sanction',
                ['corridor','objective','sanction','amount','currency','start','end'].map(x=>x+(submit?'':'?')).join(' ')+' partnerId?',
                {...p,corridor:d.corridor?.code,partnerId:d.corridor?.partnerId,amount:p.proposed,currency:'INR'},v,{submit}))),
        !manager&&p.status==='SUBMITTED'&&command('Decide funding','approve','decisionType:APPROVE:RETURN:REJECT sanction currency amount reason',{...p,amount:p.proposed},v),
        manager&&p.status==='SANCTIONED'&&command('Activate programme','approve','reason',{},v,{decisionType:'ACTIVATE'}),
        !manager&&p.status==='ACTIVE'&&detail('Increase sanction',command('Approve increase','approve','sanction currency amount reason',{currency:'INR'},v,{decisionType:'INCREASE'})),
        title('Packages and schedules'),!d.packages.length&&h('p',{},'No packages.'),
        d.packages.map(a=>h('article',{key:a.package.id+'-'+a.package.revision},h('h3',{},a.package.code),
            fields(a.package,'id ownerId category measure start end limit revision'),fields(a,'dependencies'),
            rows('Measured milestones',a.stages,'activity due measure amount'),
            manager&&p.status==='ACTIVE'&&editor(a),
            manager&&p.status==='ACTIVE'&&detail('Commit or reverse',command('Record movement','commit','source amount adjustmentOf? reason',{},a.package.revision,{packageId:a.package.id})))),
        manager&&p.status==='ACTIVE'&&editor(),title('Commitment journal'),
        d.journal.map(j=>h('article',{key:j.id},fields(j,'source amount status excess reason packageId id revision adjustmentOf'),
            j.status==='HELD'&&h('p',{},'This commitment exceeds the available sanction. Send it to the budget owner.'),
            !manager&&j.status==='HELD'&&command('Review exception','review','decisionType:POST:REJECT reason',{},j.revision,{id:j.id}))),
        title('Open obligations'),d.obligations.map(w=>h('article',{key:w.id},fields(w,'assignmentCode status version'),
            !manager&&['ACTIVE','CANCELLATION_PENDING'].includes(p.status)&&command('Sign transfer','transfer','receiverId scope effectiveAt reason',
                {scope:w.assignmentCode,receiverId:d.corridor.partnerId===g.partyId?d.corridor.authorityId:d.corridor.partnerId},v,{assignmentId:w.id,sourceVersion:w.version}))),
        !manager&&['ACTIVE','CANCELLATION_PENDING','CLOSED'].includes(p.status)&&command('Record closure','archive','decisionType:CANCEL:CLOSE:ARCHIVE reason',{},v),
        rows('Transfers',d.transfers,'scope receiverId signerId effectiveAt sourceVersion'),rows('Decision history',d.history,'kind prior revision reason createdAt actorId grantId snapshot'));
}
function Search({command,alerts,vendor}){
    const [state,set]=localSignal({}),[filters,filter]=localSignal({}),[history,compare]=localSignal(null);
    const load=async(query={})=>{
        set({loading:true});filter(query);compare(null);
        try{
            const r=await fetch('/api/v1/notices?'+new URLSearchParams({...query,size:10}),{cache:'no-store'});
            const body=await r.json();if(!r.ok)throw Error(body.message);
            set(body.data);
        }catch(e){set({error:e.message})}
    };
    observe(()=>{void load()},[]);
    const summary=n=>h('article',{key:n.id},h('h3',{},n.title),h('strong',{},n.reference+' · v'+n.revision+' · '+n.status),
        n.stale&&h('p',{role:'alert'},'Stale source · last known data only. Availability unknown.'),
        fields(n,'issuer pins category eligibility open close verified due longitude latitude retenderId'),
        h('a',{href:n.source,rel:'noopener noreferrer',target:'_blank'},'Official source ↗'));
    return h('section',{},command&&title('Find tenders'),h('p',{},'Manually verified public register. A notice does not authorise work.'),
        form('Search','pin? issuer? category? status? deadline? west? south? east? north?',{},x=>load(x),state.loading),
        state.loading?h('p',{role:'status'},'Loading notices…'):state.error?h('div',{role:'alert'},state.error,button('Retry',()=>load(filters))):
        h('div',{},h('p',{role:'status'},state.total?state.total+' results':'No notices found.'),
            state.items?.map(n=>h('section',{key:n.id},summary(n),
                button('Compare revisions',async()=>{
                    try{compare((await api.get('/v1/notices',{params:{historyId:n.id,size:100}})).data.data.items.sort((x,y)=>y.revision-x.revision))}
                    catch(e){set({error:e.message})}
                }),
                history?.[0]?.id===n.id&&history.map(summary),
                command&&command('Watch','watch','',{},n.revision,{id:n.id}),
                command&&command('Unwatch','unwatch','',{},n.revision,{id:n.id}),
                vendor&&command&&detail('External bid reference',command('Save bid reference','bid','reference',{},n.revision,{id:n.id})))),
            button('Previous',()=>load({...filters,page:filters.page-1}),!filters.page),
            button('Next',()=>load({...filters,page:state.page+1}),(state.page+1)*10>=state.total||!state.total)),
        alerts&&rows('My alerts',alerts.alerts,'title status revision close'),alerts&&fields(alerts,'watching'));
}
export function Discovery(){
    return h('main',{className:'reg public-register'},h('nav',{className:'ip-public-links'},h(LanguagePicker,{}),link('/community','Community notices'),link('/login','Operator login')),h('h1',{},'Public tender search'),h(Search,{}));
}
function Notices({g,data:d,command,query}){
    const officer=g.duty==='TENDER';
    const edit='title reference source category eligibility pins open close due longitude latitude packageId packageVersion';
    const award='issuerId vendorId reference packageId scope amount currency decision evidence';
    return h('section',{},h(Search,{command,alerts:d.alerts,vendor:authState().user.role==='VENDOR'}),
        !d.notices?h('p',{},'Private register requires a project manager or delegated tender officer.'):
        h('div',{},title('Restricted register'),rows('Packages',d.packages,'code id category revision'),rows('Associated contractors',d.vendors,'companyName id'),
            officer&&detail('New publication',command('Publish','publish',edit+' retenderId? reason',{packageVersion:1})),
            d.notices.map(({notice:n,pins})=>{
                const active=n.status==='PUBLISHED'&&!d.notices.some(x=>x.notice.root===n.root&&x.notice.revision>n.revision);
                const signed=d.awards.find(a=>a.tenderId===n.id);
                return detail(n.reference+' · v'+n.revision+' · '+n.status,fields(n,'id title eligibility source close due previousId retenderId packageId packageVersion'),
                    officer&&active&&command('Amend notice','amend',edit+' reason',{...n,pins},n.revision,{id:n.id}),
                    officer&&active&&['verify','outage','withdraw','cancel'].map(op=>command(label(op),op,op==='verify'?'due reason':'reason',{},n.revision,{id:n.id})),
                    !officer&&active&&!signed&&command('Sign manual source','award-source',award,{packageId:n.packageId,issuerId:g.partyId,currency:'INR'},n.revision,{id:n.id}),
                    signed&&fields(signed,'status issuerId reference packageId vendorId amount scope currency evidence decision signerId officerId'),
                    officer&&active&&signed?.status==='SIGNED'&&command('Confirm award','confirm-award',award,signed,n.revision,{id:n.id}),
                    officer&&signed&&signed.status!=='REVOKED'&&command('Revoke award','revoke-award','reason',{},signed.revision,{id:signed.id}),
                    signed&&button('Check draft eligibility',()=>query('eligibility',{id:n.id,vendorId:signed.vendorId})));
            }),rows('Bid references',d.bids,'reference tenderId createdAt')));
}
function Footprint({maps}){
    const node=reference(null);
    observe(()=>{
        if(!maps.length)return;
        const map=L.map(node.current,{attributionControl:false,scrollWheelZoom:false});
        const group=L.featureGroup(maps.map(m=>L.geoJSON(JSON.parse(m.geometry),{style:{color:m.status==='APPROVED'?'#047857':'#1d4ed8',weight:2}}))).addTo(map);
        map.fitBounds(group.getBounds(),{padding:[12,12],maxZoom:19});
        return ()=>map.remove();
    },[maps.map(x=>x.id+x.status).join()]);
    return maps.length?h('div',{ref:node,style:{height:280,zIndex:0},'aria-label':'Boundary comparison. Coordinates listed below.'}):null;
}
function Maps({g,data:d,command,query,busy}){
    const planner=g.duty==='PLANNER',review=['ROAD','UTILITY'].includes(g.duty);
    const editor=(m={},zone)=>command(m.id?'Propose revision':'Save sketch',m.id?'revise':'map',
        'pins side:LEFT:RIGHT:BOTH start end buffer geometry segments features reason',
        {...m,pins:m.pins||zone?.pincode,buffer:m.buffer||0,geometry:m.geometry?JSON.parse(m.geometry):undefined,
            segments:d.segments.filter(s=>s.extentId===m.id).map(s=>({...s,geometry:JSON.parse(s.geometry)})),features:d.features.filter(f=>f.extentId===m.id)},
        m.revision||1,{id:m.id,zoneId:m.zoneId||zone.id});
    return h('section',{},title('Boundary and segment register'),
        h('p',{},'Green shows approved geometry. Blue shows other versions. Distances are metres. No reservation or permission to start.'),
        h(Footprint,{maps:[...d.maps,...d.shared]}),
        planner&&h('p',{},'Enter local GeoJSON polygons counterclockwise, longitude before latitude. Close each ring. Feature kinds include JUNCTION, ACCESS, STAGING and EXCLUSION.'),
        d.zones.slice().sort((a,b)=>{
            const focus=new URLSearchParams(location.search).get('boundary');
            const zone=d.maps.find(m=>m.id===focus)?.zoneId;
            return Number(b.id===zone)-Number(a.id===zone);
        }).map(z=>h('article',{key:z.id},h('h3',{},z.zoneName+' · '+z.pincode),z.reviewRequired&&h('p',{},'Review required'),
            planner&&!d.maps.some(m=>m.zoneId===z.id)&&detail('Map zone',editor({},z)),
            d.maps.filter(m=>m.zoneId===z.id).map((m,i)=>recordDetail('boundary',m.id,'Map '+m.edition+' · '+m.status,fields(m,'id pins side start end buffer mode endpoints access revision geometry'),
                rows('Segments',d.segments.filter(s=>s.extentId===m.id),'name id start end geometry'),
                rows('Conflict features',d.features.filter(s=>s.extentId===m.id),'kind name latitude longitude radius'),
                button('Compare impacts',()=>query('affected',{id:m.id})),
                planner&&i===0&&m.status!=='SUBMITTED'&&editor(m),
                planner&&i===0&&m.status==='SKETCH'&&command('Save policy','policy','mode:ZONE:SEGMENT:PIN endpoints:SHARED:EXCLUSIVE access:SEPARATE:SHARED reason',m,m.revision,{id:m.id}),
                planner&&i===0&&m.status==='SKETCH'&&command('Submit for approval','submit','reason',{},m.revision,{id:m.id}),
                review&&m.status==='SUBMITTED'&&command('Record map decision','approve-map','decision:APPROVE:RETURN:REJECT reason',{},m.revision,{id:m.id}))))),
        rows('Map signatures',d.approvals,'extentId actorId duty grantId createdAt decision'),
        rows('Shared boundaries',d.shared,'id pins edition mode geometry'),
        title('Affected work'),d.impacts.map(i=>fields(i,'assignmentId action previousId extentId')),
        form('Check compatibility','left right segmentA? segmentB?',{},body=>query('compare',body),busy));
}
const stages=[
    ['packages','Funding','Review budgets and define the work packages.'],
    ['notices','Tenders','Manage tender notices, bids and awards.'],
    ['extents','Boundaries','Check the work area and resolve map conflicts.'],
    ['terms','Agreements','Check extracted terms against the signed document.'],
    ['orders','Orders','Review quantities, rates and quality requirements.'],
    ['reservations','Reservations','Reserve the work area and check the schedule.'],
    ['permits','Permits','Check site permissions before work starts.'],
    ['execution','Dispatch','Allocate shifts and track progress by assignment.'],
    ['delivery','Inspection & bills','Check evidence, review decisions and track settlement.']
];

function StageNav({name,g}){
    const {user}=authState();
    const available=stages.filter(([id])=>canOpen(id,g,user.role));
    const index=available.findIndex(([id])=>id===name);
    return h('nav',{className:'ip-path','aria-label':'Project workflow'},
        available.map(([id,label],i)=>h('a',{key:id,href:projectLink(id,g),
            'aria-current':id===name?'page':undefined,className:Math.abs(i-index)<=1?'near':''},
            h('span',{},i+1),label)),
        h('details',{},h('summary',{},'All steps'),available.map(([id,label],i)=>
            h('a',{key:id,href:projectLink(id,g),'aria-current':id===name?'page':undefined},(i+1)+'. '+uiText(label)))));
}

function Register({name,caption,page}){
    const {user,grants,activeGrant,accessLoading,accessError,refreshAccess,selectGrant}=authState();
    const url=new URLSearchParams(location.search);
    const {choices,match}=projectChoices(grants,user.role,name,url.get('projectId'),url.get('grant'));
    const g=url.has('projectId')||url.has('grant')?match:choices.find(x=>x.grantId===activeGrant?.grantId)||match;
    observe(()=>{if(g)selectGrant(g.grantId)},[g?.grantId]);
    if(!g)return h('section',{className:'ip-role-card'},h('h1',{},caption),
        h('p',{role:'status'},accessLoading?'Checking access…':accessError?'Project access unavailable.':
            'This page is unavailable for the selected project and duty.'),
        !accessLoading&&h('div',{className:'ip-actions'},link('/my-tasks','My tasks'),button('Retry',refreshAccess),
            ...choices.map(c=>link(projectLink(name,c),c.projectName+' · '+(c.duty||'Contractor')))));
    return h(ScopedRegister,{key:g.grantId+'-'+location.search,name,caption,page,g,list:choices});
}

function ScopedRegister({name,caption,page,g,list}){
    const navigate=routeNavigate();
    const {user}=authState();
    const [data,update]=localSignal(null),[busy,lock]=localSignal(false),
        [message,tell]=localSignal(''),[result,show]=localSignal(null),[reload,refresh]=localSignal(0);
    const pending=reference(null),notice=reference(null);
    observe(()=>{
        if(!g)return;
        let live=true;
        const read=async()=>{
            try{
                const params={projectId:g.projectId};
                const alerts=name==='notices'?(await api.get('/v1/notices/alerts')).data.data:null;
                const url='/v1/'+name+(alerts?'/register':'');
                const rows=alerts&&!['TENDER','MANAGER'].includes(g.duty)?{}:(await api.get(url,{params})).data.data;
                if(live)update({...rows,alerts:alerts??rows.alerts});
            }catch(e){if(live){update(null);tell([403,404].includes(e.response?.status)?'Access denied. A scoped delegation is required.':e.message)}}
            finally{if(live)lock(false)}
        };
        void read();return ()=>{live=false};
    },[g.grantId,reload]);
    const retry=()=>{update(null);tell('');show(null);refresh(i=>i+1)};
    const announce=text=>{tell(text);setTimeout(()=>notice.current?.focus(),10)};
    const command=(text,spec,initial,send)=>form(text,spec,initial,send,busy);
    function submit(caption,action,spec,initial,v=1,extras={}){
        return command(caption,spec||'',initial,values=>execute(action,{...values,...extras},v));
    }
    async function execute(action,body,v,operation){
            if(busy)return;
            lock(true);tell('');show(null);
            const url='/v1/'+name+'/'+action,signature=JSON.stringify([g.grantId,v,url,body]);
            if(pending.current?.signature!==signature)pending.current={signature,id:crypto.randomUUID()};
            try{
                const response=await api.post(url,body,{revision:v,grantId:g.grantId,operationId:operation||pending.current.id});
                pending.current=null;
                const out=response.data.data;
                const site=name==='reservations'||name==='permits';
                announce([out.message||'Decision recorded.',out.reference,out.owner,out.next,out.correlationId,out.missingTypes?.join(', '),site&&out.ready===false?uiText('Access denied. Contact the person responsible.'):''].filter(x=>typeof x==='string'&&x).join(' '));refresh(i=>i+1); return out;
            }catch(e){
                const status=e.response?.status;
                if(status===403||status===401)update(null);
                if(status===503||['execution','delivery'].includes(name)&&status===409){pending.current=null;refresh(i=>i+1)}
                lock(false);announce((status===409?'Stale or duplicate. Reload before resubmitting. ':'')+e.message+(name==='execution'&&e.response?.data?.data?.owner?' · '+e.response.data.data.owner:'')+(['reservations','permits'].includes(name)?' '+(e.response?.data?.data?.owner||'')+' · '+uiText('Check the permit.'):''));
            }
    }
    const query=async(action,params)=>{
        try{const r=await api.get('/v1/'+name+'/'+action,{params:{...params,projectId:g.projectId}});show(r.data.data);announce('Review result');}
        catch(e){show(null);announce(e.message)}
    };
    return h('div',{className:'reg ip-register'},
        h('div',{className:'ip-page-heading'},
            h('div',{},h('h1',{},caption),h('p',{},duties[dutyFor(g,user.role)]?.[3][0]===name?
                duties[dutyFor(g,user.role)][1]:stages.find(([id])=>id===name)?.[2])),
            h('div',{className:'ip-actions'},
                link('/my-tasks','My tasks'),
                name==='notices'&&link('/tenders','Public search'),
                h('button',{className:'ip-action',disabled:busy,onClick:retry},h(RefreshCw,{size:16}),'Reload'))),
        h(StageNav,{name,g}),
        g&&h('div',{className:'ip-project'},
            h('label',{},'Project',h('select',{disabled:busy,onChange:e=>{
                const grant=list.find(x=>x.grantId===e.target.value);

                navigate(projectLink(name,grant),{replace:true});
            }},list.map(x=>h('option',{key:x.grantId,value:x.grantId,selected:x===g},x.projectName+' · '+(duties[dutyFor(x,user.role)]?.[0]||x.duty||'Viewer'))))),
            h('p',{},'Choose a project and check the details before approving.')),
        h('p',{role:'status',tabIndex:-1,ref:notice},message||(busy?'Verifying…':list?.length===0?'No active projects.':!data?'Loading…':'')),
        result&&h('pre',{},JSON.stringify(result,null,2)),
        data&&g&&h(page,{key:g.grantId,g,data,busy,command:submit,execute,announce,query}),
        g&&['orders','reservations','permits'].includes(name)&&h('nav',{},canOpen('execution',g,user.role)&&link(projectLink('execution',g),'Dispatch and daily progress'),canOpen('delivery',g,user.role)&&link(projectLink('delivery',g),'Evidence, inspection and bills')));
}
export const FundingPage=()=>h(Register,{name:'packages',caption:'Funding and packages',page:Funding});
export const NoticePage=()=>h(Register,{name:'notices',caption:'Tender register',page:Notices});
export const MapPage=()=>h(Register,{name:'extents',caption:'Boundary review',page:Maps});

export {Footprint,Register,button,fields,detail,rows,title};
