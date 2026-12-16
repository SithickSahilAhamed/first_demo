import {element as h,Fragment,localSignal,authState,observe} from '../../view';
import {Link,routeLocation} from '../../navigation';
import {ChevronDown,ChevronLeft,ChevronRight,X,LogOut,Layers} from '../../icons';
import {workspaceNav,currentPage} from './workspaceNav';

export function AppSidebar({collapsed,onToggleCollapse,mobileOpen,onCloseMobile}){
    const {hasPermission,logout}=authState();
    const {pathname}=routeLocation();
    const groups=workspaceNav(hasPermission,authState());
    const active=currentPage(groups,pathname);
    const [open,setOpen]=localSignal({});
    const [more,setMore]=localSignal(false);
    const primary=label=>label==='Workspace'||label==='My tools'||(label==='Field work'&&!groups.some(g=>g.label==='My tools'));
    const firstExtra=groups.findIndex(g=>!primary(g.label));
    observe(()=>{
        if(active){
            setOpen(prev=>({...prev,[active.group]:true}));
            if(!primary(active.group))setMore(true);
        }
    },[pathname,active?.group]);
    const body=mobile=>{
        const mini=collapsed&&!mobile;
        return h(Fragment,null,
            h('div',{className:'ip-logo'},h('img',{src:'/infrapulse.svg',alt:'',width:35,height:35}),
                !mini&&'InfraPulse',
                mobile&&h('button',{onClick:onCloseMobile,'aria-label':'Close navigation'},h(X,{size:21}))),
            h('nav',{'aria-label':'Primary Sidebar Navigation'},
                groups.map(({label,icon,items},index)=>{
                    const main=primary(label);
                    const expanded=main||mini||!!open[label];
                    const toggle=!mini&&index===firstExtra&&h('button',{type:'button',className:'ip-group ip-more',
                        'aria-expanded':more,onClick:()=>setMore(!more)},h(Layers,{size:18}),'More tools',h(ChevronDown,{size:15}));
                    if(!main&&!mini&&!more)return toggle;
                    return h('section',{key:label},
                        toggle,
                        !mini&&(main?h('h2',{},label):h('button',{className:'ip-group',
                            'aria-expanded':expanded,onClick:()=>setOpen(prev=>({...prev,[label]:!expanded}))},
                            h(icon,{size:18}),label,h(ChevronDown,{size:15}))),
                        expanded&&items.map(({path,to,label,icon})=>h(Link,{key:path,to:to||path,title:mini?label:undefined,
                            'aria-label':label,'aria-current':active?.path===path?'page':undefined,
                            onClick:mobile?onCloseMobile:undefined},h(icon,{size:18}),!mini&&label)));
                })),
            h('div',{className:'ip-user'},
                h('button',{type:'button',title:'Log Out','aria-label':'Log Out',onClick:async()=>{await logout()}},
                    h(LogOut,{size:17}),!mini&&'Sign out')),
            !mobile&&h('button',{className:'ip-collapse','aria-label':mini?'Expand sidebar':'Collapse sidebar',onClick:onToggleCollapse},
                h(mini?ChevronRight:ChevronLeft,{size:16}),!mini&&'Collapse menu'));
    };
    return h(Fragment,null,
        h('aside',{className:'ip-side ip-desktop'+(collapsed?' mini':'')},body(false)),
        mobileOpen&&h('div',{className:'ip-veil',onClick:onCloseMobile}),
        h('aside',{id:'mobile-sidebar',className:'ip-side ip-drawer','aria-label':'Navigation',inert:!mobileOpen},mobileOpen&&body(true)));
}
