import {element as h, localSignal, observe, authState} from '../view';
import {backendClient as api} from '../services/api';

const panel='border border-slate-200 bg-white text-slate-900 rounded-xl p-4 space-y-3 min-w-0';
const captions={name:'Legal name',issuer:'Issuing authority',legalReference:'Legal reference',vendorId:'Linked vendor ID (optional)',parentId:'Prime party ID (specialists only)',contact:'Contact details',categories:'Work categories, comma separated',pins:'Six-digit PINs, comma separated',evidence:'Qualification document reference',validFrom:'Valid from',validTo:'Expires',token:'Private invitation code',partyId:'Party ID',email:'Registered representative email',expiresAt:'Invitation expiry',orderId:'Accepted order ID',child:'Specialist ID',buyer:'Buyer ID',extent:'Order extent',work:'Permitted work',amount:'Proposed amount',start:'Start',end:'End'};
const dates=['start','end','validFrom','validTo','expiresAt'];
export function command(title,fields,submit,busy,initial={}){
    return h('form',{key:title,className:panel,onSubmit:e=>{
        e.preventDefault();
        const form=e.target, body=Object.fromEntries(new FormData(form));
        if(form.elements.token)form.elements.token.value='';
        for(const key of dates)if(body[key])body[key]=new Date(body[key]).toISOString();
        for(const k of Object.keys(body))if(body[k]==='')delete body[k];
        if(body.amount)body.amount=Number(body.amount);
        void submit(body);
    }},h('div',{className:'grid gap-3 sm:grid-cols-2'},
      fields.map(key=>{
        const attrs={name:key,required:!['vendorId','parentId','evidenceId'].includes(key),className:'w-full border rounded p-2 block min-w-0'};
        return h('label',{key},initial.labels?.[key]||captions[key]||'Reason or document reference',
          key==='kind'?h('select',attrs,...['PRIME','SPECIALIST','DEPARTMENT'].map(k=>h('option',{value:k,selected:initial.kind===k},k))):
          h('input',{...attrs,type:dates.includes(key)?'datetime-local':key==='token'?'password':key==='amount'?'number':key==='email'?'email':'text',
            defaultValue:dates.includes(key)&&initial[key]?new Date(Date.parse(initial[key])-new Date(initial[key]).getTimezoneOffset()*60000).toISOString().slice(0,16):initial[key]||'',step:key==='amount'?'0.01':undefined,autoComplete:key==='token'?'off':undefined}));
      })),h('button',{type:'submit',disabled:busy,className:'rounded bg-blue-800 text-white px-4 py-2'},title));
}
export function Parties(){
    const {user,hasPermission}=authState(), manage=hasPermission('MANAGE_DELEGATIONS');
    const [rows,setRows]=localSignal([]),[busy,setBusy]=localSignal(false),[notice,tell]=localSignal('');
    const [selected,pick]=localSignal(''),[scopes,showScopes]=localSignal([]);
    observe(()=>{let live=true;api.get('/v1/parties/specialist-scopes').then(r=>{if(live)showScopes(r.data.data)}).catch(()=>{if(live)showScopes([])});
        return ()=>{live=false};
    },[user.id]);
    const load=async()=>{
        try{setRows((await api.get('/v1/parties')).data.data);}
        catch(e){setRows([]);tell('Only invited membership is available without project scope.');}
    };
    observe(()=>{if(manage||user.role==='VENDOR'&&hasPermission('EVIDENCE_ACCESS'))void load();},[user.id]);
    const send=async(action,body,revision=1)=>{
        setBusy(true);
        try{
            const res=await api.post('/v1/parties/'+action,body,{revision});
            await load();tell(res.data.data.reason||'Recorded. Work authority requires separate approval.');
        }catch(e){tell(e.message);}
        finally{setBusy(false);}
    };
    const fields=['name','issuer','legalReference','kind','vendorId','parentId','contact','categories','pins','evidence','validFrom','validTo'];
    return h('section',{className:'space-y-4 max-w-4xl mx-auto p-3 break-words'},
        h('h1',{className:'text-2xl font-bold'},'Organisations and representatives'),
        h('p',null,'Use document references only. Times use this device’s time zone. Confirm the project in the verification dialog.'),
        h('p',{role:'status',className:'font-semibold'},notice),
        scopes.length>0&&h('section',{},h('h2',{},'Approved specialist work'),
            scopes.map(s=>h('p',{key:s.orderId},[s.orderId,s.segmentId,s.work,s.start,s.end,s.amount].join(' · ')))),
        command('Accept invitation',['partyId','token'],x=>send('accept',x),busy),
        manage&&command('Register qualification',fields,x=>send('qualify',x),busy),
        ...rows.map(row=>{
            const {id,partyId,revision}=row;
            const change=(action,title,keys=['reason'],extra={},initial={})=>command(title,keys,x=>send(action,{id,...extra,...x},revision),busy,initial);
            return h('article',{key:id,className:panel},
                h('h2',{className:'font-semibold'},row.name+' · '+row.status),
                h('p',null,[partyId,row.projectId,row.kind,'Version '+revision].join(' / ')),
                h('p',null,row.categories+' · '+row.pins+' · expires '+new Date(row.validTo).toLocaleString()),
                h('button',{type:'button',onClick:()=>pick(selected===id?'':id),'aria-expanded':selected===id,className:'text-blue-800 underline'},'Review '+row.name),
                selected===id&&h('div',{className:'space-y-3'},
                    h('p',null,[row.issuer,row.legalReference,row.contact,row.evidence,row.representativeId,row.verifierId].filter(Boolean).join(' · ')),
                    ...row.cases.map(c=>h('div',{key:c.id},c.assignmentId+' · '+c.ownerId+' · '+(c.resolution||c.nextAction),
                        !c.closedAt&&manage&&change('resolve','Resolve '+c.assignmentId,['reason'],{caseId:c.id}))),
                    manage&&command('Requalify',fields,x=>send('qualify',{...x,partyId},revision),busy,row),
                    manage&&change('invite','Invite representative',['email','expiresAt']),
                    manage&&change('verify','Verify representation',['reason'],{},{labels:{reason:'Representative proof reference'}}),
                    manage&&change('suspend','Suspend eligibility'),
                    manage&&change('review','Review latest specialist proposal'),
                    user.role==='VENDOR'&&command('Propose specialist',['orderId','child','buyer','work','extent','start','end','amount'],x=>send('delegate',{id,scope:{parent:partyId,...x}},revision),busy),
                    h('h3',null,'Decision history'),
                    ...row.history.map(d=>h('p',{key:d.id},[d.revision,d.action,d.actorId,d.reason,d.proposal].filter(Boolean).join(' · ')))));
        }));
}
