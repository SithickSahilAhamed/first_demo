import {RegisterLink} from '../components/layout/DutyActions';
import {element,Fragment,localSignal,derive,observe,stable,reference,authState,themeState} from "../view";

import { routeNavigate } from '../navigation';
import { FolderKanban, Plus, MapPin, Calendar, Coins, Users, ChevronRight, RefreshCw, AlertCircle, ChevronLeft, CheckCircle2, Clock, Sparkles } from "../icons";
import { PageContainer } from '../components/layout/PageContainer';
import { PageHeader } from '../components/common/PageHeader';
import { SearchInput } from '../components/common/SearchInput';
import { FilterBar } from '../components/common/FilterBar';
import { StatusBadge } from '../components/common/StatusBadge';
import { EmptyState } from '../components/common/EmptyState';
import { Modal } from '../components/common/Modal';
import { projectService } from '../services/projectService';
import { userService } from '../services/userService';

// Helper to extract day name and formatted display date from YYYY-MM-DD
function getDayDetails(dateStr) {
    if (!dateStr || !/^\d{4}-\d{2}-\d{2}$/.test(dateStr))
        return null;
    const [y, m, d] = dateStr.split('-').map(Number);
    const date = new Date(y, m - 1, d);
    const days = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
    const months = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
    return {
        dayName: days[date.getDay()],
        displayDate: `${days[date.getDay()]}, ${d} ${months[m - 1]} ${y}`,
        shortDate: `${d} ${months[m - 1]} ${y}`,
    };
}
// Helper to compute inclusive calendar days duration
function getDurationDays(startStr, endStr) {
    if (!startStr || !endStr)
        return null;
    const [sy, sm, sd] = startStr.split('-').map(Number);
    const [ey, em, ed] = endStr.split('-').map(Number);
    const start = new Date(sy, sm - 1, sd);
    const end = new Date(ey, em - 1, ed);
    const diffTime = end.getTime() - start.getTime();
    if (diffTime < 0)
        return null;
    return Math.round(diffTime / (1000 * 60 * 60 * 24)) + 1; // inclusive days
}
export const ProjectsPage = () => {
    const navigate = routeNavigate();
    const { user, hasPermission } = authState();
    const [projects, setProjects] = localSignal([]);
    const [totalElements, setTotalElements] = localSignal(0);
    const [totalPages, setTotalPages] = localSignal(0);
    const [page, setPage] = localSignal(0);
    const pageSize = 8;
    const [search, setSearch] = localSignal('');
    const [statusFilter, setStatusFilter] = localSignal(new URLSearchParams(location.search).get('status')==='ACTIVE'?'ACTIVE':'ALL');
    const [typeFilter, setTypeFilter] = localSignal('ALL');
    const [loading, setLoading] = localSignal(true);
    const [error, setError] = localSignal(null);
    const [successToast, setSuccessToast] = localSignal(null);
    // New Project Modal State
    const [newProjectModal, setNewProjectModal] = localSignal(false);
    const [availablePms, setAvailablePms] = localSignal([]);
    const [submitting, setSubmitting] = localSignal(false);
    const [formErrors, setFormErrors] = localSignal({});
    const [createForm, setCreateForm] = localSignal({
        projectName: '',
        description: '',
        projectType: 'FIBER_OPTIC',
        clientName: '',
        region: '',
        state: '',
        district: '',
        primaryPincode: '',
        startDate: '',
        targetEndDate: '',
        budget: 0,
        projectManagerId: '',
    });
    const fetchProjects = stable(async () => {
        try {
            setLoading(true);
            setError(null);
                const res = await projectService.getProjects({
                    search: search.trim() || undefined,
                    status: statusFilter !== 'ALL' ? statusFilter : undefined,
                    projectType: typeFilter !== 'ALL' ? typeFilter : undefined,
                    page,
                    size: pageSize,
                });
        setProjects(res.content);
        setTotalElements(res.totalElements);
        setTotalPages(Math.max(1,res.totalPages));
    } catch(err) {
        setProjects([]);setTotalElements(0);setError(err.response?.data?.message||err.message);
    }
        finally {
            setLoading(false);
        }
    }, [search, statusFilter, typeFilter, page, pageSize]);
    observe(() => {
        fetchProjects();
    }, [fetchProjects]);
    // Sync when projects are created in other tabs or components
    observe(() => {
        const handleUpdate = () => {
            fetchProjects();
        };
        window.addEventListener('infrapulse_projects_updated', handleUpdate);
        return () => window.removeEventListener('infrapulse_projects_updated', handleUpdate);
    }, [fetchProjects]);
    const canCreate = user?.role === 'PLATFORM_ADMIN' || hasPermission('PROJECT_CREATE') || user?.role === 'PROJECT_MANAGER';
    // Date day details in modal
    const modalStartDay = derive(() => getDayDetails(createForm.startDate), [createForm.startDate]);
    const modalEndDay = derive(() => getDayDetails(createForm.targetEndDate), [createForm.targetEndDate]);
    const modalDuration = derive(() => getDurationDays(createForm.startDate, createForm.targetEndDate), [createForm.startDate, createForm.targetEndDate]);
    const applyQuickDuration = (daysToAdd) => {
        const baseStart = createForm.startDate || new Date().toISOString().split('T')[0];
        const [y, m, d] = baseStart.split('-').map(Number);
        const target = new Date(y, m - 1, d + daysToAdd - 1);
        const yStr = target.getFullYear();
        const mStr = String(target.getMonth() + 1).padStart(2, '0');
        const dStr = String(target.getDate()).padStart(2, '0');
        setCreateForm(prev => ({ ...prev, targetEndDate: `${yStr}-${mStr}-${dStr}` }));
    };
    const handleOpenCreateModal = async () => {
        setNewProjectModal(true);
        setFormErrors({});
        const today = new Date().toISOString().split('T')[0];
        const target = new Date(Date.now() + 180 * 86400000).toISOString().split('T')[0];
        setCreateForm({
            projectName: '',
            description: '',
            projectType: 'FIBER_OPTIC',
            clientName: 'Infrastructure Development Authority',
            region: 'Bengaluru South Corridor',
            state: 'Karnataka',
            district: 'Bengaluru Urban',
            primaryPincode: '560001',
            startDate: today,
            targetEndDate: target,
            budget: 25000000,
        projectManagerId: '',
        });
        try {
            const allUsers = await userService.getUsers();
            const pms = allUsers.filter((u) => u.role === 'PROJECT_MANAGER' && u.status === 'ACTIVE');
        setAvailablePms(pms);setCreateForm(prev=>({...prev,projectManagerId:pms[0]?.id||''}));
        }
        catch (e) {
        setAvailablePms([]);
        }
    };
    const validateForm = () => {
        const errors = {};
        if (!createForm.projectName.trim())
            errors.projectName = 'Project name is required';
        if (!createForm.clientName.trim())
            errors.clientName = 'Client authority name is required';
        if (!createForm.region.trim())
            errors.region = 'Region is required';
        if (!createForm.state.trim())
            errors.state = 'State is required';
        if (!createForm.district.trim())
            errors.district = 'District is required';
        if (!/^[1-9][0-9]{5}$/.test(createForm.primaryPincode.trim())) {
            errors.primaryPincode = 'PIN code must be a valid 6-digit postal code (e.g. 560001)';
        }
        if (!createForm.startDate)
            errors.startDate = 'Start date is required';
        if (!createForm.targetEndDate)
            errors.targetEndDate = 'Target end date is required';
        if (createForm.startDate && createForm.targetEndDate && createForm.startDate > createForm.targetEndDate) {
            errors.targetEndDate = 'Target completion date must not be before start date';
        }
        if (createForm.budget <= 0)
            errors.budget = 'Budget must be greater than zero';
        setFormErrors(errors);
        return Object.keys(errors).length === 0;
    };
    const handleCreateSubmit = async (e) => {
        e.preventDefault();
        if (!validateForm())
            return;
        try {
            setSubmitting(true);
        const createdProject = await projectService.createProject({
                    ...createForm,
                    projectName: createForm.projectName.trim(),
                    clientName: createForm.clientName.trim(),
                    region: createForm.region.trim(),
                    state: createForm.state.trim(),
                    district: createForm.district.trim(),
                    primaryPincode: createForm.primaryPincode.trim(),
                    projectManagerId: createForm.projectManagerId || undefined,
                });
            setNewProjectModal(false);
            setSuccessToast({
                code: createdProject.projectCode,
                message: `Project "${createdProject.projectName}" registered successfully in ${createdProject.district}, ${createdProject.state} (PIN: ${createdProject.primaryPincode}) with ₹${Number(createdProject.budget).toLocaleString('en-IN')} budget! Replicated in master portfolio.`,
            });
            setStatusFilter('ALL');
            setTypeFilter('ALL');
            setSearch('');
            setPage(0);
            await fetchProjects();
            // Scroll to top to see newly created card
            window.scrollTo({ top: 0, behavior: 'smooth' });
            setTimeout(() => setSuccessToast(null), 8000);
        }
        catch (err) {
            alert(err instanceof Error ? err.message : 'Failed to register project');
        }
        finally {
            setSubmitting(false);
        }
    };
    const filterOptions = [
        { label: 'All Projects', value: 'ALL' },
        { label: 'Planned', value: 'PLANNED' },
        { label: 'Active', value: 'ACTIVE' },
        { label: 'On Hold', value: 'ON_HOLD' },
        { label: 'Completed', value: 'COMPLETED' },
        { label: 'Cancelled', value: 'CANCELLED' },
    ];
    return (element(PageContainer, null,
        element(PageHeader, { title: "Infrastructure Projects", subtitle: "Open a project to manage its zones, contractors and work.", badge: element("span", { className: "px-2.5 py-1 text-xs font-semibold bg-blue-50 text-blue-700 rounded-full border border-blue-200 flex items-center gap-1.5" },
                element("span", { className: "w-2 h-2 rounded-full bg-blue-500 animate-pulse" }),
                totalElements,
                totalElements===1?' project':' projects'), actions: canCreate ? (element("button", { onClick: handleOpenCreateModal, className: "flex items-center gap-2 px-3.5 py-2 bg-[#2563EB] text-white shadow-[0_2px_8px_rgba(37,99,235,0.22)] rounded-lg text-xs font-semibold hover:bg-[#1D4ED8] transition-all shadow-sm" },
                element(Plus, { className: "w-4 h-4 text-blue-400" }),
                element("span", null, "Register Project"))) : undefined }),
        element('nav',{className:'ip-actions mb-5','aria-label':'Planning tools'},
            element(RegisterLink,{id:'packages',label:'Funding and packages'}),
            element(RegisterLink,{id:'notices',label:'Tender register'}),
            element(RegisterLink,{id:'extents',label:'Boundary review'})),
        successToast && (element("div", { className: "mb-6 p-4 bg-emerald-50 border border-emerald-300 rounded-xl shadow-sm text-emerald-900 flex items-start justify-between gap-3 animate-in fade-in" },
            element("div", { className: "flex items-center gap-3" },
                element(CheckCircle2, { className: "w-5 h-5 text-emerald-600 shrink-0" }),
                element("div", null,
                    element("p", { className: "font-bold text-sm" },
                        "Project Registered: ",
                        successToast.code),
                    element("p", { className: "text-xs text-emerald-800" }, successToast.message))),
            element("button", { onClick: () => setSuccessToast(null), className: "text-emerald-700 hover:text-emerald-900 text-xs font-semibold" }, "Dismiss"))),
        element("div", { className: "ip-project-tools flex flex-col md:flex-row items-stretch md:items-center justify-between gap-4 mb-6" },
            element(FilterBar, { options: filterOptions, selected: statusFilter, onSelect: (val) => { setStatusFilter(val); setPage(0); } }),
            element("div", { className: "flex flex-col sm:flex-row items-center gap-3" },
                element("select", { value: typeFilter, onChange: (e) => { setTypeFilter(e.target.value); setPage(0); }, className: "w-full sm:w-44 px-3 py-1.5 text-xs bg-white border border-surface-border rounded-lg text-ink-primary" },
                    element("option", { value: "ALL" }, "All Types"),
                    element("option", { value: "FIBER_OPTIC" }, "FIBER_OPTIC"),
                    element("option", { value: "TELECOM" }, "TELECOM"),
                    element("option", { value: "ROAD_INFRASTRUCTURE" }, "ROAD_INFRASTRUCTURE"),
                    element("option", { value: "UTILITY" }, "UTILITY"),
                    element("option", { value: "ELECTRICAL" }, "ELECTRICAL"),
                    element("option", { value: "OTHER" }, "OTHER")),
                element(SearchInput, { value: search, onChange: (val) => { setSearch(val); setPage(0); }, placeholder: "Search by code, PIN, name...", className: "w-full sm:w-64" }))),
        loading ? (element("div", { className: "flex flex-col items-center justify-center py-20 text-ink-muted" },
            element(RefreshCw, { className: "w-7 h-7 animate-spin text-blue-600 mb-2" }),
            element("p", { className: "text-xs font-medium" }, "Fetching infrastructure project registry..."))) : error ? (element("div", { className: "p-6 bg-red-50 border border-red-200 rounded-xl text-center max-w-lg mx-auto" },
            element(AlertCircle, { className: "w-8 h-8 text-red-500 mx-auto mb-2" }),
            element("p", { className: "text-xs font-bold text-red-900 mb-1" }, "Failed to Load Projects"),
            element("p", { className: "text-xs text-red-700 mb-3" }, error),
            element("button", { onClick: () => fetchProjects(), className: "px-3 py-1.5 bg-red-600 text-white rounded text-xs font-semibold hover:bg-red-700" }, "Retry"))) : projects.length === 0 ? (element(EmptyState, { icon: FolderKanban, title: "No Projects Match Filter", description: "Try broadening your search query or selecting a different status filter.", action: element("button", { onClick: () => { setSearch(''); setStatusFilter('ALL'); setTypeFilter('ALL'); setPage(0); }, className: "px-3.5 py-1.5 bg-slate-100 text-xs font-semibold rounded-lg hover:bg-slate-200" }, "Reset Filters") })) : (element(Fragment, null,
            element("div", { className: "grid grid-cols-1 md:grid-cols-2 gap-5 mb-6" }, projects.map((project) => (element("a", { key: project.id, "data-project-item": project.projectCode, href:`/projects/${project.id}`, className: "bg-white rounded-2xl p-5 border border-slate-200/90 shadow-card hover:shadow-card-hover hover:border-blue-400/70 transition-all cursor-pointer flex flex-col justify-between group" },
                element("div", null,
                    element("div", { className: "flex items-start justify-between gap-3 mb-2" },
                        element("div", { className: "space-y-1" },
                            element("div", { className: "flex items-center gap-2" },
                                element("span", { className: "text-[11px] font-mono text-blue-700 font-bold bg-blue-50 px-2 py-0.5 rounded border border-blue-200" }, project.projectCode),
                                element("span", { className: "text-[10px] font-semibold text-slate-500 bg-slate-100 px-1.5 py-0.5 rounded" }, project.projectType)),
                            element("h3", { className: "text-base font-bold text-ink-primary group-hover:text-blue-600 transition-colors" }, project.projectName),
                            element("p", { className: "text-[11px] text-ink-muted line-clamp-1" }, project.clientName)),
                        element(StatusBadge, { status: project.status, size: "sm" })),
                    element("div", { className: "flex flex-wrap items-center gap-4 text-xs text-ink-secondary mt-3 mb-4" },
                        element("span", { className: "flex items-center gap-1" },
                            element(MapPin, { className: "w-3.5 h-3.5 text-ink-muted" }),
                            element("span", null,
                                project.region,
                                " (PIN ",
                                project.primaryPincode,
                                ")")),
                        element("span", { className: "flex items-center gap-1" },
                            element(Calendar, { className: "w-3.5 h-3.5 text-ink-muted" }),
                            element("span", null,
                                "Due: ",
                                project.targetEndDate))),
                    element("div", { className: "space-y-1.5 mb-4 p-2.5 bg-slate-50 rounded-lg border border-slate-100 text-xs" },
                        element("div", { className: "flex items-center justify-between text-[11px]" },
                            element("span", { className: "text-ink-secondary font-medium" }, "Work Progress"),
                            element("span", { className: "font-bold text-ink-primary" },
                                project.progressPercentage.toFixed(1),
                                "%")),
                        element("div", { className: "w-full bg-slate-200 rounded-full h-1.5 overflow-hidden" },
                            element("div", { className: "h-full rounded-full bg-blue-600 transition-all duration-500", style: { width: `${project.progressPercentage}%` } })),
                        element("p", { className: "text-[10px] text-ink-muted italic" }, "Progress across assigned work."))),
                element("div", { className: "pt-3 border-t border-slate-100 flex items-center justify-between text-xs text-ink-secondary" },
                    element("div", { className: "flex items-center gap-4" },
                        element("span", { className: "flex items-center gap-1" },
                            element(Users, { className: "w-3.5 h-3.5 text-ink-muted" }),
                            element("span", null,
                                element("strong", null, project.associatedVendorsCount),
                                " Vendors")),
                        element("span", { className: "flex items-center gap-1" },
                            element(Coins, { className: "w-3.5 h-3.5 text-ink-muted" }),
                            element("span", null,
                                "\u20B9",
                                project.budget==null?'Restricted':Number(project.budget).toLocaleString('en-IN', { maximumFractionDigits: 0 })))),
                    element("span", { className: "text-blue-600 font-semibold group-hover:translate-x-0.5 transition-transform flex items-center gap-0.5 text-xs" },
                        "Open project ",
                        element(ChevronRight, { className: "w-3.5 h-3.5" }))))))),
            totalPages > 1 && (element("div", { className: "flex items-center justify-between pt-4 border-t border-surface-border text-xs text-ink-secondary" },
                element("span", null,
                    "Showing ",
                    element("strong", null, page * pageSize + 1),
                    " to",
                    ' ',
                    element("strong", null, Math.min((page + 1) * pageSize, totalElements)),
                    " of",
                    ' ',
                    element("strong", null, totalElements),
                    " projects"),
                element("div", { className: "flex items-center gap-2" },
                    element("button", { disabled: page === 0, onClick: () => setPage((p) => Math.max(0, p - 1)), className: "px-2.5 py-1.5 border border-surface-border rounded-lg bg-white disabled:opacity-40 disabled:cursor-not-allowed hover:bg-slate-50 flex items-center gap-1" },
                        element(ChevronLeft, { className: "w-3.5 h-3.5" }),
                        element("span", null, "Previous")),
                    element("span", { className: "px-2 font-medium" },
                        "Page ",
                        page + 1,
                        " of ",
                        totalPages),
                    element("button", { disabled: page >= totalPages - 1, onClick: () => setPage((p) => p + 1), className: "px-2.5 py-1.5 border border-surface-border rounded-lg bg-white disabled:opacity-40 disabled:cursor-not-allowed hover:bg-slate-50 flex items-center gap-1" },
                        element("span", null, "Next"),
                        element(ChevronRight, { className: "w-3.5 h-3.5" }))))))),
        element(Modal, { isOpen: newProjectModal, onClose: () => setNewProjectModal(false), title: "Register New Infrastructure Project", subtitle: "Provision an enterprise infrastructure corridor with real database persistence." },
            element("form", { onSubmit: handleCreateSubmit, className: "space-y-3.5 text-xs max-h-[75vh] overflow-y-auto pr-1" },
                element("div", null,
                    element("label", { className: "block font-semibold text-ink-primary mb-1" }, "Project Name *"),
                    element("input", { type: "text", placeholder: "e.g. Chennai Fiber Network Expansion", value: createForm.projectName, onChange: (e) => setCreateForm({ ...createForm, projectName: e.target.value }), className: `w-full px-3 py-2 border rounded-lg outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-600 ${formErrors.projectName ? 'border-red-500 bg-red-50' : 'border-surface-border'}` }),
                    formErrors.projectName && element("p", { className: "text-[11px] text-red-600 mt-0.5" }, formErrors.projectName)),
                element("div", null,
                    element("label", { className: "block font-semibold text-ink-primary mb-1" }, "Description"),
                    element("textarea", { rows: 2, placeholder: "Operational corridor scope and deployment specifics...", value: createForm.description, onChange: (e) => setCreateForm({ ...createForm, description: e.target.value }), className: "w-full px-3 py-2 border border-surface-border rounded-lg outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-600" })),
                element("div", { className: "grid grid-cols-2 gap-3" },
                    element("div", null,
                        element("label", { className: "block font-semibold text-ink-primary mb-1" }, "Project Category *"),
                        element("select", { value: createForm.projectType, onChange: (e) => setCreateForm({ ...createForm, projectType: e.target.value }), className: "w-full px-3 py-2 border border-surface-border rounded-lg outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-600 cursor-pointer" },
                            element("option", { value: "FIBER_OPTIC" }, "FIBER_OPTIC"),
                            element("option", { value: "TELECOM" }, "TELECOM"),
                            element("option", { value: "ROAD_INFRASTRUCTURE" }, "ROAD_INFRASTRUCTURE"),
                            element("option", { value: "UTILITY" }, "UTILITY"),
                            element("option", { value: "ELECTRICAL" }, "ELECTRICAL"),
                            element("option", { value: "OTHER" }, "OTHER"))),
                    element("div", null,
                        element("label", { className: "block font-semibold text-ink-primary mb-1" }, "Client Authority *"),
                        element("input", { type: "text", placeholder: "e.g. Infrastructure Development Authority", value: createForm.clientName, onChange: (e) => setCreateForm({ ...createForm, clientName: e.target.value }), className: `w-full px-3 py-2 border rounded-lg outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-600 ${formErrors.clientName ? 'border-red-500 bg-red-50' : 'border-surface-border'}` }),
                        formErrors.clientName && element("p", { className: "text-[11px] text-red-600 mt-0.5" }, formErrors.clientName))),
                element("div", { className: "grid grid-cols-3 gap-3" },
                    element("div", null,
                        element("label", { className: "block font-semibold text-ink-primary mb-1" }, "Region *"),
                        element("input", { type: "text", placeholder: "e.g. Chennai North", value: createForm.region, onChange: (e) => setCreateForm({ ...createForm, region: e.target.value }), className: `w-full px-3 py-2 border rounded-lg outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-600 ${formErrors.region ? 'border-red-500 bg-red-50' : 'border-surface-border'}` }),
                        formErrors.region && element("p", { className: "text-[11px] text-red-600 mt-0.5" }, formErrors.region)),
                    element("div", null,
                        element("label", { className: "block font-semibold text-ink-primary mb-1" }, "District *"),
                        element("input", { type: "text", placeholder: "e.g. Chennai", value: createForm.district, onChange: (e) => setCreateForm({ ...createForm, district: e.target.value }), className: `w-full px-3 py-2 border rounded-lg outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-600 ${formErrors.district ? 'border-red-500 bg-red-50' : 'border-surface-border'}` }),
                        formErrors.district && element("p", { className: "text-[11px] text-red-600 mt-0.5" }, formErrors.district)),
                    element("div", null,
                        element("label", { className: "block font-semibold text-ink-primary mb-1" }, "State *"),
                        element("input", { type: "text", placeholder: "e.g. Tamil Nadu", value: createForm.state, onChange: (e) => setCreateForm({ ...createForm, state: e.target.value }), className: `w-full px-3 py-2 border rounded-lg outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-600 ${formErrors.state ? 'border-red-500 bg-red-50' : 'border-surface-border'}` }),
                        formErrors.state && element("p", { className: "text-[11px] text-red-600 mt-0.5" }, formErrors.state))),
                element("div", { className: "grid grid-cols-2 gap-3" },
                    element("div", null,
                        element("label", { className: "block font-semibold text-ink-primary mb-1" }, "Postal PIN Code (6 digits) *"),
                        element("input", { type: "text", placeholder: "e.g. 600001", maxLength: 6, value: createForm.primaryPincode, onChange: (e) => setCreateForm({ ...createForm, primaryPincode: e.target.value.replace(/\D/g, '') }), className: `w-full px-3 py-2 border rounded-lg font-mono outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-600 ${formErrors.primaryPincode ? 'border-red-500 bg-red-50' : 'border-surface-border'}` }),
                        formErrors.primaryPincode && element("p", { className: "text-[11px] text-red-600 mt-0.5" }, formErrors.primaryPincode)),
                    element("div", null,
                        element("label", { className: "block font-semibold text-ink-primary mb-1" }, "Budget (\u20B9 INR) *"),
                        element("input", { type: "number", min: "1", value: createForm.budget, onChange: (e) => setCreateForm({ ...createForm, budget: parseFloat(e.target.value) || 0 }), className: `w-full px-3 py-2 border rounded-lg outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-600 font-mono ${formErrors.budget ? 'border-red-500 bg-red-50' : 'border-surface-border'}` }),
                        formErrors.budget && element("p", { className: "text-[11px] text-red-600 mt-0.5" }, formErrors.budget))),
                element("div", { className: "p-3 bg-slate-50/90 rounded-xl border border-slate-200/80 space-y-2.5" },
                    element("div", { className: "flex items-center justify-between" },
                        element("span", { className: "font-semibold text-ink-primary flex items-center gap-1.5 text-xs" },
                            element(Calendar, { className: "w-4 h-4 text-blue-600" }),
                            "Project Timeline & Schedule"),
                        element("span", { className: "text-[11px] text-ink-muted" }, "Calculates calendar days automatically")),
                    element("div", { className: "grid grid-cols-2 gap-3" },
                        element("div", null,
                            element("label", { className: "block font-semibold text-ink-primary mb-1" }, "Planned Start Date *"),
                            element("input", { type: "date", value: createForm.startDate, onChange: (e) => setCreateForm({ ...createForm, startDate: e.target.value }), className: `w-full px-3 py-2 bg-white border rounded-lg font-mono text-xs outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-600 ${formErrors.startDate ? 'border-red-500 bg-red-50' : 'border-surface-border'}` }),
                            modalStartDay && (element("div", { className: "mt-1 flex items-center gap-1 text-[11px] text-blue-700 font-medium" },
                                element(Clock, { className: "w-3 h-3 text-blue-600 shrink-0" }),
                                element("span", null, modalStartDay.displayDate))),
                            formErrors.startDate && element("p", { className: "text-[11px] text-red-600 mt-0.5" }, formErrors.startDate)),
                        element("div", null,
                            element("label", { className: "block font-semibold text-ink-primary mb-1" }, "Target End Date *"),
                            element("input", { type: "date", value: createForm.targetEndDate, onChange: (e) => setCreateForm({ ...createForm, targetEndDate: e.target.value }), className: `w-full px-3 py-2 bg-white border rounded-lg font-mono text-xs outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-600 ${formErrors.targetEndDate ? 'border-red-500 bg-red-50' : 'border-surface-border'}` }),
                            modalEndDay && (element("div", { className: "mt-1 flex items-center gap-1 text-[11px] text-blue-700 font-medium" },
                                element(Clock, { className: "w-3 h-3 text-blue-600 shrink-0" }),
                                element("span", null, modalEndDay.displayDate))),
                            formErrors.targetEndDate && element("p", { className: "text-[11px] text-red-600 mt-0.5" }, formErrors.targetEndDate))),
                    element("div", { className: "pt-2 border-t border-slate-200/60 flex flex-wrap items-center justify-between gap-2" },
                        element("div", { className: "flex items-center gap-1.5" },
                            element("span", { className: "text-[11px] text-ink-muted" }, "Quick Timeline:"),
                            [
                                { days: 90, label: '+90 Days (3 mo)' },
                                { days: 180, label: '+180 Days (6 mo)' },
                                { days: 365, label: '+365 Days (1 yr)' },
                            ].map((preset) => (element("button", { key: preset.days, type: "button", onClick: () => applyQuickDuration(preset.days), className: "px-2 py-0.5 text-[10px] font-semibold bg-white border border-slate-200 text-slate-700 rounded hover:bg-blue-50 hover:border-blue-300 hover:text-blue-800 transition-colors" }, preset.label)))),
                        modalDuration !== null && (element("div", { className: "px-2 py-0.5 rounded bg-blue-50 border border-blue-200 text-blue-800 text-[11px] font-semibold flex items-center gap-1" },
                            element(Sparkles, { className: "w-3.5 h-3.5 text-blue-600" }),
                            element("span", null,
                                element("strong", null,
                                    modalDuration,
                                    " Calendar Days")))))),
                element("div", null,
                    element("label", { className: "block font-semibold text-ink-primary mb-1" }, "Designate Project Manager (Optional)"),
                    element("select", { value: createForm.projectManagerId, onChange: (e) => setCreateForm({ ...createForm, projectManagerId: e.target.value }), className: "w-full px-3 py-2 border border-surface-border rounded-lg outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-600 cursor-pointer" },
                        element("option", { value: "" }, "-- Designate Later --"),
                        availablePms.map((pm) => (element("option", { key: pm.id, value: pm.id },
                            pm.fullName,
                            " (",
                            pm.email,
                            ")"))))),
                element("div", { className: "flex justify-end gap-2 pt-3 border-t border-slate-200" },
                    element("button", { type: "button", onClick: () => setNewProjectModal(false), className: "px-3.5 py-2 text-ink-secondary hover:text-ink-primary font-medium text-xs" }, "Cancel"),
                    element("button", { type: "submit", disabled: submitting, className: "px-4 py-2 bg-[#2563EB] text-white shadow-[0_2px_8px_rgba(37,99,235,0.22)] rounded-lg font-semibold hover:bg-[#1D4ED8] disabled:opacity-50 flex items-center gap-1.5 shadow-sm text-xs" },
                        submitting && element(RefreshCw, { className: "w-3.5 h-3.5 animate-spin" }),
                        element("span", null, submitting ? 'Registering Corridor...' : 'Register Project')))))));
};
