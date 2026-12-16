import {RegisterLink} from '../components/layout/DutyActions';
import {element,Fragment,localSignal,derive,observe,stable,reference,authState,themeState} from "../view";

import { routeParams, routeNavigate, Link } from '../navigation';
import { ArrowLeft, Calendar, UserCheck, Building2, Plus, AlertCircle, Trash2, CheckCircle2, History, ShieldCheck, RefreshCw, Edit, MapPin, ChevronRight } from "../icons";
import { PageContainer } from '../components/layout/PageContainer';
import { PageHeader } from '../components/common/PageHeader';
import { StatusBadge } from '../components/common/StatusBadge';
import { Modal } from '../components/common/Modal';
import { projectService } from '../services/projectService';
import { vendorService } from '../services/vendorService';
import { userService } from '../services/userService';

import { workZoneService } from '../services/workZoneService';
export const ProjectDetailPage = () => {
    const { id } = routeParams();
    const navigate = routeNavigate();
    const { user } = authState();
    const [project, setProject] = localSignal(null);
    const [workZones, setWorkZones] = localSignal([]);
    const [loading, setLoading] = localSignal(true);
    const [error, setError] = localSignal(null);
    // Modals state
    const [isStatusModalOpen, setIsStatusModalOpen] = localSignal(false);
    const [selectedStatus, setSelectedStatus] = localSignal('ACTIVE');
    const [statusReason, setStatusReason] = localSignal('');
    const [statusSubmitting, setStatusSubmitting] = localSignal(false);
    const [isAssignModalOpen, setIsAssignModalOpen] = localSignal(false);
    const [availableManagers, setAvailableManagers] = localSignal([]);
    const [selectedManagerId, setSelectedManagerId] = localSignal('');
    const [assignSubmitting, setAssignSubmitting] = localSignal(false);
    const [isAssociateModalOpen, setIsAssociateModalOpen] = localSignal(false);
    const [activeVendors, setActiveVendors] = localSignal([]);
    const [selectedVendorId, setSelectedVendorId] = localSignal('');
    const [associationNotes, setAssociationNotes] = localSignal('');
    const [associateSubmitting, setAssociateSubmitting] = localSignal(false);
    const [vendorToRemove, setVendorToRemove] = localSignal(null);
    const [removeSubmitting, setRemoveSubmitting] = localSignal(false);
    const [isEditModalOpen, setIsEditModalOpen] = localSignal(false);
    const [editForm, setEditForm] = localSignal({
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
    });
    const [editSubmitting, setEditSubmitting] = localSignal(false);
    const fetchProjectDetails = stable(async () => {
        if (!id)
            return;
        try {
            setLoading(true);
            setError(null);
            const data = await projectService.getProjectById(id);
            setProject(data);
            setSelectedStatus(data.status);
            setEditForm({
                projectName: data.projectName,
                description: data.description || '',
                projectType: data.projectType,
                clientName: data.clientName,
                region: data.region,
                state: data.state,
                district: data.district,
                primaryPincode: data.primaryPincode,
                startDate: data.startDate,
                targetEndDate: data.targetEndDate,
                budget: data.budget,
            });
            // Fetch linked work zones
        setWorkZones((await workZoneService.getWorkZones({projectId:data.id,size:100})).content);
        }
        catch (err) {
                const msg = err instanceof Error ? err.message : 'Failed to load project details';
                setError(msg);
        }
        finally {
            setLoading(false);
        }
    }, [id]);
    observe(() => {
        fetchProjectDetails();
    }, [fetchProjectDetails]);
    const isAdmin = user?.role === 'PLATFORM_ADMIN';
    const isAssignedPm = user?.role === 'PROJECT_MANAGER' && project?.projectManager?.id === user?.id;
    const canManage = isAdmin || isAssignedPm;
    // Open assign manager modal: fetch project managers
    const handleOpenAssignModal = async () => {
        setIsAssignModalOpen(true);
        try {
            const users = await userService.getUsers();
            const pms = users.filter((u) => u.role === 'PROJECT_MANAGER' && u.status === 'ACTIVE');
            setAvailableManagers(pms);
            if (pms.length > 0) {
                setSelectedManagerId(pms[0].id);
            }
        }
        catch (err) {
            console.error('Failed to load project managers', err);
        }
    };
    const handleAssignManager = async (e) => {
        e.preventDefault();
        if (!id || !selectedManagerId)
            return;
        try {
            setAssignSubmitting(true);
            await projectService.assignManager(id, { managerId: selectedManagerId });
            setIsAssignModalOpen(false);
            await fetchProjectDetails();
        }
        catch (err) {
            alert(err instanceof Error ? err.message : 'Failed to assign project manager');
        }
        finally {
            setAssignSubmitting(false);
        }
    };
    // Open status modal
    const handleUpdateStatus = async (e) => {
        e.preventDefault();
        if (!id)
            return;
        try {
            setStatusSubmitting(true);
            await projectService.updateProjectStatus(id, {
                status: selectedStatus,
                reason: statusReason,
            });
            setIsStatusModalOpen(false);
            setStatusReason('');
            await fetchProjectDetails();
        }
        catch (err) {
            alert(err instanceof Error ? err.message : 'Failed to update project status');
        }
        finally {
            setStatusSubmitting(false);
        }
    };
    // Open associate vendor modal
    const handleOpenAssociateModal = async () => {
        setIsAssociateModalOpen(true);
        try {
            const res = await vendorService.getVendors({ status: 'ACTIVE', size: 50 });
            setActiveVendors(res.content);
            if (res.content.length > 0) {
                setSelectedVendorId(res.content[0].id);
            }
        }
        catch (err) {
            console.error('Failed to load active vendors', err);
        }
    };
    const handleAssociateVendor = async (e) => {
        e.preventDefault();
        if (!id || !selectedVendorId)
            return;
        try {
            setAssociateSubmitting(true);
            await projectService.associateVendor(id, {
                vendorId: selectedVendorId,
                notes: associationNotes,
            });
            setIsAssociateModalOpen(false);
            setAssociationNotes('');
            await fetchProjectDetails();
        }
        catch (err) {
            alert(err instanceof Error ? err.message : 'Failed to associate vendor');
        }
        finally {
            setAssociateSubmitting(false);
        }
    };
    const handleRemoveAssociation = async () => {
        if (!id || !vendorToRemove)
            return;
        try {
            setRemoveSubmitting(true);
            await projectService.removeVendorAssociation(id, vendorToRemove);
            setVendorToRemove(null);
            await fetchProjectDetails();
        }
        catch (err) {
            alert(err instanceof Error ? err.message : 'Failed to deactivate vendor association');
        }
        finally {
            setRemoveSubmitting(false);
        }
    };
    const handleEditSubmit = async (e) => {
        e.preventDefault();
        if (!id)
            return;
        try {
            setEditSubmitting(true);
            await projectService.updateProject(id, editForm);
            setIsEditModalOpen(false);
            await fetchProjectDetails();
        }
        catch (err) {
            alert(err instanceof Error ? err.message : 'Failed to update project');
        }
        finally {
            setEditSubmitting(false);
        }
    };
    if (loading) {
        return (element(PageContainer, null,
            element("div", { className: "flex flex-col items-center justify-center py-20 text-ink-muted" },
                element(RefreshCw, { className: "w-8 h-8 animate-spin text-blue-600 mb-3" }),
                element("p", { className: "text-sm font-medium" }, "Retrieving project dossier..."))));
    }
    if (error || !project) {
        return (element(PageContainer, null,
            element("div", { className: "bg-red-50 border border-red-200 rounded-xl p-6 text-center max-w-lg mx-auto mt-10" },
                element(AlertCircle, { className: "w-10 h-10 text-red-500 mx-auto mb-3" }),
                element("h2", { className: "text-base font-bold text-red-900 mb-1" }, "Project Not Accessible"),
                element("p", { className: "text-xs text-red-700 mb-4" }, error || 'Project record does not exist or access is restricted by policy.'),
                element("button", { onClick: () => navigate('/projects'), className: "px-4 py-2 bg-[#2563EB] text-white shadow-[0_2px_8px_rgba(37,99,235,0.22)] rounded-lg text-xs font-semibold hover:bg-[#1D4ED8]" }, "Return to Projects"))));
    }
    return (element(PageContainer, null,
        element("div", { className: "mb-4" },
            element(Link, { to: "/projects", className: "inline-flex items-center gap-1.5 text-xs font-medium text-ink-muted hover:text-blue-600 transition-colors" },
                element(ArrowLeft, { className: "w-3.5 h-3.5" }),
                element("span", null, "Back to Projects Registry"))),
            element(PageHeader, { title: project.projectName, subtitle: project.description || 'Review the project scope, site activity and contractors.', badge: element("div", { className: "flex items-center gap-2" },
                element("span", { className: "px-2.5 py-1 text-xs font-mono font-bold bg-blue-50 text-blue-800 rounded-md border border-blue-200" }, project.projectCode),
                element(StatusBadge, { status: project.status, size: "sm" })), actions: element("div", { className: "flex flex-wrap items-center gap-2" },
                canManage && (element("button", { onClick: () => setIsEditModalOpen(true), className: "flex items-center gap-1.5 px-3 py-1.5 bg-white border border-slate-300 text-ink-primary rounded-lg text-xs font-semibold hover:bg-slate-50 transition-all shadow-sm" },
                    element(Edit, { className: "w-3.5 h-3.5 text-ink-muted" }),
                    element("span", null, "Edit Project"))),
                canManage && (element("button", { onClick: () => setIsStatusModalOpen(true), className: "flex items-center gap-1.5 px-3 py-1.5 bg-white border border-slate-300 text-ink-primary rounded-lg text-xs font-semibold hover:bg-slate-50 transition-all shadow-sm" },
                    element(RefreshCw, { className: "w-3.5 h-3.5 text-ink-muted" }),
                    element("span", null, "Change Status"))),
                isAdmin && (element("button", { onClick: handleOpenAssignModal, className: "flex items-center gap-1.5 px-3 py-1.5 bg-white border border-slate-300 text-ink-primary rounded-lg text-xs font-semibold hover:bg-slate-50 transition-all shadow-sm" },
                    element(UserCheck, { className: "w-3.5 h-3.5 text-blue-600" }),
                    element("span", null, "Assign PM"))),
                canManage && (element("button", { onClick: handleOpenAssociateModal, className: "flex items-center gap-1.5 px-3.5 py-1.5 bg-[#2563EB] text-white shadow-[0_2px_8px_rgba(37,99,235,0.22)] rounded-lg text-xs font-semibold hover:bg-[#1D4ED8] transition-all shadow-sm" },
                    element(Plus, { className: "w-3.5 h-3.5 text-blue-400" }),
                    element("span", null, "Associate Vendor")))) }),
        element('nav',{className:'ip-actions mb-6','aria-label':'Project workflow'},
            [['packages','Funding and packages'],['notices','Tender register'],['orders','Work orders'],
             ['execution','Dispatch and progress'],['delivery','Inspection and bills']].map(([route,label])=>
                element(RegisterLink,{key:route,id:route,projectId:project.id,label}))),
        element("div", { className: "grid grid-cols-1 lg:grid-cols-3 gap-6 mb-8" },
            element("div", { className: "lg:col-span-2 space-y-6" },
                element("div", { className: "bg-white rounded-xl p-5 border border-surface-border shadow-card" },
                    element("h3", { className: "text-sm font-bold text-ink-primary mb-4 flex items-center gap-2" },
                        element(Building2, { className: "w-4 h-4 text-blue-600" }),
                        element("span", null, "Project Specifications")),
                    element("div", { className: "grid grid-cols-2 sm:grid-cols-3 gap-4 text-xs" },
                        element("div", { className: "p-3 bg-slate-50 rounded-lg" },
                            element("span", { className: "text-ink-muted block text-[11px]" }, "Infrastructure Type"),
                            element("span", { className: "font-bold text-ink-primary mt-0.5 block" }, project.projectType)),
                        element("div", { className: "p-3 bg-slate-50 rounded-lg" },
                            element("span", { className: "text-ink-muted block text-[11px]" }, "Client Authority"),
                            element("span", { className: "font-bold text-ink-primary mt-0.5 block" }, project.clientName)),
                        element("div", { className: "p-3 bg-slate-50 rounded-lg" },
                            element("span", { className: "text-ink-muted block text-[11px]" }, "Primary PIN Code"),
                            element("span", { className: "font-mono font-bold text-blue-700 mt-0.5 block" }, project.primaryPincode)),
                        element("div", { className: "p-3 bg-slate-50 rounded-lg" },
                            element("span", { className: "text-ink-muted block text-[11px]" }, "Region & State"),
                            element("span", { className: "font-semibold text-ink-primary mt-0.5 block" },
                                project.region,
                                ", ",
                                project.state)),
                        element("div", { className: "p-3 bg-slate-50 rounded-lg" },
                            element("span", { className: "text-ink-muted block text-[11px]" }, "Operational District"),
                            element("span", { className: "font-semibold text-ink-primary mt-0.5 block" }, project.district)),
                        element("div", { className: "p-3 bg-slate-50 rounded-lg" },
                            element("span", { className: "text-ink-muted block text-[11px]" }, "Total Budget"),
                            element("span", { className: "font-bold text-blue-800 mt-0.5 block" },
                                "\u20B9",
                                project.budget==null?'Restricted':Number(project.budget).toLocaleString('en-IN', { minimumFractionDigits: 2 })))),
                    element("div", { className: "mt-5 pt-4 border-t border-slate-100 flex flex-wrap items-center justify-between gap-4 text-xs" },
                        element("div", { className: "flex items-center gap-2" },
                            element(Calendar, { className: "w-4 h-4 text-ink-muted" }),
                            element("span", { className: "text-ink-secondary" },
                                "Schedule: ",
                                element("strong", null, project.startDate),
                                " \u2192 ",
                                element("strong", null, project.targetEndDate))),
                        project.actualEndDate && (element("div", { className: "text-xs text-emerald-700 font-semibold flex items-center gap-1" },
                            element(CheckCircle2, { className: "w-3.5 h-3.5" }),
                            element("span", null,
                                "Completed on ",
                                project.actualEndDate))))),
                element("div", { className: "bg-white rounded-xl p-5 border border-surface-border shadow-card" },
                    element("div", { className: "flex items-center justify-between mb-4" },
                        element("div", null,
                            element("h3", { className: "text-sm font-bold text-ink-primary flex items-center gap-2" },
                                element(Building2, { className: "w-4 h-4 text-blue-600" }),
                                element("span", null,
                                    "Associated Contractors & Vendors (",
                                    project.associatedVendors.filter(v => v.associationStatus === 'ACTIVE').length,
                                    ")")),
                            element("p", { className: "text-xs text-ink-muted mt-0.5" }, "Empanelled contractors approved for works within this corridor.")),
                        canManage && (element("button", { onClick: handleOpenAssociateModal, className: "px-2.5 py-1 text-xs font-semibold text-blue-700 bg-blue-50 border border-blue-200 rounded-lg hover:bg-blue-100 transition-colors" }, "+ Add Vendor"))),
                    project.associatedVendors.length === 0 ? (element("div", { className: "py-8 text-center bg-slate-50 rounded-lg border border-slate-200" },
                        element(Building2, { className: "w-8 h-8 text-ink-muted mx-auto mb-2 opacity-50" }),
                        element("p", { className: "text-xs font-semibold text-ink-primary" }, "No Vendors Associated Yet"),
                        element("p", { className: "text-[11px] text-ink-muted mt-0.5" }, "Associate active contractors to enable upcoming PIN-code parcel work allocation."))) : (element("div", { className: "divide-y divide-slate-100 border border-slate-200 rounded-lg overflow-hidden" }, project.associatedVendors.map((assoc) => (element("div", { key: assoc.id, className: "p-3.5 bg-white hover:bg-slate-50 transition-colors flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3" },
                        element("div", null,
                            element("div", { className: "flex items-center gap-2" },
                                element(Link, { to: `/vendors/${assoc.vendorId}`, className: "font-bold text-sm text-ink-primary hover:text-blue-600 transition-colors" }, assoc.companyName),
                                element("span", { className: "font-mono text-[10px] font-bold text-blue-700 bg-blue-50 px-1.5 py-0.5 rounded border border-blue-200" }, assoc.vendorCode),
                                element("span", { className: `px-2 py-0.5 rounded text-[10px] font-bold ${assoc.associationStatus === 'ACTIVE'
                                        ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                                        : 'bg-slate-100 text-slate-500 border border-slate-200'}` }, assoc.associationStatus)),
                            element("div", { className: "flex flex-wrap items-center gap-3 text-[11px] text-ink-muted mt-1" },
                                element("span", null,
                                    "Contact: ",
                                    element("strong", null, assoc.contactPerson),
                                    " (",
                                    assoc.phoneNumber,
                                    ")"),
                                element("span", null, "\u2022"),
                                element("span", null,
                                    "Associated: ",
                                    new Date(assoc.associatedAt).toLocaleDateString()),
                                assoc.notes && (element(Fragment, null,
                                    element("span", null, "\u2022"),
                                    element("span", { className: "italic" },
                                        "\"",
                                        assoc.notes,
                                        "\"")))),
                            element("div", { className: "flex flex-wrap gap-1 mt-2" }, assoc.serviceCategories.map((cat) => (element("span", { key: cat, className: "text-[9px] font-semibold bg-slate-100 text-slate-700 px-1.5 py-0.5 rounded" }, cat))))),
                        canManage && assoc.associationStatus === 'ACTIVE' && (element("button", { onClick: () => setVendorToRemove(assoc.vendorId), className: "px-2 py-1 text-xs text-red-600 hover:text-red-800 hover:bg-red-50 rounded transition-colors flex items-center gap-1", title: "Deactivate Association" },
                            element(Trash2, { className: "w-3.5 h-3.5" }),
                            element("span", null, "Deactivate"))))))))),
                element("div", { className: "bg-white rounded-xl p-5 border border-surface-border shadow-card" },
                    element("div", { className: "flex items-center justify-between mb-4" },
                        element("div", null,
                            element("h3", { className: "text-sm font-bold text-ink-primary flex items-center gap-2" },
                                element(MapPin, { className: "w-4 h-4 text-blue-600" }),
                                element("span", null,
                                    "Linked Geographical Work Zones (",
                                    workZones.length,
                                    ")")),
                            element("p", { className: "text-xs text-ink-muted mt-0.5" }, "PIN-code mapped operational sectors and work parcels linked to this project corridor.")),
                        element(Link, { to: `/work-zones?search=${project.projectCode}`, className: "px-2.5 py-1 text-xs font-semibold text-blue-700 bg-blue-50 border border-blue-200 rounded-lg hover:bg-blue-100 transition-colors flex items-center gap-1" },
                            element("span", null, "View on GIS Map"),
                            element(ChevronRight, { className: "w-3.5 h-3.5" }))),
                    workZones.length === 0 ? (element("div", { className: "py-8 text-center bg-slate-50 rounded-lg border border-slate-200" },
                        element(MapPin, { className: "w-8 h-8 text-ink-muted mx-auto mb-2 opacity-50" }),
                        element("p", { className: "text-xs font-semibold text-ink-primary" }, "No Work Zones Registered Yet"),
                        element("p", { className: "text-[11px] text-ink-muted mt-0.5" }, "Register operational parcels to coordinate vendor assignments and trenching boundaries."))) : (element("div", { className: "grid grid-cols-1 sm:grid-cols-2 gap-3" }, workZones.map((z) => (element("div", { key: z.id, className: "p-3.5 rounded-lg border border-slate-200 bg-slate-50/50 hover:bg-slate-50 transition-colors flex flex-col justify-between" },
                        element("div", null,
                            element("div", { className: "flex items-start justify-between gap-2 mb-1.5" },
                                element("span", { className: "font-mono text-[10px] font-bold text-blue-700 bg-blue-50 px-1.5 py-0.5 rounded border border-blue-200" }, z.zoneCode),
                                element(StatusBadge, { status: z.status, size: "sm" })),
                            element("h4", { className: "text-xs font-bold text-ink-primary" }, z.zoneName),
                            element("p", { className: "text-[11px] text-ink-muted mt-1" },
                                z.locality,
                                ", ",
                                z.district)),
                        element("div", { className: "mt-3 pt-2 border-t border-slate-200/60 flex items-center justify-between text-[11px]" },
                            element("span", { className: "font-mono text-slate-600" },
                                "PIN: ",
                                z.pincode),
                            element("span", { className: "font-semibold text-blue-700" },
                                z.activeAssignmentsCount,
                                " tasks"))))))))),
            element("div", { className: "space-y-6" },
                element("div", { className: "bg-white rounded-xl p-5 border border-surface-border shadow-card" },
                    element("div", { className: "flex items-center justify-between mb-3" },
                        element("h3", { className: "text-sm font-bold text-ink-primary flex items-center gap-2" },
                            element(UserCheck, { className: "w-4 h-4 text-blue-600" }),
                            element("span", null, "Primary Project Manager")),
                        isAdmin && (element("button", { onClick: handleOpenAssignModal, className: "text-xs text-blue-600 hover:text-blue-700 font-semibold" }, "Change"))),
                    project.projectManager ? (element("div", { className: "p-3 bg-slate-50 rounded-lg border border-slate-200 text-xs" },
                        element("p", { className: "font-bold text-sm text-ink-primary" }, project.projectManager.fullName),
                        element("p", { className: "text-ink-secondary text-[11px] mt-0.5" }, project.projectManager.email),
                        element("div", { className: "mt-2 pt-2 border-t border-slate-200 flex items-center justify-between text-[11px]" },
                            element("span", { className: "text-ink-muted" }, "Designated Role"),
                            element("span", { className: "font-mono font-semibold text-blue-800" }, project.projectManager.role)))) : (element("div", { className: "p-4 text-center bg-amber-50/60 rounded-lg border border-amber-200 text-xs text-amber-800" },
                        element("p", { className: "font-semibold" }, "No Project Manager Designated"),
                        element("p", { className: "text-[11px] text-amber-700 mt-1" }, "Authorized admins may assign a Project Manager."),
                        isAdmin && (element("button", { onClick: handleOpenAssignModal, className: "mt-2.5 px-3 py-1 bg-amber-700 text-white rounded text-xs font-semibold hover:bg-amber-800" }, "Assign Manager"))))),
                element("div", { className: "bg-white rounded-xl p-5 border border-surface-border shadow-card" },
                    element("h3", { className: "text-sm font-bold text-ink-primary mb-2 flex items-center gap-2" },
                        element(ShieldCheck, { className: "w-4 h-4 text-blue-600" }),
                        element("span", null, "Corridor Lifecycle Progress")),
                    element("div", { className: "space-y-2 text-xs" },
                        element("div", { className: "flex justify-between font-medium" },
                            element("span", { className: "text-ink-secondary" }, "Stage 4 State"),
                            element("span", { className: "font-bold text-ink-primary" }, "Database Persistent")),
                        element("div", { className: "w-full bg-slate-100 rounded-full h-2" },
                            element("div", { className: "bg-blue-600 h-2 rounded-full", style: { width: `${project.progressPercentage}%` } })),
                        element("p", { className: "text-[11px] text-ink-muted leading-relaxed mt-2 p-2.5 bg-slate-50 rounded border border-slate-200" },
                            "Corridor progress is registered at ",
                            element("strong", { className: "text-ink-primary" }, "0.0%"),
                            ". Work package parcel assignment, GIS PIN-code tracking, and sequential dependency verification will execute in ",
                            element("strong", { className: "text-blue-700" }, "Stage 5"),
                            "."))),
                element("div", { className: "bg-white rounded-xl p-5 border border-surface-border shadow-card" },
                    element("h3", { className: "text-sm font-bold text-ink-primary mb-3 flex items-center gap-2" },
                        element(History, { className: "w-4 h-4 text-blue-600" }),
                        element("span", null,
                            "Audit Trail (",
                            project.auditTrail.length,
                            ")")),
                    project.auditTrail.length === 0 ? (element("p", { className: "text-xs text-ink-muted" }, "No audit entries recorded yet.")) : (element("div", { className: "space-y-3 max-h-72 overflow-y-auto pr-1" }, project.auditTrail.map((event) => (element("div", { key: event.id, className: "text-xs p-2.5 bg-slate-50 rounded-lg border border-slate-200" },
                        element("div", { className: "flex items-center justify-between text-[11px]" },
                            element("span", { className: "font-mono font-bold text-blue-800" }, event.eventType),
                            element("span", { className: "text-ink-muted" }, new Date(event.createdAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }))),
                        element("p", { className: "text-ink-primary font-medium mt-1 text-[11px]" }, event.summary),
                        event.reason && (element("p", { className: "text-ink-muted italic text-[10px] mt-0.5" },
                            "Reason: ",
                            event.reason)))))))))),
        element(Modal, { isOpen: isStatusModalOpen, onClose: () => setIsStatusModalOpen(false), title: "Update Project Status", subtitle: `Current State: ${project.status}` },
            element("form", { onSubmit: handleUpdateStatus, className: "space-y-3 text-xs" },
                element("div", null,
                    element("label", { className: "block font-semibold text-ink-primary mb-1" }, "Target Status"),
                    element("select", { value: selectedStatus, onChange: (e) => setSelectedStatus(e.target.value), className: "w-full px-3 py-2 border border-surface-border rounded-lg" },
                        element("option", { value: "PLANNED" }, "PLANNED"),
                        element("option", { value: "ACTIVE" }, "ACTIVE"),
                        element("option", { value: "ON_HOLD" }, "ON_HOLD"),
                        element("option", { value: "COMPLETED" }, "COMPLETED"),
                        element("option", { value: "CANCELLED" }, "CANCELLED"))),
                element("div", null,
                    element("label", { className: "block font-semibold text-ink-primary mb-1" }, "Reason for Status Transition"),
                    element("textarea", { value: statusReason, onChange: (e) => setStatusReason(e.target.value), placeholder: "e.g. Clearance granted by municipal public works division.", rows: 3, required: true, className: "w-full px-3 py-2 border border-surface-border rounded-lg" })),
                element("div", { className: "flex justify-end gap-2 pt-2" },
                    element("button", { type: "button", onClick: () => setIsStatusModalOpen(false), className: "px-3 py-1.5 text-ink-secondary hover:text-ink-primary" }, "Cancel"),
                    element("button", { type: "submit", disabled: statusSubmitting, className: "px-4 py-1.5 bg-[#2563EB] text-white shadow-[0_2px_8px_rgba(37,99,235,0.22)] rounded-lg font-semibold hover:bg-[#1D4ED8] disabled:opacity-50" }, statusSubmitting ? 'Updating...' : 'Commit Status Change')))),
        element(Modal, { isOpen: isAssignModalOpen, onClose: () => setIsAssignModalOpen(false), title: "Assign Project Manager", subtitle: "Only active personnel with PROJECT_MANAGER role may be designated." },
            element("form", { onSubmit: handleAssignManager, className: "space-y-3 text-xs" },
                element("div", null,
                    element("label", { className: "block font-semibold text-ink-primary mb-1" }, "Select Project Manager"),
                    availableManagers.length === 0 ? (element("p", { className: "text-ink-muted" }, "No active project managers found in system registry.")) : (element("select", { value: selectedManagerId, onChange: (e) => setSelectedManagerId(e.target.value), className: "w-full px-3 py-2 border border-surface-border rounded-lg" }, availableManagers.map((m) => (element("option", { key: m.id, value: m.id },
                        m.fullName,
                        " (",
                        m.email,
                        ")")))))),
                element("div", { className: "flex justify-end gap-2 pt-2" },
                    element("button", { type: "button", onClick: () => setIsAssignModalOpen(false), className: "px-3 py-1.5 text-ink-secondary hover:text-ink-primary" }, "Cancel"),
                    element("button", { type: "submit", disabled: assignSubmitting || availableManagers.length === 0, className: "px-4 py-1.5 bg-[#2563EB] text-white shadow-[0_2px_8px_rgba(37,99,235,0.22)] rounded-lg font-semibold hover:bg-[#1D4ED8] disabled:opacity-50" }, assignSubmitting ? 'Assigning...' : 'Assign Manager')))),
        element(Modal, { isOpen: isAssociateModalOpen, onClose: () => setIsAssociateModalOpen(false), title: "Associate Certified Contractor", subtitle: "Only ACTIVE vendors can participate in infrastructure corridors." },
            element("form", { onSubmit: handleAssociateVendor, className: "space-y-3 text-xs" },
                element("div", null,
                    element("label", { className: "block font-semibold text-ink-primary mb-1" }, "Select Active Vendor"),
                    activeVendors.length === 0 ? (element("p", { className: "text-ink-muted" }, "No active vendors found. Activate pending vendors first.")) : (element("select", { value: selectedVendorId, onChange: (e) => setSelectedVendorId(e.target.value), className: "w-full px-3 py-2 border border-surface-border rounded-lg" }, activeVendors.map((v) => (element("option", { key: v.id, value: v.id },
                        v.companyName,
                        " (",
                        v.vendorCode,
                        ") \u2022 ",
                        v.serviceCategories.join(', '))))))),
                element("div", null,
                    element("label", { className: "block font-semibold text-ink-primary mb-1" }, "Contractual / Operational Notes"),
                    element("textarea", { value: associationNotes, onChange: (e) => setAssociationNotes(e.target.value), placeholder: "e.g. Empanelled for optical trenching and duct installation.", rows: 3, className: "w-full px-3 py-2 border border-surface-border rounded-lg" })),
                element("div", { className: "flex justify-end gap-2 pt-2" },
                    element("button", { type: "button", onClick: () => setIsAssociateModalOpen(false), className: "px-3 py-1.5 text-ink-secondary hover:text-ink-primary" }, "Cancel"),
                    element("button", { type: "submit", disabled: associateSubmitting || activeVendors.length === 0, className: "px-4 py-1.5 bg-[#2563EB] text-white shadow-[0_2px_8px_rgba(37,99,235,0.22)] rounded-lg font-semibold hover:bg-[#1D4ED8] disabled:opacity-50" }, associateSubmitting ? 'Associating...' : 'Confirm Association')))),
        element(Modal, { isOpen: !!vendorToRemove, onClose: () => setVendorToRemove(null), title: "Deactivate Vendor Association", subtitle: "Confirm revocation of contractor association from this infrastructure corridor." },
            element("div", { className: "space-y-3 text-xs" },
                element("p", { className: "text-ink-secondary" }, "Are you sure you want to deactivate this contractor's association? The historical record of work and participation will be preserved in the audit database."),
                element("div", { className: "flex justify-end gap-2 pt-2" },
                    element("button", { onClick: () => setVendorToRemove(null), className: "px-3 py-1.5 text-ink-secondary hover:text-ink-primary" }, "Keep Association"),
                    element("button", { onClick: handleRemoveAssociation, disabled: removeSubmitting, className: "px-4 py-1.5 bg-red-600 text-white rounded-lg font-semibold hover:bg-red-700 disabled:opacity-50" }, removeSubmitting ? 'Deactivating...' : 'Yes, Deactivate')))),
        element(Modal, { isOpen: isEditModalOpen, onClose: () => setIsEditModalOpen(false), title: "Edit Infrastructure Project", subtitle: `Updating ${project.projectCode}` },
            element("form", { onSubmit: handleEditSubmit, className: "space-y-3 text-xs" },
                element("div", null,
                    element("label", { className: "block font-semibold text-ink-primary mb-1" }, "Project Name"),
                    element("input", { type: "text", value: editForm.projectName, onChange: (e) => setEditForm({ ...editForm, projectName: e.target.value }), required: true, className: "w-full px-3 py-2 border border-surface-border rounded-lg" })),
                element("div", null,
                    element("label", { className: "block font-semibold text-ink-primary mb-1" }, "Description"),
                    element("textarea", { value: editForm.description, onChange: (e) => setEditForm({ ...editForm, description: e.target.value }), rows: 2, className: "w-full px-3 py-2 border border-surface-border rounded-lg" })),
                element("div", { className: "grid grid-cols-2 gap-3" },
                    element("div", null,
                        element("label", { className: "block font-semibold text-ink-primary mb-1" }, "Project Type"),
                        element("select", { value: editForm.projectType, onChange: (e) => setEditForm({ ...editForm, projectType: e.target.value }), className: "w-full px-3 py-2 border border-surface-border rounded-lg" },
                            element("option", { value: "FIBER_OPTIC" }, "FIBER_OPTIC"),
                            element("option", { value: "TELECOM" }, "TELECOM"),
                            element("option", { value: "ROAD_INFRASTRUCTURE" }, "ROAD_INFRASTRUCTURE"),
                            element("option", { value: "UTILITY" }, "UTILITY"),
                            element("option", { value: "ELECTRICAL" }, "ELECTRICAL"),
                            element("option", { value: "OTHER" }, "OTHER"))),
                    element("div", null,
                        element("label", { className: "block font-semibold text-ink-primary mb-1" }, "Client Name"),
                        element("input", { type: "text", value: editForm.clientName, onChange: (e) => setEditForm({ ...editForm, clientName: e.target.value }), required: true, className: "w-full px-3 py-2 border border-surface-border rounded-lg" }))),
                element("div", { className: "grid grid-cols-3 gap-3" },
                    element("div", null,
                        element("label", { className: "block font-semibold text-ink-primary mb-1" }, "Region"),
                        element("input", { type: "text", value: editForm.region, onChange: (e) => setEditForm({ ...editForm, region: e.target.value }), required: true, className: "w-full px-3 py-2 border border-surface-border rounded-lg" })),
                    element("div", null,
                        element("label", { className: "block font-semibold text-ink-primary mb-1" }, "District"),
                        element("input", { type: "text", value: editForm.district, onChange: (e) => setEditForm({ ...editForm, district: e.target.value }), required: true, className: "w-full px-3 py-2 border border-surface-border rounded-lg" })),
                    element("div", null,
                        element("label", { className: "block font-semibold text-ink-primary mb-1" }, "Postal PIN Code"),
                        element("input", { type: "text", value: editForm.primaryPincode, onChange: (e) => setEditForm({ ...editForm, primaryPincode: e.target.value }), pattern: "^[1-9][0-9]{5}$", title: "6-digit Indian PIN code", required: true, className: "w-full px-3 py-2 border border-surface-border rounded-lg" }))),
                element("div", { className: "grid grid-cols-2 gap-3" },
                    element("div", null,
                        element("label", { className: "block font-semibold text-ink-primary mb-1" }, "Start Date"),
                        element("input", { type: "date", value: editForm.startDate, onChange: (e) => setEditForm({ ...editForm, startDate: e.target.value }), required: true, className: "w-full px-3 py-2 border border-surface-border rounded-lg" })),
                    element("div", null,
                        element("label", { className: "block font-semibold text-ink-primary mb-1" }, "Target End Date"),
                        element("input", { type: "date", value: editForm.targetEndDate, onChange: (e) => setEditForm({ ...editForm, targetEndDate: e.target.value }), required: true, className: "w-full px-3 py-2 border border-surface-border rounded-lg" }))),
                element("div", null,
                    element("label", { className: "block font-semibold text-ink-primary mb-1" }, "Budget (\u20B9 INR)"),
                    element("input", { type: "number", min: "1", value: editForm.budget, onChange: (e) => setEditForm({ ...editForm, budget: parseFloat(e.target.value) || 0 }), required: true, className: "w-full px-3 py-2 border border-surface-border rounded-lg" })),
                element("div", { className: "flex justify-end gap-2 pt-2" },
                    element("button", { type: "button", onClick: () => setIsEditModalOpen(false), className: "px-3 py-1.5 text-ink-secondary hover:text-ink-primary" }, "Cancel"),
                    element("button", { type: "submit", disabled: editSubmitting, className: "px-4 py-1.5 bg-[#2563EB] text-white shadow-[0_2px_8px_rgba(37,99,235,0.22)] rounded-lg font-semibold hover:bg-[#1D4ED8] disabled:opacity-50" }, editSubmitting ? 'Saving...' : 'Save Updates'))))));
};
