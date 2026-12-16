import {signInDestination} from './auth/projectDuties';
import {Component, input, Directive, Injectable, OnDestroy, ElementRef, Renderer2, computed, effect, inject} from '@angular/core';
import {HttpClient} from '@angular/common/http';
import {Router, ActivatedRoute} from '@angular/router';
import {toSignal} from '@angular/core/rxjs-interop';
import {AngularTree, element, scoped, dispose} from './view';
import {bindClient} from './services/api';
import {bindRouter, Navigate} from './navigation';
import {buildAuth} from './auth/AuthProvider';
import {buildTheme} from './context/ThemeContext';
import {ProtectedRoute} from './auth/ProtectedRoute';
import {PermissionGuard} from './auth/PermissionGuard';
import {DashboardLayout} from './layouts/DashboardLayout';

@Injectable({providedIn:'root'})
export class SessionService implements OnDestroy {
 private authScope={slots:[]};
 private themeScope={slots:[]};
 constructor(){bindClient(inject(HttpClient))}
 auth=computed(()=>scoped(this.authScope,buildAuth,{}));
 theme=computed(()=>scoped(this.themeScope,buildTheme,{}));
 ngOnDestroy(){dispose(this.authScope);dispose(this.themeScope)}
}
@Directive()
export abstract class PageView {
 readonly route=inject(ActivatedRoute);
 constructor(readonly page:any){}
}

// Keep the dashboard mounted between protected routes. The router outlet supplies
// each active page while the header, project filter and sidebar retain their state.
@Component({selector:'app-view',template:'',host:{style:'display:contents'}})
export class ApplicationView implements OnDestroy {
 readonly current=input<PageView|null>(null);
 private router=inject(Router);
 private session=inject(SessionService);
 private updates=toSignal(this.router.events);
 private tree=new AngularTree(inject(Renderer2),inject(ElementRef).nativeElement);
 constructor(){
  effect(()=>{
   this.updates();
   const active=this.current();
   if(!active)return;
   const {params,data,routeConfig}=active.route.snapshot;
   const auth=this.session.auth(),theme=this.session.theme();
   const path=routeConfig?.path;
   if(path==='operations/dispatch'){
    this.tree.render(null,{auth,theme});
    // An in-flight redirect emits router events. Do not restart it on each event.
    if(!auth.isLoading&&!auth.isAuthenticated&&!this.router.currentNavigation())
     this.router.navigateByUrl('/login',{replaceUrl:true});
    return;
   }
   if(auth.isAuthenticated&&auth.permissions.includes('SITE_WORKSPACE')){
    this.tree.render(null,{auth,theme});
    if(!this.router.currentNavigation())this.router.navigateByUrl('/operations/dispatch',{replaceUrl:true});
    return;
   }
   let view=element(active.page,{});
   if(path==='login'&&auth.isAuthenticated){
    const to=signInDestination(auth.user.role,auth.permissions,history.state?.from);
    view=element(Navigate,{to,replace:true});
   }
   const content=data['permission']?element(PermissionGuard,{requiredPermission:data['permission']},view):view;
   bindRouter(this.router,{params,content});
   if(path!=='login'&&path!=='unauthorized'&&path!=='tenders'&&path!=='community')view=element(ProtectedRoute,{},element(DashboardLayout,{}));
   this.tree.render(view,{auth,theme});
  });
 }
 ngOnDestroy(){this.tree.destroy()}
}