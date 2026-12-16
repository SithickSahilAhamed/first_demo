import {element as h,authState} from '../../view';
import {Link,routeLocation} from '../../navigation';
import {workspaceNav} from './workspaceNav';

export function MobileBottomNav(){
    const session=authState();
    const {pathname}=routeLocation();
    const groups=workspaceNav(session.hasPermission,session);
    const pages=groups.flatMap(g=>g.items);
    const tools=groups.find(g=>g.label==='My tools')?.items||[];
    const short={execution:'Dispatch',delivery:'Review',reservations:'Schedule',orders:'Orders',
        permits:'Permits',extents:'Map',terms:'Terms',packages:'Funding',notices:'Tenders'};
    const tabs=[[session.home,'Home'],['/my-tasks','My tasks'],
        ...tools.slice(0,2).map(p=>[p.path,short[p.path.split('/').pop()]]),['/profile','Profile']];
    return h('nav',{'aria-label':'Mobile Bottom Navigation',className:'ip-bottom'},
        tabs.map(([path,label],index)=>{
            const item=pages.find(p=>p.path===path);
            return item&&(!index||path!==session.home)&&h(Link,{key:path,to:item.to||path,
                'aria-current':pathname===path?'page':undefined},h(item.icon,{size:20}),label);
        }));
}