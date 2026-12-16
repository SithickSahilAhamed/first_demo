import {LanguagePicker} from '../../i18n/LanguagePicker';
import {uiText} from '../../i18n/language';
import {duties,dutyFor} from '../../auth/projectDuties';
import {element as h,localSignal,observe,reference,authState} from '../../view';
import {Link,routeLocation,routeNavigate} from '../../navigation';
import {Bell,Menu,ChevronRight,Search,X,ArrowRight,User,LogOut,FolderKanban,ChevronDown} from '../../icons';
import {workspaceNav,currentPage,initials,roleName} from './workspaceNav';
import {projectService} from '../../services/projectService';
import {dashboardService} from '../../services/dashboardService';

import { ThemeSwitcher } from '../common/ThemeSwitcher';

export const TopNavbar = ({ onOpenMobile }) => {
    const location = routeLocation();
    const navigate = routeNavigate();
    const { user, logout, hasPermission } = authState();
    const dutyName=duties[dutyFor(authState().activeGrant,user?.role)]?.[0];
    const showProjects=hasPermission('VIEW_PROJECTS');

    const [selectedProjectId,setSelectedProjectId]=localSignal('ALL');
    const [projects,setProjects]=localSignal([]);
    observe(()=>{if(!showProjects){setProjects([]);return;}let live=true; projectService.getProjects({size:100}).then(r=>{if(live)setProjects(r.content.map(p=>({id:p.id,code:p.projectCode,name:p.projectName,pinCode:p.primaryPincode}))) }).catch(()=>setProjects([]));return ()=>{live=false};},[user?.id,showProjects]);

    const [notificationOpen, setNotificationOpen] = localSignal(false);
    const [profileDropdownOpen, setProfileDropdownOpen] = localSignal(false);
    const [searchModalOpen, setSearchModalOpen] = localSignal(false);
    const [searchQuery, setSearchQuery] = localSignal('');
    const [events,setEvents]=localSignal([]);
    const [matches,setMatches]=localSignal([]);
    observe(()=>{
        let live=true;
        if(!showProjects){setEvents([]);return;}
        dashboardService.getRecentActivity(selectedProjectId,0,5).then(r=>{if(live)setEvents(r.events)}).catch(()=>setEvents([]));
        return ()=>{live=false};
    },[user?.id,selectedProjectId,notificationOpen,showProjects]);
    observe(()=>{
        let live=true;
        setMatches([]);
        if(showProjects && searchModalOpen && searchQuery.trim().length>=2){
            const timer=setTimeout(()=>dashboardService.globalSearch(searchQuery.trim()).then(r=>{if(live)setMatches(r.results)}).catch(()=>setMatches([])),220);
            return ()=>{live=false;clearTimeout(timer)};
        }
    },[searchModalOpen,searchQuery,showProjects]);
    const [now, setNow] = localSignal(() => new Date());

    const dialog=reference(null), tools=reference(null);
    const groups=workspaceNav(hasPermission,authState()),active=currentPage(groups,location.pathname);
    const q=searchQuery.trim().toLowerCase();
    const results=groups.flatMap(group=>group.items.map(item=>({...item,group:group.label})))
        .filter(item=>!q||[item.label,item.group,uiText(item.label),uiText(item.group),item.keywords,item.path].join(' ').toLowerCase().includes(q));
    const records=q.length>=2?matches:projects.filter(p=>!q||p.name.toLowerCase().includes(q))
        .map(p=>({link:'/projects/'+p.id,title:p.name,code:p.code}));
    const closeMenus=()=>{setNotificationOpen(false);setProfileDropdownOpen(false)};
    const search=()=>{closeMenus();setSearchQuery('');setSearchModalOpen(true)};
    const jump=path=>{setSearchModalOpen(false);navigate(path)};
    observe(()=>{
        const key=e=>{
            if((e.metaKey||e.ctrlKey)&&e.key.toLowerCase()==='k'){
                e.preventDefault();
                if(dialog.current?.open)setSearchModalOpen(false);
                else if(!document.querySelector('.ip-stage[inert]'))search();
            }
            if(e.key==='Escape')closeMenus();
        };
        const outside=e=>{if(!tools.current?.contains(e.target))closeMenus()};
        const timer=setInterval(()=>setNow(new Date()),30000);
        window.addEventListener('keydown',key);
        document.addEventListener('pointerdown',outside);
        return ()=>{clearInterval(timer);window.removeEventListener('keydown',key);document.removeEventListener('pointerdown',outside)};
    },[]);
    observe(()=>{
        if(searchModalOpen)dialog.current.showModal();
        else dialog.current.close();
    },[searchModalOpen]);
    observe(()=>{closeMenus();setSearchModalOpen(false)},[location.pathname]);
    return h('header',{className:'ip-top'},
        h('button',{className:'ip-menu','aria-label':'Open navigation menu',onClick:onOpenMobile},h(Menu,{size:22})),
        h('div',{className:'ip-crumb'},h('span',{},active?.group||'Workspace'),h(ChevronRight,{size:15}),
            h('strong',{},active?.label||'Details')),
        h('button',{className:'ip-find',onClick:search,'aria-label':'Quick search',title:'Quick Search (Cmd/Ctrl+K)'},
            h(Search,{size:17}),h('span',{},'Find a task or project'),h('kbd',{},'Ctrl K')),
        h(LanguagePicker,{}),
        h('div',{className:'ip-tools',ref:tools},
            h('button',{'aria-label':'Operational Notifications','aria-expanded':notificationOpen,
                onClick:()=>{setProfileDropdownOpen(false);setNotificationOpen(!notificationOpen)}},h(Bell,{size:19}),events.length>0&&h('i',{})),
            notificationOpen&&h('section',{className:'ip-pop'},
                h('strong',{},'Recent activity'),
                showProjects&&h('select',{'aria-label':'Filter alerts by project',value:selectedProjectId,onChange:e=>setSelectedProjectId(e.target.value)},
                    h('option',{value:'ALL'},'All projects'),projects.map(p=>h('option',{key:p.id,value:p.id},p.name))),
                events.length?events.map((event,i)=>h('article',{key:i},h('strong',{},event.eventTitle),
                    h('p',{},event.summary),h('small',{},new Date(event.createdAt||event.timestamp).toLocaleString()))):h('p',{},'No recent alerts.')),
            h('button',{'aria-label':'Operator menu',className:'ip-operator','aria-expanded':profileDropdownOpen,
                onClick:()=>{setNotificationOpen(false);setProfileDropdownOpen(!profileDropdownOpen)}},
                h('span',{className:'ip-avatar'},initials(user?.fullName)),h('span',{},user?.fullName,h('small',{},dutyName||roleName(user?.role))),h(ChevronDown,{size:15})),
            profileDropdownOpen&&h('section',{className:'ip-pop'},
                h('strong',{},user?.fullName),h('small',{},user?.email),
                h('p',{},(dutyName||roleName(user?.role))+' · '+now.toLocaleString()),
                h(ThemeSwitcher,{variant:'pill'}),
                h(Link,{to:'/profile',onClick:closeMenus},h(User,{size:17}),'My operator profile'),
                h('button',{onClick:async()=>{await logout();navigate('/login')}},h(LogOut,{size:17}),'Log Out'))),
        h('dialog',{ref:dialog,className:'ip-search','aria-label':'Find a task or project',onClose:()=>setSearchModalOpen(false),
            onClick:e=>{if(e.target===dialog.current)setSearchModalOpen(false)}},
            searchModalOpen&&h('div',{},
                h('form',{onSubmit:e=>{e.preventDefault();const path=results[0]?.to||results[0]?.path||records[0]?.link;if(path)jump(path)}},
                    h(Search,{size:19}),h('input',{autoFocus:true,'aria-label':'Search pages and records',value:searchQuery,
                        placeholder:'Search tasks, pages and records',onChange:e=>setSearchQuery(e.target.value)}),
                    h('button',{type:'button','aria-label':'Close search',onClick:()=>setSearchModalOpen(false)},h(X,{size:19}))),
                h('div',{className:'ip-results',key:q},
                    results.length>0&&h('h2',{},'Pages'),
                    results.map(r=>h('button',{key:r.path,onClick:()=>jump(r.to||r.path)},h(r.icon,{size:17}),r.label,h('small',{},r.group),h(ArrowRight,{size:15}))),
                    records.length>0&&h('h2',{},q.length>=2?'Records':'Projects'),
                    records.map((r,i)=>h('button',{key:i,onClick:()=>jump(r.link)},h(FolderKanban,{size:17}),r.title,h('small',{},r.code))),
                    !records.length&&!results.length&&h('p',{},'No matches. Try a project name or a task like “dispatch”.')))));
};
