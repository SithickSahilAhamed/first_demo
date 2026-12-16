import {language} from '../i18n/language';
import {grantFor,projectLink} from '../auth/projectDuties';
import {element,Fragment,localSignal,derive,observe,stable,reference,authState,themeState} from "../view";

import { routeNavigate } from '../navigation';
import { FolderKanban, HardHat, PlayCircle, FileCheck, ShieldAlert, Award, RefreshCw, Truck, ChevronRight, ArrowRight, MapPin, Sliders, Landmark, } from "../icons";
import { PageContainer } from '../components/layout/PageContainer';
import { Link } from '../navigation';
import { AssignmentStatusChart } from '../components/dashboard/AssignmentStatusChart';
import { ProjectProgressList } from '../components/dashboard/ProjectProgressList';
import { WorkZoneTable } from '../components/dashboard/WorkZoneTable';
import { DependencyMonitor } from '../components/dashboard/DependencyMonitor';
import { VendorWorkloadTable } from '../components/dashboard/VendorWorkloadTable';
import { RecentActivityTimeline } from '../components/dashboard/RecentActivityTimeline';
import { DashboardFilters } from '../components/dashboard/DashboardFilters';
import { DashboardSkeleton } from '../components/dashboard/DashboardSkeleton';
import { WorkZoneMap } from '../components/maps/WorkZoneMap';

import { dashboardService } from '../services/dashboardService';
import { projectService } from '../services/projectService';
import { vendorService } from '../services/vendorService';
import {backendClient} from '../services/api';
export const OverviewPage = () => {
    const navigate = routeNavigate();
    const { user, hasPermission } = authState();
    // State
    const [isLoading, setIsLoading] = localSignal(true);
    const [isRefreshing, setIsRefreshing] = localSignal(false);
    const [filters, setFilters] = localSignal({});
    const [projectsList, setProjectsList] = localSignal([]);
    // Analytics data
    const [summary, setSummary] = localSignal(null);
    const [distribution, setDistribution] = localSignal([]);
    const [distributionTotal, setDistributionTotal] = localSignal(0);
    const [selectedStatus, setSelectedStatus] = localSignal(undefined);
    const [projectsProgress, setProjectsProgress] = localSignal([]);
    const [workZones, setWorkZones] = localSignal([]);
    const [selectedZone, setSelectedZone] = localSignal(undefined);
    const [blockedDependencies, setBlockedDependencies] = localSignal([]);
    const [readyDependencies, setReadyDependencies] = localSignal([]);
    const [totalBlocked, setTotalBlocked] = localSignal(0);
    const [totalReady, setTotalReady] = localSignal(0);
    const [vendorsWorkload, setVendorsWorkload] = localSignal([]);
    const [recentEvents, setRecentEvents] = localSignal([]);
    const [recentTotal, setRecentTotal] = localSignal(0);
    const [activityPage, setActivityPage] = localSignal(0);
    const [hasMoreEvents, setHasMoreEvents] = localSignal(false);
    const [isLoadingMoreActivity, setIsLoadingMoreActivity] = localSignal(false);
    const [registeredVendors,setRegisteredVendors]=localSignal(0);
    const [milestones,setMilestones]=localSignal([]);
    // Load project options for the global selector
    observe(() => {
        projectService.getProjects({ size: 100 })
            .then((res) => {
        const raw=res.content;
            const options = raw.map((p) => ({
                id: p.id,
                code: p.projectCode,
                name: p.projectName,
            }));
            setProjectsList(options);
        })
            .catch((err) => {
        setProjectsList([]);
        });
    }, []);
    const loadDashboardData = stable(async (currentFilters, showLoading = true) => {
        if (showLoading)
            setIsLoading(true);
        try {
            const [summaryData, distData, progressData, zonesData, depData, workloadData, activityData, vendorsData,] = await Promise.all([
                dashboardService.getSummary(currentFilters).catch(() => null),
                dashboardService.getAssignmentDistribution(currentFilters).catch(() => null),
                dashboardService.getProjectProgress(currentFilters.projectId).catch(() => null),
                dashboardService.getWorkZones({ ...currentFilters, size: 50 }).catch(() => null),
                dashboardService.getDependencyMonitoring(currentFilters.projectId, currentFilters.workZoneId).catch(() => null),
                dashboardService.getVendorWorkload(currentFilters.projectId).catch(() => null),
                dashboardService.getRecentActivity(currentFilters.projectId, 0, 10).catch(() => null),
        vendorService.getVendors({size:100}).catch(()=>null),
            ]);
        setSummary(summaryData);
        setDistribution(distData?.distribution||[]);setDistributionTotal(distData?.total||0);
        setProjectsProgress(progressData?.projects||[]);
        const resolvedZones=zonesData?.workZones||[];
        const ms=await backendClient.get('/v1/milestones',{params:{size:100}}).catch(()=>null);
        setMilestones((ms?.data.data.content||[]).filter(m=>!currentFilters.projectId||m.projectId===currentFilters.projectId));
            setWorkZones(resolvedZones);
            if (resolvedZones.length > 0) {
                setSelectedZone(resolvedZones[0]);
            }
            else {
                setSelectedZone(undefined);
            }
        setBlockedDependencies(depData?.blockedAssignments||[]);setReadyDependencies(depData?.readyAssignments||[]);
        setTotalBlocked(depData?.totalBlocked||0);setTotalReady(depData?.totalReady||0);
        setVendorsWorkload(workloadData?.vendors||[]);setRecentEvents(activityData?.events||[]);setRecentTotal(activityData?.totalElements||0);
            setActivityPage(0);
            setHasMoreEvents(activityData ? activityData.page + 1 < activityData.totalPages : false);
        setRegisteredVendors(vendorsData?.totalElements??workloadData?.vendors?.length??0);
    }catch(err){console.error(err);setSummary(null);
        }
        finally {
            if (showLoading)
                setIsLoading(false);
        }
    }, []);
    observe(() => {
        loadDashboardData(filters, true);
    }, [loadDashboardData, filters]);
    const handleRefresh = async () => {
        setIsRefreshing(true);
        await loadDashboardData(filters, false);
        setTimeout(() => setIsRefreshing(false), 500);
    };
    const handleApplyFilters = (newFilters) => {
        setFilters(newFilters);
    };
    const handleClearFilters = () => {
        setFilters({});
    };
    const handleLoadMoreActivity = async () => {
        setIsLoadingMoreActivity(true);
        try {
            const nextPage = activityPage + 1;
            const data = await dashboardService.getRecentActivity(filters.projectId, nextPage, 10);
            setRecentEvents((prev) => [...prev, ...(data.events || [])]);
            setActivityPage(nextPage);
            setHasMoreEvents(nextPage + 1 < data.totalPages);
        }
        catch (err) {
            console.error('Failed to load more activity events', err);
        }
        finally {
            setIsLoadingMoreActivity(false);
        }
    };
    // Convert WorkZoneOverviewItem to MapZoneData for the GIS Leaflet Map
    const mapZones = derive(() => {
        return workZones
            .filter((z) => z.centerLatitude !== null && z.centerLongitude !== null)
            .map((z) => ({
            id: z.workZoneId,
            code: z.zoneCode,
            name: z.zoneName,
            pinCode: z.pincode,
            projectName: z.projectName,
            status: z.operationalStatus,
            activeWork: z.activeWork,
            blockedWork: z.blockedWork,
            completedWork: z.completedWork,
            lat: Number(z.centerLatitude),
            lng: Number(z.centerLongitude),
        }));
    }, [workZones]);
    // Active filters count
    const activeFilterCount = Object.values(filters).filter((v) => v !== undefined && v !== '' && v !== 'ALL').length;
    const currentDateFormatted = new Date().toLocaleDateString(language()+'-IN', {
        weekday: 'long',
        year: 'numeric',
        month: 'long',
        day: 'numeric',
    });
    const activeProjectsCount=projectsProgress.filter(p=>p.projectStatus==='ACTIVE').length;
    const pendingMilestonesCount=milestones.filter(m=>!['PAID','CANCELLED'].includes(m.status)).length;
    const pendingPaymentsCount=milestones.filter(m=>['ELIGIBLE_FOR_PAYMENT','PARTIALLY_PAID'].includes(m.status)).length;
    const destination=id=>{
        const grant=grantFor(authState(),id,filters.projectId);
        return grant&&projectLink(id,grant);
    };
    const action=(label,path,icon,primary=false)=>element(Link,{to:path,className:'ip-action'+(primary?' primary':'')},element(icon,{size:17}),label);
    const dispatch=destination('execution'),delivery=destination('delivery');
    const work=user?.role==='VENDOR'?'/my-work':'/work-allocation';
    const review=hasPermission('REVIEW_EVIDENCE')?'/quality-inspection':delivery;
    const metric=(label,value,icon,tone,path,extra,count,target)=>{
        const row=(to,content)=>to?element(Link,{to},content,element(ChevronRight,{size:15})):
            element('span',{},content);
        return element('div',{className:'ip-stat '+tone},
            row(path,element('div',{},element('span',{},label),element('strong',{},value??'—'),element(icon,{size:21}))),
            row(target,element('span',{},element('b',{},count??'—'),' '+(count===1?extra.slice(0,-1):extra))));
    };
    return element(PageContainer,{className:'ip-overview'},
        element('div',{className:'ip-page-heading'},
            element('div',{},element('h1',{},'Operations overview'),element('p',{},currentDateFormatted)),
            element('div',{className:'ip-actions'},
                element('button',{type:'button',className:'ip-action',onClick:handleRefresh,disabled:isRefreshing,'aria-label':'Refresh operational data',title:'Refresh operational data'},
                    element(RefreshCw,{size:16,className:isRefreshing?'animate-spin':''}),element('span',{},'Refresh')),
                delivery&&action('Inspection & bills',delivery,FileCheck),
                user?.role==='VENDOR'?action('My work orders',work,HardHat,true):
                user?.role!=='PROJECT_MANAGER'?action('My tasks','/my-tasks',ShieldAlert,true):
                dispatch&&action('Open dispatch',dispatch,Truck,true))),
        element(DashboardFilters,{filters,projects:projectsList,onApplyFilters:handleApplyFilters,onClearFilters:handleClearFilters,activeCount:activeFilterCount}),
        !isLoading&&!summary&&element('p',{role:'alert'},'Summary unavailable. Refresh to try again.'),
        isLoading ? element(DashboardSkeleton,null) : element('div',{className:'space-y-6'},
            element('div',{className:'ip-stats'},
                metric('Projects',summary?.totalProjects,FolderKanban,'blue',hasPermission('VIEW_PROJECTS')?'/projects':null,
                    'active projects',activeProjectsCount,hasPermission('VIEW_PROJECTS')?'/projects?status=ACTIVE':null),
                metric('Active assignments',summary?.activeAssignments,Sliders,'teal',hasPermission('VIEW_ASSIGNED_WORK')?work:dispatch,
                    'registered vendors',registeredVendors,hasPermission('VENDOR_VIEW')?'/vendors':null),
                element('div',{className:'ip-stat amber'},
                    element(Link,{to:review||'/my-tasks'},element('div',{},element('span',{},'Awaiting inspection'),element('strong',{},summary?.awaitingReview??'—'),element(FileCheck,{size:21})),element(ChevronRight,{size:15})),
                    element('button',{onClick:()=>document.getElementById('dependency-monitor-section')?.scrollIntoView({block:'center'})},
                        element('span',{},element('b',{},summary?.dependencyBlocked??'—'),' dependency blockers'),element(ChevronRight,{size:15}))),
                metric('Pending milestones',pendingMilestonesCount,Landmark,'violet',hasPermission('VIEW_MILESTONES')?'/milestones':null,
                    'pending payments',pendingPaymentsCount,hasPermission('VIEW_MILESTONES')?'/milestones':null)),
            element("div", { className: "grid grid-cols-1 lg:grid-cols-12 gap-6" },
                element("div", { className: "lg:col-span-6" },
                    element(AssignmentStatusChart, { data: distribution, total: distributionTotal, selectedStatus: selectedStatus, onSelectStatus: (status) => {
                            setSelectedStatus(status === selectedStatus ? undefined : status);
                            navigate('/work-allocation?'+new URLSearchParams({status,...(filters.projectId?{projectId:filters.projectId}:{})}));
                        } })),
                element("div", { className: "lg:col-span-6" },
                    element(ProjectProgressList, { projects: projectsProgress }))),
            element("div", { id: "dependency-monitor-section" },
                element(DependencyMonitor, { blockedAssignments: blockedDependencies, readyAssignments: readyDependencies, totalBlocked: totalBlocked, totalReady: totalReady })),
            element("div", { className: "grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch" },
                element("div", { className: "lg:col-span-5 flex flex-col" },
                    element("div", { className: "bg-white rounded-xl p-5 border border-surface-border shadow-card flex flex-col flex-1 h-full" },
                        element("div", { className: "shrink-0 flex items-center justify-between pb-3 mb-3 border-b border-surface-border" },
                            element("div", null,
                                element("h3", { className: "font-bold text-sm text-ink-primary flex items-center gap-2" },
                                    element(MapPin, { className: "w-4 h-4 text-blue-600" }),
                                    "Work zone map"),
                                element("p", { className: "text-xs text-ink-secondary" }, "Registered work locations.")),
                            selectedZone && (element("span", { className: "text-[11px] font-mono px-2 py-0.5 rounded bg-slate-100 text-navy-800 font-bold" }, selectedZone.zoneCode))),
                        element("div", { className: "flex-1 min-h-[420px] flex flex-col" },
                            element(WorkZoneMap, { zones: mapZones, selectedZoneId: selectedZone?.workZoneId, onSelectZone: (zone) => {
                                    const match = workZones.find((z) => z.workZoneId === zone.id);
                                    if (match)
                                        setSelectedZone(match);
                                }, height: "100%" })),
                        selectedZone && (element("div", { className: "shrink-0 mt-3 p-3 rounded-lg bg-slate-50 border border-slate-200 flex items-center justify-between text-xs" },
                            element("div", null,
                                element("div", { className: "font-bold text-ink-primary" }, selectedZone.zoneName),
                                element("div", { className: "text-[11px] text-ink-muted" },
                                    "PIN: ",
                                    element("strong", null, selectedZone.pincode),
                                    " \u2022 ",
                                    selectedZone.locality)),
                            element("div", { className: "text-right" },
                                element("span", { className: `inline-block px-2 py-0.5 rounded text-[10px] font-bold ${selectedZone.operationalStatus === 'BLOCKED'
                                        ? 'bg-rose-50 text-rose-700 border border-rose-200'
                                        : selectedZone.operationalStatus === 'ACTIVE'
                                            ? 'bg-blue-50 text-blue-700 border border-blue-200'
                                            : 'bg-slate-100 text-slate-700'}` }, selectedZone.operationalStatus)))))),
                element("div", { className: "lg:col-span-7" },
                    element(WorkZoneTable, { workZones: workZones, selectedZoneId: selectedZone?.workZoneId, onSelectZone: (zone) => setSelectedZone(zone) }))),
            element("div", { className: "grid grid-cols-1 lg:grid-cols-12 gap-6" },
                element("div", { className: "lg:col-span-6" },
                    element(VendorWorkloadTable, { vendors: vendorsWorkload })),
                element("div", { className: "lg:col-span-6" },
                    element(RecentActivityTimeline, { events: recentEvents, totalElements: recentTotal, hasMore: hasMoreEvents, onLoadMore: handleLoadMoreActivity, isLoadingMore: isLoadingMoreActivity })))));
};
