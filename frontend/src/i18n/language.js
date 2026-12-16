import {signal} from '@angular/core';
import {messages} from './messages';

export const languages=Object.freeze({en:'English',hi:'हिन्दी',ta:'தமிழ்'});
const key='infrapulse.language';
const allowed=code=>Object.hasOwn(languages,code);
function preferred(){
    try{const code=localStorage.getItem(key);if(allowed(code))return code}catch{}
    return 'en';
}
const current=signal(preferred());
export const language=current.asReadonly();
if(typeof document!=='undefined')document.documentElement.lang=language();

export function setLanguage(code){
    if(!allowed(code))return;
    current.set(code);
    if(typeof document!=='undefined')document.documentElement.lang=code;
    try{localStorage.setItem(key,code)}catch{}
}

// Exact UI phrases only. Preserve unknown strings, IDs, API values and whitespace.
export function uiText(text,code=language()){
    if(code==='en'||typeof text!=='string'||!text)return text;
    const lookup=word=>{
        const name=/^[A-Z_ ]+$/.test(word)?word[0]?.toUpperCase()+word.slice(1).toLowerCase().replaceAll('_',' '):word;
        return (messages.get(word)||messages.get(name))?.[code==='hi'?0:1];
    };
    const word=text.trim();
    const label=lookup(word);
    if(label)return text.replace(word,()=>label);
    if(word.includes(' · '))return text.split(' · ').map(part=>uiText(part,code)).join(' · ');
    if(word.endsWith(' (optional)'))return uiText(word.slice(0,-11),code)+' '+lookup('(optional)');
    const count=word.match(/^(.+) (\(\d+\))$/);
    if(count && lookup(count[1]))return lookup(count[1])+' '+count[2];
    const number=word.match(/^(\d+) (.+)$/);
    if(number && lookup(number[2]))return number[1]+' '+lookup(number[2]);
    return text;
}
