import {uiText} from './i18n/language';
import {signal,untracked} from '@angular/core';

// Render the converted element expressions through Angular's renderer. Component
// state and teardown are scoped by parent, position and explicit list key.
let active, context;
export const authState=()=>context.auth;
export const themeState=()=>context.theme;
export function scoped(scope,fn,ctx=context){
 const prev=active,old=context;
 active=scope; context=ctx; scope.cursor=0;
 try{return fn()} finally{active=prev;context=old}
}
function slot(init){
 const i=active.cursor++;
 return active.slots[i]??=init();
}
export function localSignal(initial){
 const cell=slot(()=>{
  const value=signal(typeof initial==='function'?untracked(initial):initial);
  return {value,set:next=>typeof next==='function'?value.update(next):value.set(next)};
 });
 return [cell.value(),cell.set];
}
export const reference=initial=>slot(()=>({current:initial}));
const changed=(a,b)=>!a||!b||a.length!==b.length||b.some((x,i)=>!Object.is(x,a[i]));
export function derive(fn,deps){
 const cell=slot(()=>({}));
 if(changed(cell.deps,deps)){cell.deps=deps;cell.value=fn()}
 return cell.value;
}
export const stable=(fn,deps)=>derive(()=>fn,deps);
export function observe(fn,deps){
 const cell=slot(()=>({}));
 if(!changed(cell.deps,deps))return;
 const owner=active;
 cell.deps=deps;
 const id=cell.run=Symbol();
 queueMicrotask(()=>{
  if(owner.dead||cell.run!==id)return;
  cell.cleanup?.();
  const result=fn();cell.cleanup=typeof result==='function'?result:null;
 });
}
export function dispose(scope){
 scope.dead=true;
 for(const c of scope.slots)c.cleanup?.();
}
export const Fragment=Symbol();
export function element(type,props,...children){
 const p={...props};
 if(children.length)p.children=children.length===1?children[0]:children;
 if(type==='table'){
  const label=p['aria-label']||'Data table. Use left and right arrow keys to scroll.';
  return {type:'div',props:{className:'data-region',role:'region',tabIndex:0,'aria-label':label,key:p.key,children:{type,props:p}}};
 }
 return {type,props:p};
}
const units=new Set(['opacity','flex','flexGrow','flexShrink','order','zIndex','lineHeight','fontWeight','strokeWidth','strokeOpacity','fillOpacity','scale','zoom','gridColumn','gridRow','aspectRatio']);
const events={onDoubleClick:'dblclick',onMouseEnter:'mouseenter',onMouseLeave:'mouseleave'};
function setRef(ref,value){if(typeof ref==='function')ref(value);else if(ref)ref.current=value}
function attributes(r,n,props){
 const el=n.el,prev=n.props||{};
 for(const key of new Set([...Object.keys(prev),...Object.keys(props)])){
  const val=props[key],old=prev[key];
  if(key==='key'||key==='children'||key==='ref'||Object.is(old,val))continue;
  if(key.startsWith('on')&&key[2]===key[2]?.toUpperCase()){
   if(!n.events[key]){
    const name=key==='onChange'&&(el.tagName==='TEXTAREA'||el.tagName==='INPUT'&&!['file','radio','checkbox'].includes(el.type))?'input':events[key]||key.slice(2).toLowerCase();
    n.events[key]=r.listen(el,name,e=>n.props[key]?.(e));
   }
  }else if(key==='style'){
   for(const k of Object.keys({...old,...val})){
    let v=val?.[k]??'';
    if(typeof v==='number'&&v!==0&&!units.has(k))v+='px';
    if(k.startsWith('--'))el.style.setProperty(k,v);else el.style[k]=v;
   }
  }else if(key==='dangerouslySetInnerHTML'){
   r.setProperty(el,'innerHTML',val?.__html||'');
  }else if(['value','checked','selected','muted','defaultValue','defaultChecked'].includes(key)){
   if(val!=null&&(el[key]!==val||(key==='value'&&el.tagName==='OPTION'&&!el.hasAttribute('value'))))r.setProperty(el,key,val);
  }else{
   const attr=({className:'class',htmlFor:'for',tabIndex:'tabindex',autoFocus:'autofocus'})[key]||(
     n.svg&&!['viewBox','preserveAspectRatio','gradientUnits','gradientTransform','patternUnits','markerHeight','markerWidth','refX','refY','pathLength'].includes(key)?key.replace(/[A-Z]/g,c=>'-'+c.toLowerCase()):key);
   const bool=typeof val==='boolean'&&!attr.startsWith('aria-')&&!attr.startsWith('data-')&&!['draggable','spellCheck'].includes(attr);
   if(val==null||(bool&&!val))r.removeAttribute(el,attr);
   else r.setAttribute(el,attr,bool?'':String(val));
  }
 }
 if(prev.ref!==props.ref){setRef(prev.ref,null);setRef(props.ref,el)}
 n.props=props;
}
const componentIds=new WeakMap();
let nextId=0;
function componentId(type){
 if(typeof type!=='function')return type;
 if(!componentIds.has(type))componentIds.set(type,'view'+(++nextId));
 return componentIds.get(type);
}
export class AngularTree{
 constructor(renderer,root){this.r=renderer;this.root=root;this.group={};this.nodes=new Map()}
 render(value,ctx){
  this.next=new Map();
  scoped({slots:[]},()=>this.children(this.group,this.root,value,'',false),ctx);
  for(const [key,n] of this.nodes)if(!this.next.has(key)){
   dispose(n);setRef(n.props?.ref,null);
   for(const stop of Object.values(n.events))stop();
  }
  this.nodes=this.next;
 }
 children(parent,host,values,base,svg){
  const list=[],r=this.r;
  const walk=(v,key)=>{
   if(v==null||typeof v==='boolean')return;
   if(Array.isArray(v)){v.forEach((child,i)=>walk(child,key+'/'+(child?.props?.key!=null?'k'+child.props.key:i)));return}
   if(v.type===Fragment){walk(v.props.children,key+'/f');return}
   const type=typeof v==='object'?v.type:'#text';
   key+=':'+componentId(type);
   let n=this.nodes.get(key);
   if(!n||n.type!==type)n={type,slots:[],events:{}};
   this.next.set(key,n);
   if(typeof type==='function'){
    const result=scoped(n,()=>type(v.props));
    walk(result,key+'/v');return;
   }
   if(typeof type!=='string')throw Error('Invalid element at '+key);
   const fresh=!n.el;
   n.svg=svg||type==='svg';
   if(type==='#text'){
    const raw=String(v);
    const text=parent.verbatim?raw:uiText(raw);
    if(fresh)n.el=r.createText(text);
    else if(n.value!==text)r.setValue(n.el,text);
    n.value=text;
   }else{
    if(fresh)n.el=r.createElement(type,n.svg?'svg':undefined);
    n.verbatim=parent.verbatim||v.props.translate==='no'||['textarea','pre','code','script','style'].includes(type);
    if(v.props.children!=null||n.children)this.children(n,n.el,v.props.children,key,n.svg&&type!=='foreignObject');
    let props=v.props;
    for(const key of ['aria-label','title','placeholder','alt']){
     if(typeof props[key]==='string')props={...props,[key]:uiText(props[key])};
    }
    // A translated option must still submit the original machine value.
    if(type==='option'&&props.value==null&&typeof props.children==='string')props={...props,value:props.children};
    attributes(r,n,props);
    if(fresh&&v.props.autoFocus)queueMicrotask(()=>n.el.focus());
   }
   list.push(n.el);
  };
  walk(values,base);
  const current=new Set(list);
  for(const el of parent.children||[])if(!current.has(el)&&el.parentNode===host)r.removeChild(host,el);
  let cursor=host.firstChild;
  for(const el of list){
   if(cursor!==el)r.insertBefore(host,el,cursor);
   cursor=el.nextSibling;
  }
  parent.children=list;
 }
 destroy(){this.render(null,{})}
}