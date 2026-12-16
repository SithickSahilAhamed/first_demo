import {element as h,authState,observe,localSignal,reference} from '../view';
import {grid,input,select,val} from './ReviewedWork';
import {button} from './Registers';

async function store(key,value){
    const db=await new Promise((resolve,reject)=>{
        const open=indexedDB.open('InfraPulse.capture',1);
        open.onupgradeneeded=()=>open.result.createObjectStore('packets');
        open.onsuccess=()=>resolve(open.result);
        open.onerror=()=>reject(open.error);
    });
    return new Promise((resolve,reject)=>{
        const tx=db.transaction('packets',value===undefined?'readonly':'readwrite'),s=tx.objectStore('packets');
        const q=value===null?s.delete(key):value===undefined?s.get(key):s.put(value,key);
        tx.oncomplete=()=>{db.close();resolve(q.result)};
        tx.onabort=()=>{db.close();reject(tx.error)};
    });
}
async function derive(password,id){
    const bytes=new TextEncoder();
    if((password||'').length<12)throw Error('Use a separate passphrase of at least 12 characters.');
    const k=await crypto.subtle.importKey('raw',bytes.encode(password),'PBKDF2',false,['deriveKey']);
    return crypto.subtle.deriveKey({name:'PBKDF2',salt:bytes.encode(id),iterations:250000,hash:'SHA-256'},k,
        {name:'AES-GCM',length:256},false,['decrypt','encrypt']);
}
async function encode(file){
    if(!file?.size||file.size>6291456)throw Error('Select a JPEG or PNG up to 6 MiB.');
    const b=new Uint8Array(await file.arrayBuffer());let raw='';
    for(let i=0;i<b.length;i+=8192)raw+=String.fromCharCode(...b.subarray(i,i+8192));
    return {image:btoa(raw),digest:Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',b)),v=>v.toString(16).padStart(2,'0')).join('')};
}
async function locate(){
    return new Promise(resolve=>{
        if(!navigator.geolocation)return resolve({});
        navigator.geolocation.getCurrentPosition(p=>resolve({lat:p.coords.latitude,lon:p.coords.longitude,accuracy:p.coords.accuracy,
            age:(Date.now()-p.timestamp)/1000}),()=>resolve({}),{enableHighAccuracy:true,timeout:5000,maximumAge:0});
    });
}
export function Capture({ctx,j,ticket}){
    const [note,tell]=localSignal(''),[working,set]=localSignal(false);
    const camera=reference(null),stream=reference(null),motion=reference(null);
    const [frame,preview]=localSignal(null);
    function stop(){
        stream.current?.getTracks().forEach(track=>track.stop());
        stream.current=null;
    }
    observe(()=>{
        if('serviceWorker' in navigator)navigator.serviceWorker.register('/field/worker.js',{scope:'/field/'}).catch(()=>tell('Offline reader unavailable. Keep this tab open.'));
        return ()=>stop();
    },[]);
    async function openCamera(){
        try{
            stop();preview(null);
            const video=await navigator.mediaDevices.getUserMedia({video:{facingMode:{ideal:'environment'}},audio:false});
            stream.current=video;camera.current.srcObject=video;await camera.current.play();
            tell('Frame the prescribed view and capture it.');
        }catch{stop();tell('Camera unavailable. Supplementary files remain available.')}
    }
    async function take(){
        const v=camera.current;
        if(!v?.videoWidth||!stream.current){tell('Open the camera first.');return}
        const c=document.createElement('canvas');c.width=v.videoWidth;c.height=v.videoHeight;
        c.getContext('2d').drawImage(v,0,0);
        const file=await new Promise(resolve=>c.toBlob(resolve,'image/jpeg',0.9));
        if(!file){tell('Capture failed. Retry.');return}
        preview(new File([file],'live.jpg',{type:'image/jpeg'}));stop();tell('Live frame ready. Check the selected view before submission.');
    }
    async function readMotion(){
        try{
            if(typeof DeviceMotionEvent==='undefined'||DeviceMotionEvent.requestPermission&&await DeviceMotionEvent.requestPermission()!=='granted')throw Error();
            window.addEventListener('devicemotion',ev=>{motion.current=ev.rotationRate?.alpha??null;tell(motion.current==null?'Motion unavailable.':'Rotation reading available.')},{once:true});
        }catch{tell('Motion unavailable.')}
    }
    const prefix=authState().user.id+'/'+j.id+'/'+ticket.id+'/';
    observe(()=>{
        let alive=true;
        Promise.all(j.due.map(async view=>(await store(prefix+view))?view:null)).then(views=>{
            if(alive&&views.some(Boolean))tell('Encrypted drafts on this device · '+views.filter(Boolean).join(', '));
        }).catch(()=>tell('Local draft storage unavailable.'));
        return ()=>{alive=false};
    },[prefix]);
    async function save(ev){
        ev.preventDefault();set(true);
        try{
            const f=new FormData(ev.target),view=val(f,'view'),key=prefix+view,mode=ev.submitter.value;
            let payload;
            if(mode==='sync'){
                const entry=await store(key);if(!entry)throw Error('No draft on this device for this view.');
                const k=await derive(val(f,'passphrase'),key);
                const raw=await crypto.subtle.decrypt({name:'AES-GCM',iv:entry.iv},k,entry.data);
                payload=JSON.parse(new TextDecoder().decode(raw));
                if(payload.body.id!==j.id||payload.body.ticket!==ticket.id||payload.body.view!==view)throw Error('Choose the original task and view.');
                const newer=j.entries.filter(e=>e.revision>payload.revision);
                const receipt=newer.find(e=>e.kind==='PHOTO'&&e.details?.digest===payload.body.digest);
                if(receipt){
                    await store(key,null);
                    tell('Receipt already saved for revision '+receipt.revision+'.');
                    return;
                }
                if(payload.revision!==j.revision){
                    if(!newer.length||newer.some(e=>e.kind!=='PHOTO'||e.reference===view))throw Error('Assignment changed. Keep the original and request review.');
                    payload.revision=j.revision;
                }
            }else{
                const file=frame||f.get('photo');
                payload={revision:j.revision,operation:crypto.randomUUID(),body:{id:j.id,ticket:ticket.id,view,live:Boolean(frame),motion:motion.current??undefined,
                    captured:new Date(file.lastModified||Date.now()).toISOString(),orientation:screen.orientation?.angle,
                    reason:val(f,'reason')||'Supplementary capture for site review',...await encode(file),...await locate()}};
                if(mode==='draft'){
                    if(await store(key))throw Error('A draft already exists. Sync that view before saving a replacement.');
                    const k=await derive(val(f,'passphrase'),key),iv=crypto.getRandomValues(new Uint8Array(12));
                    const data=await crypto.subtle.encrypt({name:'AES-GCM',iv},k,new TextEncoder().encode(JSON.stringify(payload)));
                    await store(key,{iv,data});preview(null);tell('Encrypted draft saved. Submit online to receive a server receipt.');return;
                }
            }
            if(!navigator.onLine)throw Error('Reconnect before verification.');
            const result=await ctx.execute('capture',payload.body,payload.revision,payload.operation);
            if(result&&mode==='sync'){await store(key,null);tell('Receipt saved. Reload to check outstanding views.');}
        }catch(e){tell(e.name==='OperationError'?'Draft could not be unlocked.':e.message)}
        finally{set(false)}
    }
    return h('form',{onSubmit:save,'aria-label':'Evidence capture'},
        h('p',{},'Select the requested view. Device files require independent review. Location and orientation may be unavailable.'),
        h('p',{},'Overview for context, detail for the work, and a scale for size. Keep the open trench visible before concealment. A gallery file is supplementary.'),
        h('a',{href:'/field/drafts.html',target:'_blank',rel:'noopener'},'Open encrypted draft reader before going offline'),
        h('video',{ref:camera,playsInline:true,muted:true,'aria-label':'Camera preview',className:'max-w-full'}),
        button('Open camera',openCamera),button('Capture frame',take),button('Read motion if available',readMotion),
        frame&&button('Discard frame',()=>preview(null)),
        grid(select('view','Required view',j.due),input('photo','Camera or file','','file',false,{accept:'image/jpeg,image/png',capture:'environment'}),
            input('reason','Capture note','','text',false),input('passphrase','Draft passphrase','','password',false,{autoComplete:'new-password'})),
        [['send','Submit evidence'],['draft','Save encrypted draft'],['sync','Sync saved view']].map(([value,label])=>h('button',{type:'submit',key:value,value,disabled:ctx.busy||working},label)),
        h('p',{role:'status'},working?'Processing…':note));
}
