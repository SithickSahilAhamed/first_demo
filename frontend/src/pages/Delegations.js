import {element as h, localSignal, observe, authState} from '../view';
import {backendClient as api} from '../services/api';

export function Delegations(){
    const {user}=authState();
    const [rows,setRows]=localSignal({grants:[],tasks:[],events:[]});
    const [notice,setNotice]=localSignal('');
    const [busy,setBusy]=localSignal(false);
    const [reason,setReason]=localSignal('');
    const [chosen,choose]=localSignal('');
    const load=async()=>{
        try{
            const [scope,history]=await Promise.all([api.get('/v1/delegations'),api.get('/v1/delegations/history')]);
            setRows({...scope.data.data,events:history.data.data});
        }catch(e){setRows({grants:[],tasks:[],events:[]});setNotice(e.message);}
    };
    observe(()=>{void load();},[user.id]);
    const offices=rows.grants.filter(g=>g.action==='MANAGE' && g.userId===user.id && g.status==='ACTIVE');
    const office=offices.find(g=>g.id===chosen)||offices[0];
    async function change(url,body,revision){
        if(!reason.trim()){setNotice('Enter the reason for this change.');return;}
        setBusy(true);
        try{
            await api.post('/v1/delegations'+url,{...body,reason},{revision});
            setNotice('Delegation updated.');setReason('');await load();
        }catch(e){setNotice(e.message);}
        finally{setBusy(false);}
    }
    async function decide(task,reviewStatus){
        setBusy(true);
        try{
            await api.post('/v1/evidence/'+task.evidenceId+'/review',{reviewStatus,reviewNotes:'Reviewed in delegated queue'},{revision:task.revision});
            setNotice('Decision recorded.');await load();
        }catch(e){setNotice(e.message);await load();}
        finally{setBusy(false);}
    }
    function issue(e){
        e.preventDefault();
        const data=Object.fromEntries(new FormData(e.target));
        for(const k of ['validFrom','validTo'])data[k]=new Date(data[k]).toISOString();
        change('',{...data,duty:data.duty||null,alternateId:data.alternateId||null,partyId:office.partyId,projectId:office.projectId},office.revision);
    }
    const button='px-3 py-2 bg-blue-700 text-white font-semibold rounded-lg';
    const field='w-full min-w-0 p-2 border rounded-lg bg-white';
    return h('section',{className:'min-w-0 bg-white rounded-xl p-4 space-y-3 border text-xs break-words'},
        h('h2',{className:'font-bold text-base'},'Delegations'),
        h('button',{className:'underline',onClick:load},'Refresh delegations'),
        h('p',{role:'status'},notice),
        rows.grants.some(g=>g.userId===user.id && g.status!=='ACTIVE') &&
            h('p',{role:'alert'},'Your delegation is no longer valid. Ask the organisation officer to reassign this task.'),
        office && h('div',{className:'space-y-3'},
            h('label',null,'Party / project',h('select',{className:field,value:office.id,onChange:e=>choose(e.target.value)},
                offices.map(g=>h('option',{value:g.id,key:g.id},g.partyId+' / '+g.projectId)))),
            h('label',null,'Change reason',h('input',{className:field,value:reason,onChange:e=>setReason(e.target.value)})),
            h('form',{onSubmit:issue,className:'space-y-2'},
                [['userId','Member ID'],['alternateId','Alternate ID (optional)'],['validFrom','Valid from (local)'],['validTo','Valid until (local)'],['approvalRef','Approval reference']].map(([name,label])=>
                    h('label',{key:name,className:'block'},label,h('input',{name,required:name!=='alternateId',type:name.startsWith('valid')?'datetime-local':'text',className:field}))),
                h('label',null,'Action',h('select',{name:'action',className:field},['REVIEW','SUBMIT','FINANCE'].map(a=>h('option',{key:a,value:a},a)))),
                h('label',null,'Review duty',h('select',{name:'duty',className:field},h('option',{value:''},'General'),
                    ['AUTHOR','REVIEWER','ENGINEER','ISSUER','PLANNER','COORDINATOR','VERIFIER','LEAD','EMERGENCY'].map(d=>h('option',{key:d,value:d},d)))),
                h('button',{className:button,type:'submit',disabled:busy},'Issue grant'))),
        rows.grants.map(g=>h('article',{key:g.id,className:'py-3 border-t space-y-1'},
            h('strong',null,[g.userId,g.action,g.status].join(' / ')),
            h('p',null,[g.partyId,g.projectId||g.scope,'Revision '+g.revision].join(' / ')),
            h('p',null,new Date(g.validFrom).toLocaleString()+' to '+new Date(g.validTo).toLocaleString()),
            h('p',null,'Alternate '+(g.alternateId||'none')),
            office && g.projectId===office.projectId && g.userId!==user.id && g.status==='ACTIVE' &&
                h('button',{disabled:busy,className:'underline text-rose-700',onClick:()=>change('/revoke',{grantId:g.id},g.revision)},'Revoke'))),
        h('h3',{className:'font-bold'},'Review tasks'),
        rows.tasks.map(t=>h('article',{key:t.id,className:'space-y-2'},
            h('p',null,[t.evidenceId,t.status,t.status==='HOLD'?'Unassigned':t.grantId,t.signedBy].join(' ')),
            t.status==='PENDING' && rows.grants.some(g=>g.id===t.grantId && g.userId===user.id && g.action==='REVIEW') &&
                h('div',{className:'flex flex-wrap gap-2'},
                    h('a',{href:'/evidence',className:'underline p-2'},'Inspect evidence'),
                    ['APPROVED','REJECTED'].map(status=>h('button',{key:status,disabled:busy,className:button,
                        onClick:()=>decide(t,status)},status==='APPROVED'?'Approve':'Reject'))))),
        h('h3',{className:'font-bold'},'Change history'),
        rows.events.map(e=>h('p',{key:e.id},[new Date(e.at).toLocaleString(),e.grantId,e.kind,e.reason].join(' / '))));
}
