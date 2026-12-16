import {element as h,localSignal,observe,authState} from '../view';
import {backendClient as api} from '../services/api';
import {Register,button,fields,detail,rows,title} from './Registers';

export {grid,input,select,action,file,val};
const grid=(...items)=>h('div',{className:'reg-inputs'},...items);
const input=(name,label,value='',type='text',required=true,other={})=>h('label',{},label,h('input',{name,type,required,defaultValue:value,...other}));
const select=(name,label,choices,optional=false)=>h('label',{},label,h('select',{name,required:!optional},
    optional&&h('option',{value:''},'None'),choices.map(c=>h('option',{key:c.id||c,value:c.id||c},c.label||c))));
const reason=()=>input('reason','Decision reason');
const section=(label,...nodes)=>h('article',{},h('h3',{},label),...nodes);
const val=(data,k)=>data.get(k)?.trim()||undefined;
const amount=(data,k)=>val(data,k)==null?null:Number(val(data,k));
function action(ctx,caption,path,rev,body,...children){
    async function onSubmit(e){
        e.preventDefault();
        if(ctx.busy)return;
        const form=new FormData(e.target);
        try{await ctx.execute(path,{...await body(form),reason:val(form,'reason')},rev)}
        catch(e){ctx.announce(e.message)}
    }
    return h('form',{key:caption,'aria-label':caption,onSubmit},...children,reason(),h('button',{disabled:ctx.busy,type:'submit'},caption));
}
async function file(f){
    if(!f?.name)return;
    if(f.size>524288)throw Error('Select a file up to 512 KiB.');
    const bytes=new Uint8Array(await f.arrayBuffer());
    let raw='';
    for(let i=0;i<bytes.length;i+=8192)raw+=String.fromCharCode(...bytes.subarray(i,i+8192));
    return {name:f.name,content:btoa(raw)};
}
function Upload({ctx,award,prev}){
    return action(ctx,'Receive source','version',prev?.revision||1,async f=>({
        awardId:award.id,previousId:prev?.id,kind:val(f,'kind'),start:val(f,'start'),end:val(f,'end'),file:await file(f.get('file')),drawing:await file(f.get('drawing'))
    }),h('p',{},'UTF-8 English text · 512 KiB · form feed separates pages. Other formats and scans require manual review.'),
    grid(select('kind','Document type',prev?['AMENDMENT','DRAWING']:['AGREEMENT']),
        input('start','Effective from',prev?.start,'date'),input('end','Effective through',prev?.end,'date'),
        input('file','Original agreement','','file'),input('drawing','Drawing (optional)','','file',false)));
}
const clauseFields='title kind proposed unit rate tolerance method correction uncertainty status';
function Viewer({ctx,record}){
    const [data,set]=localSignal(null),[zoom,scale]=localSignal(100),[index,choose]=localSignal(0);
    const params={projectId:ctx.g.projectId,id:record.id};
    observe(()=>{
        let open=true;
        api.get('/v1/terms/detail',{params}).then(r=>{if(open)set(r.data.data)}).catch(e=>{if(open)ctx.announce(e.message)});
        return ()=>{open=false};
    },[record.id,record.revision]);
    async function download(drawing){
        try{
            const r=await api.get('/v1/terms/original',{params:{...params,drawing},responseType:'blob'});
            const a=document.createElement('a');a.href=URL.createObjectURL(r.data);a.download=(drawing?'drawing-':'agreement-')+record.edition+'.bin';
            a.click();setTimeout(()=>URL.revokeObjectURL(a.href),5000);
        }catch{ctx.announce('Original unavailable. Check permission and source integrity.')}
    }
    if(!data||data.source.revision!==record.revision)return h('p',{},'Opening source…');
    const {source:t,clauses,prior,decisions,impacts,holds,pending}=data;
    const c=clauses[index],text=t.mapping;
    const reviewer=ctx.g.duty==='REVIEWER'&&t.status==='DRAFT_CLAUSES';
    return h('article',{},fields(t,'kind start end digest drawingDigest parser outcome'),
        button('Download original',()=>download(false)),t.drawingId&&button('Download drawing',()=>download(true)),
        t.status==='MANUAL_REVIEW'&&h('p',{role:'status'},'No supported clause was found. Supply the source page or send for manual review.'),
        t.status==='FAILED'&&h('p',{role:'alert'},'Processing unavailable. Retry classification.'),
        ctx.g.duty==='AUTHOR'&&['RECEIVED','FAILED'].includes(t.status)&&action(ctx,'Classify','classify',t.revision,()=>({id:t.id})),
        text&&h('section',{},title('Original wording'),button('Zoom in',()=>scale(Math.min(200,zoom+25))),button('Zoom out',()=>scale(Math.max(75,zoom-25))),
            h('span',{},zoom+'%'),clauses.map((item,i)=>button('Page '+item.page+' · '+item.title,()=>choose(i))),
            h('pre',{tabIndex:0,style:{fontSize:zoom+'%'}},c?[text.slice(0,c.start),h('mark',{},text.slice(c.start,c.end)),text.slice(c.end)]:text)),
        c&&section('Proposed clause',fields(c,clauseFields+' page start end'),c.kind==='BOQ'&&c.tolerance==null&&h('p',{role:'alert'},'Unknown tolerance. Obtain a sourced amendment.'),
            reviewer&&action(ctx,'Record clause decision','annotate',t.revision,f=>({id:t.id,clauseId:c.id,decision:val(f,'decision'),correction:val(f,'correction'),evidence:val(f,'evidence')}),
                grid(select('decision','Review',['ACCEPT','CORRECT','RETURN','REJECT']),input('correction','Correction','','text',false),input('evidence','Supporting quote','','text',false)))),
        rows('Previous clauses',prior,clauseFields),rows('Recorded decisions',decisions,'decision reviewerId edition createdAt reason'),
        title('Impact review'),h('p',{},'Pending integration · '+pending.join(' · ')),
        impacts.length?impacts.map(i=>fields(i,'kind target orderId owner revision')):h('p',{},'No linked decisions affected.'),
        rows('Reconfirmation',holds,'kind target owner confirmedBy reason'),
        reviewer&&action(ctx,'Confirm review','confirm',t.revision,f=>({id:t.id,impactDigest:data.impactDigest,decision:val(f,'decision')}),
            select('decision','Independent decision',['APPROVE','RETURN','REJECT'])));
}
function Terms(ctx){
    const {awards,sources}=ctx.data,[chosen,pick]=localSignal(new URLSearchParams(location.search).get('source'));
    return h('section',{},title('Source register'),h('p',{},'Received → Classified → Draft clauses → Approved → Superseded'),
        !awards.length&&h('p',{},'A current confirmed award is required to upload.'),
        ctx.g.duty==='AUTHOR'&&awards.map(a=>{
            const prev=sources.find(t=>t.awardId===a.id);
            return detail('Upload · '+a.reference,h(Upload,{ctx,award:a,prev,key:a.id+prev?.id}));
        }),
        title('Review queue and history'),sources.slice().sort((a,b)=>Number(b.id===chosen)-Number(a.id===chosen)).map(t=>h('article',{key:t.id,'data-source':t.id},
            h('h3',{},(awards.find(a=>a.id===t.awardId)?.reference||t.awardId)+' · v'+t.edition+' · '+t.status),
            fields(t,'candidates active outcome revision'),
            button(chosen===t.id?'Close source':'Open source',()=>pick(chosen===t.id?null:t.id)),
            chosen===t.id&&h(Viewer,{key:t.id,record:t,ctx}))));
}

const format=n=>n.toLocaleString('en-IN',{maximumFractionDigits:4,minimumFractionDigits:2});
function draft(ctx,t){
    const d=ctx.data,prev=d.orders.find(w=>w.awardId===t.awardId);
    return detail((prev?'Revise':'Draft')+' · '+t.reference,fields(t,'scope currency amount edition digest'),
        action(ctx,'Save order draft','draft',prev?.revision||1,f=>{
            const segment=d.segments.find(s=>s.id===f.get('segmentId'));
            return {awardId:t.awardId,vendorId:t.vendorId,packageId:t.packageId,sourceId:t.id,previousId:prev?.id,scope:t.scope,currency:t.currency,
                code:val(f,'code'),pricing:f.get('pricing'),segmentId:segment.id,mapRevision:segment.revision,assignmentId:val(f,'assignmentId'),start:f.get('start'),end:f.get('end')};
        },grid(input('code','Order reference',prev?.code),select('pricing','Pricing',['MEASURED','TIME','LUMP_SUM']),
            select('segmentId','Approved segment',d.segments.filter(s=>s.status==='APPROVED').map(s=>({id:s.id,label:s.name+' · '+s.start+'–'+s.end+' m · revision '+s.revision}))),
            select('assignmentId','Link assignment',d.assignments.filter(a=>a.vendorId===t.vendorId).map(a=>({id:a.id,label:a.assignmentCode})),true),
            input('start','Start',t.start,'date'),input('end','End',t.end,'date'))));
}
function Editor({ctx,w,plan}){
    const [count,resize]=localSignal(1),[total,show]=localSignal(0);
    const clauses=ctx.data.clauses.filter(c=>c.sourceId===w.sourceId),items=clauses.filter(c=>c.kind==='BOQ');
    const stages=ctx.data.stages.filter(s=>s.packageId===w.packageId).map(s=>({id:s.id,label:s.activity+' · '+s.measure}));
    const indexes=Array.from({length:count},(_,i)=>i+1);
    function estimate(e){
        const form=new FormData(e.target.form);
        show(indexes.reduce((sum,i)=>sum+Number(form.get('quantity'+i))*Number(form.get('rate'+i)),0));
    }
    const controls=indexes.map(i=>{
        const entry=(name,label,type='text',required=true)=>input(name+i,label,'',type,required,type==='number'?{step:'any',min:0,onChange:estimate}:{});
        const pick=(k,label,options)=>select(k+i,label,options);
        return section((plan?'Stage ':'Line ')+i,grid(...(plan?[
            entry('activity','Activity'),entry('views','Views · comma separated'),pick('check','Check',['DENSITY','NA']),
            entry('method','Test method','text',false),entry('minimum','Minimum','number',false),entry('maximum','Maximum','number',false),entry('unit','Test unit','text',false),
            entry('sampling','Sample / lot / layer','text',false),entry('lab','Test issuer','text',false),entry('witness','Witness role','text',false),
            pick('engineerId','Engineer',ctx.data.engineers.map(e=>({id:e.userId,label:e.name}))),pick('conceal','Concealment point',['YES','NO']),
            entry('correction','Correction procedure'),entry('notApplicable','Why not applicable','text',false),
            i>1&&h('p',{},'After stage '+(i-1))
        ]:[entry('ref','Line reference'),pick('clauseId','Source',items.map(c=>({id:c.id,label:c.title}))),entry('description','Scope description'),
            pick('unit','Unit',['m','m2','m3','lot','hour']),entry('quantity','Quantity','number'),entry('rate','Rate · '+w.currency,'number'),
            entry('tolerance','Tolerance','number'),pick('method','Measurement',['LENGTH','AREA','VOLUME','FIXED','HOURS'])]),
            pick('milestoneId','Milestone',stages)));
    });
    return action(ctx,plan?'Submit quality plan':'Save BOQ',plan?'plan':'boq',w.revision,f=>{
        const values=indexes.map(i=>{
            const v=k=>val(f,k+i),n=k=>amount(f,k+i);
            return plan?{sequence:i,activity:v('activity'),views:v('views'),check:v('check'),engineerId:v('engineerId'),conceal:v('conceal')==='YES',
                correction:v('correction'),milestoneId:v('milestoneId'),predecessor:i>1?i-1:null,method:v('method'),minimum:n('minimum'),maximum:n('maximum'),
                unit:v('unit'),sampling:v('sampling'),lab:v('lab'),witness:v('witness'),notApplicable:v('notApplicable')}:
                {ref:v('ref'),clauseId:v('clauseId'),description:v('description'),quantity:v('quantity'),unit:v('unit'),rate:v('rate'),currency:w.currency,
                    tolerance:v('tolerance'),method:v('method'),milestoneId:v('milestoneId')};
        });
        return plan?{id:w.id,stages:values}:{id:w.id,lines:values};
    },rows('Approved terms',clauses,clauseFields),plan&&h('p',{},'Include BEFORE,DURING,AFTER and OPEN_TRENCH before concealment. Specify test conditions or justify non-applicability.'),
    controls,button(plan?'Add stage':'Add line',()=>resize(count+1)),button('Remove last',()=>resize(count-1),count===1),
    !plan&&h('output',{'aria-live':'polite'},'Estimated gross · '+w.currency+' '+format(total)));
}
function Order({ctx,w}){
    const d=ctx.data,role=authState().user.role==='VENDOR'?'VENDOR':ctx.g.duty;
    const segment=d.segments.find(s=>s.id===w.segmentId);
    const items=(k,id=w.id)=>d[k].filter(v=>v.orderId===id);
    const older=d.orders.filter(o=>o.awardId===w.awardId&&o.edition<w.edition);
    const last=older[0];
    const holds=d.holds.filter(h=>!h.confirmedBy&&older.some(o=>o.id===h.orderId)&&h.owner===role);
    const lineKeys='ref description unit quantity rate currency method tolerance amount clauseId milestoneId';
    const planKeys='sequence activity predecessor views check method minimum maximum unit sampling lab witness engineerId conceal correction milestoneId notApplicable';
    function decide(path,caption,choices,confirm=false){
        return action(ctx,caption,path,w.revision,f=>({id:w.id,decision:val(f,'decision'),holdIds:f.getAll('hold')}),
            select('decision','Action',choices),confirm&&holds.map(hd=>h('label',{key:hd.id},'Reconfirm '+hd.kind+' · '+hd.target,h('input',{type:'checkbox',name:'hold',value:hd.id}))));
    }
    return h('article',{'data-order':w.id},
        h('h3',{},w.code+' · v'+w.edition+' · '+w.status+' · '+w.currency+' '+format(w.total)),
        d.changes?.some(c=>c.orderId===w.id)&&rows('Scope decisions',items('changes'),'revision state extra'),
        segment&&h('p',{},segment.name+' · '+segment.start+'–'+segment.end+' m · '+segment.status),
        fields(w,'scope activity pricing start end mapRevision revision'),
        detail('Order references',fields(w,'id sourceId segmentId awardId packageId buyerId vendorId issuerId previousId createdAt'),rows('Linked work',items('links'),'assignmentId')),
        rows('BOQ',items('lines'),lineKeys),rows('Inspection plan',items('plans'),planKeys),
        last&&detail('Compare previous revision',fields(last,'edition status sourceId segmentId mapRevision start end pricing total'),
            rows('Previous BOQ',items('lines',last.id),lineKeys),rows('Previous plan',items('plans',last.id),planKeys)),
        rows('Engineer decisions',items('approvals'),'decision engineerId reason createdAt digest'),
        rows('Milestone links',items('milestones'),'milestoneId approvalId'),
        rows('Response history',items('replies'),'decision actorId reason edition createdAt'),
        rows('Impact holds',items('holds'),'owner kind target confirmedBy reason'),
        role==='AUTHOR'&&['DRAFT','PRICED'].includes(w.status)&&h(Editor,{ctx,w,key:w.status,plan:w.status==='PRICED'}),
        role==='ENGINEER'&&w.status==='REVIEW'&&decide('approve','Sign plan',['APPROVE','RETURN','REJECT'],true),
        role==='ISSUER'&&w.status==='APPROVED'&&decide('issue','Issue order',['ISSUE'],true),
        role==='ISSUER'&&w.status==='CLARIFICATION'&&decide('answer','Answer clarification',['ANSWER']),
        role==='VENDOR'&&w.status==='ISSUED'&&decide('respond','Record response',['ACCEPT','CLARIFY'],true),
        w.status==='ACCEPTED'&&['ENGINEER','VENDOR'].includes(role)&&decide('field','Review concealment',['CONCEAL',role==='ENGINEER'?'CORRECT':'RESUBMIT']));
}
function Orders(ctx){
    const order=new URLSearchParams(location.search).get('order');
    return h('section',{},title('Order revisions'),h('p',{},ctx.data.blocked),
        ctx.g.duty==='AUTHOR'&&ctx.data.sources.map(t=>draft(ctx,t)),
        !ctx.data.orders.length&&h('p',{},'No orders in this scope.'),
        ctx.data.orders.slice().sort((a,b)=>Number(b.id===order)-Number(a.id===order)).map(w=>h(Order,{ctx,w,key:w.id})));
}
export const TermsPage=()=>h(Register,{name:'terms',caption:'Agreement review',page:Terms});
export const OrdersPage=()=>h(Register,{name:'orders',caption:'Work orders',page:Orders});
