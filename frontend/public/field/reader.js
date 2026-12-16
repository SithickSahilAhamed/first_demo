// The offline reader runs outside Angular and must work without the app bundle.
let locale='en';
try{
    const preference=localStorage.getItem('infrapulse.language');
    if(preference==='hi'||preference==='ta')locale=preference;
}catch{}
document.documentElement.lang=locale;
const text=(en,hi,ta)=>locale==='hi'?hi:locale==='ta'?ta:en;
document.title='InfraPulse | '+text('Field drafts','स्थल के मसौदे','கள வரைவுகள்');
document.querySelector('h1').textContent=text('Encrypted field drafts','सुरक्षित स्थल मसौदे','மறையாக்கப்பட்ட கள வரைவுகள்');
document.querySelector('h1+p').textContent=text(
    'Use your draft passphrase to view images on this device. Return to the assignment after reconnecting to submit each view.',
    'इस उपकरण पर फ़ोटो देखने के लिए मसौदे का पासफ़्रेज़ डालें। इंटरनेट मिलने पर हर फ़ोटो भेजने के लिए काम पर लौटें।',
    'இந்தச் சாதனத்தில் படங்களைக் காண வரைவு கடவுத்தொடரை உள்ளிடவும். இணையம் கிடைத்ததும் படங்களை அனுப்பப் பணிக்குத் திரும்பவும்.');
document.querySelector('form label').firstChild.nodeValue=text('Draft passphrase','मसौदे का पासफ़्रेज़','வரைவு கடவுத்தொடர்')+' ';
document.querySelector('form button').textContent=text('Unlock drafts','मसौदे खोलें','வரைவுகளைத் திற');
document.querySelector('#lock').textContent=text('Lock','लॉक करें','பூட்டு');
document.querySelector('a').textContent=text('Back to delivery','कार्य पर लौटें','பணிக்குத் திரும்பு');
const statusLine=document.querySelector('[role=status]'),panel=document.querySelector('section'),input=document.querySelector('input');
let version=0;
function lock(){version++;input.value='';panel.replaceChildren();statusLine.textContent=text('Locked.','लॉक किया गया।','பூட்டப்பட்டது.')}
document.querySelector('#lock').onclick=lock;
window.addEventListener('pagehide',lock);
document.addEventListener('visibilitychange',()=>{if(document.hidden)lock()});
document.querySelector('form').onsubmit=async event=>{
    event.preventDefault();
    const password=input.value;
    lock();const run=version;
    statusLine.textContent=text('Checking local drafts…','स्थानीय मसौदे जाँचे जा रहे हैं…','சாதன வரைவுகள் சரிபார்க்கப்படுகின்றன…');
    try{
        const result=r=>new Promise((ok,no)=>{r.onsuccess=()=>ok(r.result);r.onerror=()=>no(r.error)});
        const req=indexedDB.open('InfraPulse.capture',1);
        req.onupgradeneeded=()=>req.result.createObjectStore('packets');
        const db=await result(req);
        const keys=await result(db.transaction('packets').objectStore('packets').getAllKeys());
        const enc=new TextEncoder(),master=await crypto.subtle.importKey('raw',enc.encode(password),'PBKDF2',false,['deriveKey']);
        let total=0;
        for(const key of keys){
            if(run!==version)break;
            const row=await result(db.transaction('packets').objectStore('packets').get(key));
            try{
                const secret=await crypto.subtle.deriveKey({name:'PBKDF2',salt:enc.encode(key),iterations:250000,hash:'SHA-256'},master,{name:'AES-GCM',length:256},false,['decrypt']);
                const clear=await crypto.subtle.decrypt({name:'AES-GCM',iv:row.iv},secret,row.data);
                const {body}=JSON.parse(new TextDecoder().decode(clear));
                if(run!==version)break;
                const label=document.createElement('p'),image=document.createElement('img');
                label.textContent=body.view+' · '+body.captured+text(' · awaiting receipt',' · रसीद की प्रतीक्षा',' · ரசீதுக்காகக் காத்திருக்கிறது');
                image.alt=body.view;image.src='data:image/'+(body.image.startsWith('iVBOR')?'png':'jpeg')+';base64,'+body.image;
                panel.append(label,image);total++;
            }catch{}
        }
        db.close();
        if(run===version)statusLine.textContent=total?total+text(' unlocked',' खुले',' திறக்கப்பட்டன'):text('No matching drafts.','कोई मसौदा नहीं मिला।','பொருந்தும் வரைவுகள் இல்லை.');
    }catch{if(run===version)statusLine.textContent=text('Draft storage unavailable.','मसौदे का संग्रह उपलब्ध नहीं है।','வரைவு சேமிப்பு கிடைக்கவில்லை.')}
};
