import {canOpen,projectLink,duties,dutyFor} from '../../auth/projectDuties';
import * as I from '../../icons';

// The sidebar, quick search, breadcrumbs and mobile shortcuts share the same permission checks.
// Project registers resolve the user's grant independently for each project on the server.
const page=(label,path,icon,permission,keywords='')=>({label,path:'/'+path,icon,permission,keywords});
const groups=[
    ['Workspace',I.LayoutDashboard,[
        page('My tasks','my-tasks',I.CheckSquare,null,'responsibilities duties handoff next'),
        page('My work orders','my-work',I.Briefcase,'WORK_ASSIGNMENT_ACCEPT','vendor jobs assignments accept'),
        page('Dashboard','overview',I.LayoutDashboard,'VIEW_OVERVIEW','home overview'),
        page('Projects','projects',I.FolderKanban,'VIEW_PROJECTS','portfolio register'),
        page('Contractors','vendors',I.HardHat,'VENDOR_VIEW','vendors suppliers'),
        page('Work zones','work-zones',I.MapPin,'VIEW_WORK_ZONES','locations GIS map'),
    ]],
    ['Field work',I.Shovel,[
        page('Dispatch & progress','operations/execution',I.Truck,null,'daily shift assign allocate site work progress crew'),
        page('Inspection & bills','operations/delivery',I.ClipboardCheck,null,'evidence photos approval invoice decisions measurement settlement handover dispute ledger'),
        page('Work allocation','work-allocation',I.Sliders,'VIEW_ASSIGNED_WORK','assignments'),
        page('Dependencies','work-dependencies',I.GitFork,'DEPENDENCY_VIEW','dag blockers'),
        page('Workforce safety','workertrust',I.ShieldCheck,'WORKER_VIEW','WorkerTrust labour attendance'),
    ]],
    ['Planning',I.Layers,[
        page('Funding & packages','operations/packages',I.IndianRupee,null,'budget sanction'),
        page('Tender register','operations/notices',I.FileText,null,'notices bids award'),
        page('Boundary review','operations/extents',I.MapPin,null,'GIS map geofence'),
        page('Agreement review','operations/terms',I.FileCheck,null,'contracts extraction'),
        page('Work orders','operations/orders',I.Briefcase,null,'boq reviewed quality plans'),
        page('Reservations','operations/reservations',I.Calendar,null,'schedule bookings'),
        page('Site permits','operations/permits',I.Shield,null,'permit access'),
    ]],
    ['Quality & evidence',I.ClipboardCheck,[
        page('My rework actions','my-corrective-actions',I.Wrench,'WORK_ASSIGNMENT_ACCEPT','corrective'),
        page('Quality inspection','quality-inspection',I.ShieldCheck,'REVIEW_EVIDENCE'),
        page('Human review','human-review',I.ClipboardCheck,'REVIEW_EVIDENCE','queue'),
        page('Corrective actions','corrective-actions',I.Wrench,'REVIEW_EVIDENCE','rework'),
        page('Evidence center','evidence',I.Camera,'EVIDENCE_ACCESS','photos upload'),
        page('Intelligence suite','intelligence',I.Sparkles,'VIEW_PROJECTS','ai risk'),
    ]],
    ['Finance & insights',I.BarChart3,[
        page('Milestones & payments','milestones',I.Landmark,'VIEW_MILESTONES'),
        page('Analytics','analytics',I.BarChart3,'VIEW_ANALYTICS','scoring'),
        page('Project analytics','analytics/projects',I.Activity,'VIEW_ANALYTICS'),
        page('Vendor analytics','analytics/vendors',I.Users,'VIEW_ANALYTICS'),
        page('Compare vendors','analytics/vendor-comparison',I.ArrowUpDown,'VIEW_ANALYTICS','comparison'),
        page('Reports','reports',I.FileSpreadsheet,'EXPORT_REPORTS','export'),
    ]],
    ['Administration',I.Users,[
        page('Organisations','operations/parties',I.Building2,null,'representatives organizations'),
        page('Audit trail','audit-trail',I.History,'VIEW_AUDIT_TRAIL','logs'),
        page('Record assurance','operations/assurance',I.ShieldCheck,'VIEW_AUDIT_TRAIL','holds'),
        page('User management','users',I.Users,'MANAGE_USERS'),
        page('Operator profile','profile',I.User,null,'account theme settings'),
    ]],
    ['Public services',I.Landmark,[
        page('Tender search','tenders',I.Search,null,'public PIN discovery'),
        page('Community notices','community',I.Bell,null,'public complaints report issue'),
    ]],
];
export function workspaceNav(hasPermission,session){
    const {user,grants=[],activeGrant}=session||{};
    const current=duties[dutyFor(activeGrant,user?.role)];
    const items=pages=>pages.flatMap(p=>{
        if(p.permission&&!hasPermission(p.permission))return [];
        if(!session)return [p];
        if(p.path==='/my-tasks'&&['/operations/parties','/operations/assurance'].includes(session.home))return [];
        if(!p.path.startsWith('/operations/')||['/operations/parties','/operations/assurance'].includes(p.path))return [p];
        const id=p.path.split('/').pop();
        const g=[activeGrant,...grants].find(g=>g&&canOpen(id,g,user?.role));
        return g?[{...p,to:projectLink(id,g)}]:[];
    });
    const visible=groups.map(([label,icon,pages])=>({label,icon,items:items(pages)}));
    if(current){
        const shortcuts=current.slice(3).map(([id])=>'/operations/'+id);
        const all=visible.flatMap(g=>g.items);
        const primary=shortcuts.map(path=>all.find(p=>p.path===path)).filter(Boolean);
        for(const group of visible)group.items=group.items.filter(item=>!primary.includes(item));
        visible.splice(1,0,{label:'My tools',icon:I.Briefcase,items:primary});
    }
    return visible.filter(g=>g.items.length);
}
export function currentPage(groups,pathname){
    const path=pathname.replace(/^\/work-assignments\//,'/work-allocation/').replace(/^\/audit-logs$/,'/audit-trail');
    return groups.flatMap(group=>group.items.map(p=>({...p,group:group.label})))
        .filter(p=>path===p.path||path.startsWith(p.path+'/')).sort((a,b)=>b.path.length-a.path.length)[0];
}
export const roleName=role=>role?.toLowerCase().replaceAll('_',' ').replace(/^./,c=>c.toUpperCase())||'Operator';
export const initials=name=>name?.split(/\s+/).map(s=>s[0]).join('').slice(0,2).toUpperCase()||'IP';
