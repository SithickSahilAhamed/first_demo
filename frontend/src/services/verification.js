import {uiText} from '../i18n/language';
// Keep the proof in this request only. A rotated session requires a fresh challenge.
function challenge(grants) {
    return new Promise((resolve,reject)=>{
        const dialog=document.createElement('dialog');
        dialog.className='m-auto p-5 rounded-xl w-80 max-w-full shadow-xl';
        dialog.innerHTML='<form method="dialog" class="space-y-4"><h2 class="font-semibold">Verify this decision</h2><label>Delegation<select required class="w-full p-2 border"></select></label><label>Verification code<input autocomplete="one-time-code" type="password" required class="w-full border p-2"></label><div class="flex justify-between"><button formnovalidate value="cancel">Cancel</button><button class="bg-blue-700 text-white rounded p-2" value="verify">Verify</button></div></form>';
        for(const el of dialog.querySelectorAll('h2,label,button')){
            const text=el.firstChild;
            if(text?.nodeType===Node.TEXT_NODE)text.nodeValue=uiText(text.nodeValue);
        }
        const select=dialog.querySelector('select');
        for(const g of grants) select.add(new Option([g.partyId,g.projectId,g.action].join(' / '),g.id));
        dialog.onclose=()=>{
            const factor=dialog.querySelector('input').value;
            if(dialog.returnValue==='verify')resolve({grantId:select.value,factor});
            else reject(new Error('Verification cancelled'));
            dialog.remove();
        };
        document.body.append(dialog);
        dialog.showModal();
    });
}

export async function proofHeaders(send,method,url,body,options) {
    const [me,scope]=await Promise.all([send('GET','/auth/me'),send('GET','/v1/delegations')]);
    const {grants,tasks}=scope.data.data;
    const now=Date.now();
    let mine=grants.filter(g=>g.userId===me.data.data.id && g.status==='ACTIVE' &&
        Date.parse(g.validFrom)<=now && now<Date.parse(g.validTo));
    const id=url.match(/\/evidence\/([^/]+)\/review/)?.[1];
    const task=tasks.find(t=>t.evidenceId===id && t.status==='PENDING');
    if(options.grantId)mine=mine.filter(g=>g.id===options.grantId);
    if(id) mine=mine.filter(g=>g.id===task?.grantId);
    if(!mine.length) throw new Error('Your delegation is no longer valid. Ask the organisation officer to reassign this task.');
    const {grantId,factor}=await challenge(mine);
    const revision=options.revision||task?.revision||1;
    const operationId=options.operationId||crypto.randomUUID();
    const params=new URLSearchParams(Object.entries(options.params||{}).filter(([,v])=>v!=null));
    const path='/api'+url+(params.size?'?'+params:'');
    const hash=await crypto.subtle.digest('SHA-256',new TextEncoder().encode(body==null?'':JSON.stringify(body)));
    const digest=Array.from(new Uint8Array(hash),x=>x.toString(16).padStart(2,'0')).join('');
    const res=await send('POST','/v1/delegations/step-up',{method,path,grantId,factor,revision,operationId,digest});
    return {'X-Proof':res.data.data.proof,'X-Grant-Id':grantId,'X-Revision':String(revision),'X-Operation-Id':operationId};
}
