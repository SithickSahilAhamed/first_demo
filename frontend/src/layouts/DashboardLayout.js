import {element,Fragment,localSignal,derive,observe,stable,reference,authState,themeState} from "../view";

import { Outlet,routeLocation } from '../navigation';
import { AppSidebar } from '../components/layout/AppSidebar';
import { TopNavbar } from '../components/layout/TopNavbar';
import { MobileBottomNav } from '../components/layout/MobileBottomNav';
export const DashboardLayout = () => {
    const [collapsed, setCollapsed] = localSignal(false);
    const [mobileOpen, setMobileOpen] = localSignal(false);
    observe(()=>{
        if(!mobileOpen)return;
        const button=document.querySelector('[aria-label="Open navigation menu"]');
        const nav=document.getElementById('mobile-sidebar');
        nav?.querySelector('button')?.focus();
        const key=e=>{
            if(e.key==='Escape')setMobileOpen(false);
            if(e.key==='Tab'){
                const nodes=[...nav.querySelectorAll('a,button')].filter(n=>n.getClientRects().length);
                if(e.shiftKey&&document.activeElement===nodes[0]){e.preventDefault();nodes.at(-1)?.focus();}
                if(!e.shiftKey&&document.activeElement===nodes.at(-1)){e.preventDefault();nodes[0]?.focus();}
            }
        };
        window.addEventListener('keydown',key);
        return ()=>{window.removeEventListener('keydown',key);button?.focus();};
    },[mobileOpen]);
    const {pathname}=routeLocation();
    observe(()=>{
        setMobileOpen(false);
        window.scrollTo(0,0);
        document.title=(document.querySelector('#workspace h1')?.textContent||'Workspace')+' · InfraPulse';
    },[pathname]);
    return element('div',{className:'ip-shell'},
        element('a',{href:'#workspace',className:'ip-skip'},'Skip to content'),
        element(AppSidebar,{collapsed,onToggleCollapse:()=>setCollapsed(!collapsed),mobileOpen,onCloseMobile:()=>setMobileOpen(false)}),
        element('div',{className:'ip-stage',inert:mobileOpen},
            element(TopNavbar,{onOpenMobile:()=>setMobileOpen(true)}),
            element('main',{id:'workspace',tabIndex:-1},element(Outlet,null)),
            element(MobileBottomNav,null)));
};
