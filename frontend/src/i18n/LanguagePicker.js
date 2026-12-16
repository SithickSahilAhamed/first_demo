import {element as h} from '../view';
import {language,languages,setLanguage} from './language';


export function LanguagePicker(){
    return h('label',{className:'ip-language'},
        h('svg',{width:16,height:16,viewBox:'0 0 24 24',fill:'none',stroke:'currentColor','stroke-width':1.7,'aria-hidden':'true'},
            h('circle',{cx:12,cy:12,r:10}),h('ellipse',{cx:12,cy:12,rx:4,ry:10}),h('path',{d:'M2 12h20'})),
        h('select',{value:language(),'aria-label':'Language',onChange:e=>setLanguage(e.target.value)},
            Object.entries(languages).map(([code,name])=>h('option',{key:code,value:code,lang:code},name))));
}
