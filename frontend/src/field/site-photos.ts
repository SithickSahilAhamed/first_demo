import {Component,Input,Output,EventEmitter,OnChanges,OnDestroy,signal} from '@angular/core';
import {DatePipe,PercentPipe} from '@angular/common';
import {backendClient} from '../services/api';

@Component({
 selector:'site-photos', templateUrl:'./site-photos.html',
 styleUrls:['./workspace.css','./site-photos.css'], imports:[DatePipe,PercentPipe]
})
export class SitePhotos implements OnChanges,OnDestroy {
 @Input() row:any;
 @Input() inspector=false;
 @Input() journey=false;
 @Output() changed=new EventEmitter<void>();
 entries=signal<any[]>([]);
 error=signal(''); message=signal(''); busy=signal(false);
 loading=signal(false);
 private key='';
 private generation=0;
 private destroyed=false;
 compare=signal(false);
 current(stage:string){return this.entries().find(p=>p.stage===stage)}
 get shown(){
  const pair=[this.current('Before'),this.current('After')];
  return this.compare()&&pair.every(Boolean)?pair:this.entries();
 }
 get path(){return '/v1/site/'+encodeURIComponent(this.row.id)+'/photos'}
 get writable(){return !this.inspector&&!this.row.reason&&['ACCEPTED','IN_PROGRESS'].includes(this.row.state)}
 ngOnChanges(){
  const key=JSON.stringify([this.row.id,this.row.photos]);
  if(this.key!==key&&!this.busy()){
   this.key=key;
   this.load();
  }
 }
 ngOnDestroy(){this.destroyed=true;this.generation++;this.clear()}
 clear(){
  for(const p of this.entries())if(p.url)URL.revokeObjectURL(p.url);
  this.entries.set([]);
 }
 async load(){
  if(this.destroyed)return;
  const token=++this.generation, path=this.path;
  this.loading.set(true);this.error.set('');
  try{
   const response=await backendClient.get(path);
   if(token!==this.generation)return;
   this.clear();
   this.entries.set(response.data.data);
   for(const p of this.entries()){
    if(token!==this.generation)return;
    try{
     const file=await backendClient.get(path+'/'+p.id,{responseType:'blob'});
     if(token!==this.generation)return;
     p.url=URL.createObjectURL(file.data);
    }catch{p.failed=true}
    this.entries.set([...this.entries()]);
   }
  }catch(e){if(token===this.generation)this.error.set(e.message)}
  finally{if(token===this.generation)this.loading.set(false)}
 }
 async submit(form:HTMLFormElement,photo?:any){
  if(this.busy())return;
  this.error.set('');this.message.set('');
  const data=new FormData(form);
  if(!photo && (data.get('photo') as File).size>6*1024*1024){
   this.error.set('Choose a photo up to 6 MB.');return;
  }
  this.busy.set(true);
  data.set('version',String(this.row.version));
  try{
   const response=photo?await backendClient.post(this.path+'/'+photo.id+'/feedback',{
    decision:data.get('decision'),comment:data.get('comment')
   }):await backendClient.post(this.path,data);
   if(this.destroyed)return;
   form.reset();this.compare.set(false);this.message.set(response.data.message);
   await this.load();this.changed.emit();
  }catch(e){
   this.error.set(e.response?.data?.message||'Connection interrupted. Refresh to check the photo history.');
   if(e.response?.status===409)this.changed.emit();
  }finally{this.busy.set(false)}
 }
}
