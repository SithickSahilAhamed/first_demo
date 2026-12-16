import {RegisterLink} from '../components/layout/DutyActions';
import {SiteSummary} from './SiteAccess';
import {element,Fragment,localSignal,derive,observe,stable,reference,authState,themeState} from "../view";

import { routeNavigate } from '../navigation';
import { ShieldAlert, CheckCircle2, MapPin, Plus, Search, Eye, AlertCircle, RefreshCw, Layers, Calendar, Clock, Sparkles } from "../icons";
import { PageContainer } from '../components/layout/PageContainer';
import { PageHeader } from '../components/common/PageHeader';
import { StatusBadge } from '../components/common/StatusBadge';
import { Modal } from '../components/common/Modal';
import {backendClient as api} from '../services/api';
import { projectService } from '../services/projectService';
import { workZoneService } from '../services/workZoneService';
import { workAssignmentService } from '../services/workAssignmentService';

const WORK_TYPE_OPTIONS = [
    { code: 'TRENCHING', label: 'Trenching', desc: 'Excavation and trench preparation' },
    { code: 'UNDERGROUND_CABLE_INSTALLATION', label: 'Underground Cable Installation', desc: 'Cable laying and installation' },
    { code: 'BACKFILLING', label: 'Backfilling', desc: 'Filling and restoration of excavated trenches' },
    { code: 'ROAD_RESURFACING', label: 'Road Resurfacing', desc: 'Road surface restoration' },
    { code: 'FINAL_INSPECTION', label: 'Final Inspection', desc: 'Final infrastructure verification' },
];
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
export const WorkAllocationPage = () => {
    const navigate = routeNavigate();
    const { user, hasPermission } = authState();
    const canAllocate = user?.role === 'PLATFORM_ADMIN' || user?.role === 'PROJECT_MANAGER' || hasPermission('WORK_ASSIGNMENT_CREATE') || hasPermission('ALLOCATE_WORK');
    const canCancel = user?.role === 'PLATFORM_ADMIN' || user?.role === 'PROJECT_MANAGER' || hasPermission('WORK_ASSIGNMENT_CANCEL');
    // Master Data
    const [projects, setProjects] = localSignal([]);
    const [loadingProjects, setLoadingProjects] = localSignal(false);
    const [selectedProjectDetail, setSelectedProjectDetail] = localSignal(null);
    // Default dates: Today & Today + 14 Days
    const todayIso = derive(() => new Date().toISOString().split('T')[0], []);
    const defaultDueIso = derive(() => {
        const d = new Date();
        d.setDate(d.getDate() + 14);
        return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
    }, []);
    // Allocation Form State
    const [formProjectId, setFormProjectId] = localSignal('');
    const [formPinCode, setFormPinCode] = localSignal('');
    const [matchingZones, setMatchingZones] = localSignal([]);
    const [loadingZones, setLoadingZones] = localSignal(false);
    const [formZoneId, setFormZoneId] = localSignal('');
    const [formWorkType, setFormWorkType] = localSignal('TRENCHING');
    const [formVendorId, setFormVendorId] = localSignal('');
    const [formTitle, setFormTitle] = localSignal('');
    const [formDescription, setFormDescription] = localSignal('');
    const [formStartDate, setFormStartDate] = localSignal(todayIso);
    const [formEndDate, setFormEndDate] = localSignal(defaultDueIso);
    const [formPriority, setFormPriority] = localSignal('HIGH');
    const [formInstructions, setFormInstructions] = localSignal('');
    // Stage 6 Live Dependency & Conflict Validation State
    const pendingAllocation=reference(null);
    const [validationResult, setValidationResult] = localSignal(null);
    const [validating, setValidating] = localSignal(false);
    // Allocation UI State
    const [submitting, setSubmitting] = localSignal(false);
    const [formError, setFormError] = localSignal(null);
    const [successToast, setSuccessToast] = localSignal(null);
    const [showConfirmModal, setShowConfirmModal] = localSignal(false);
    // Assignment Ledger Table State
    const [assignments, setAssignments] = localSignal([]);
    const [loadingAssignments, setLoadingAssignments] = localSignal(false);
    const [tableError, setTableError] = localSignal(null);
    const [page, setPage] = localSignal(0);
    const [pageSize] = localSignal(10);
    const [totalPages, setTotalPages] = localSignal(1);
    const [totalElements, setTotalElements] = localSignal(0);
    // Table Filters
    const [search, setSearch] = localSignal('');
    const query=new URLSearchParams(location.search);
    const [statusFilter, setStatusFilter] = localSignal(
        ['DRAFT','ASSIGNED','ACCEPTED','IN_PROGRESS','SUBMITTED_FOR_REVIEW','COMPLETED','REJECTED','CANCELLED'].includes(query.get('status'))?query.get('status'):'ALL');
    const [workTypeFilter, setWorkTypeFilter] = localSignal('ALL');
    const [priorityFilter, setPriorityFilter] = localSignal('ALL');
    const [projectFilter, setProjectFilter] = localSignal(query.get('projectId')||'ALL');
    // Cancellation Modal State
    const [cancelModalAssignment, setCancelModalAssignment] = localSignal(null);
    const [cancelReason, setCancelReason] = localSignal('');
    const [cancelling, setCancelling] = localSignal(false);
    const [cancelError, setCancelError] = localSignal(null);
    observe(() => {
        const fetchProjects = async () => {
            try {
                setLoadingProjects(true);
                const data = await projectService.getProjects({ size: 100, status: 'ACTIVE' });
        const list=data.content;
                setProjects(list);
                if (list.length > 0 && !formProjectId) {
                    setFormProjectId(list[0].id);
                }
            }
            catch (err) {
        setProjects([]);setFormError(err.message);
            }
            finally {
                setLoadingProjects(false);
            }
        };
        fetchProjects();
    }, []);
    // 2. Fetch project details when project changes (to get associated vendors and default PIN)
    observe(() => {
        if (!formProjectId) {
            setSelectedProjectDetail(null);
            return;
        }
        const fetchProjectDetails = async () => {
            try {
                const detail = await projectService.getProjectById(formProjectId);
        if(detail){
                    setSelectedProjectDetail(detail);
                    if (detail.primaryPincode) {
                        setFormPinCode(detail.primaryPincode);
                    }
                    return;
                }
            }
            catch (err) {
        setSelectedProjectDetail(null);setFormError(err.message);}
        };
        fetchProjectDetails();
    }, [formProjectId, projects]);
    // 3. Fetch matching work zones when project or PIN code changes
    observe(() => {
        if (!formProjectId || formPinCode.length !== 6) {
            setMatchingZones([]);
            setFormZoneId('');
            return;
        }
        const fetchZones = async () => {
            try {
                setLoadingZones(true);
                const data = await workZoneService.getWorkZones({
                    projectId: formProjectId,
                    pincode: formPinCode,
                    size: 50,
                });
                if (data && data.content && data.content.length > 0) {
                    setMatchingZones(data.content);
                    setFormZoneId(data.content[0].id);
                    setLoadingZones(false);
                    return;
                }
            }
            catch (err) {
        setFormError(err.message);}setMatchingZones([]);setFormZoneId('');
            setLoadingZones(false);
        };
        fetchZones();
    }, [formProjectId, formPinCode, projects]);
    // The picker is advisory. The API locks and rechecks eligibility at assignment time.
    const [qualifications,showQualifications]=localSignal([]);
    const officer=hasPermission('MANAGE_DELEGATIONS');
    observe(()=>{
        let current=true;
        showQualifications([]);
        if(!officer||!formProjectId)return;
        const refresh=async()=>{
            try {
                const {data}=await api.get('/v1/parties');
                if(current)showQualifications(data.data.filter(x=>x.projectId===formProjectId));
            }catch(e){if(current){showQualifications([]);setFormError(e.message);}}
        };
        void refresh();
        window.addEventListener('focus',refresh);
        const timer=setInterval(refresh,30000);
        return ()=>{current=false;clearInterval(timer);window.removeEventListener('focus',refresh);};
    },[officer,formProjectId,projects]);
    const eligibleVendors = derive(() => {
        const rawList = selectedProjectDetail?.associatedVendors || [];
        const normalizedTarget = formWorkType.toUpperCase().replace(/\s+/g, '_');
        return rawList.filter((pv) => {
            if (pv.associationStatus !== 'ACTIVE' || pv.status !== 'ACTIVE')
                return false;
            const normalizedCats = (pv.serviceCategories || []).map(c => c.toUpperCase().replace(/\s+/g, '_'));
            const now=Date.now();
            return normalizedCats.includes(normalizedTarget) && qualifications.some(q=>
                q.vendorId===pv.vendorId && q.kind==='PRIME' && q.status==='VERIFIED' &&
                q.representativeId && q.verifierId && q.representativeId!==q.verifierId &&
                Date.parse(q.validFrom)<=now && now<Date.parse(q.validTo) &&
                q.categories.split(',').includes(normalizedTarget) && q.pins.split(',').includes(formPinCode) &&
                !q.cases.some(c=>!c.closedAt));
        });
    }, [selectedProjectDetail, formWorkType, formPinCode, qualifications]);
    const activeVendors=eligibleVendors;
    // Automatically select first eligible vendor when list changes
    observe(() => {
        if (activeVendors.length > 0) {
            if (!formVendorId || !activeVendors.some(v => v.vendorId === formVendorId)) {
                setFormVendorId(activeVendors[0].vendorId);
            }
        }
        else {
            setFormVendorId('');
        }
    }, [activeVendors, formWorkType]);
    // Stage 6: Live Pre-Submission Dependency & Conflict Validation
    observe(() => {
        if (!canAllocate || !formProjectId || !formZoneId || !formWorkType) {
            setValidationResult(null);
            return;
        }
        const timer = setTimeout(async () => {
            try {
                setValidating(true);
                const res = await workAssignmentService.validateAssignment({
                    projectId: formProjectId,
                    workZoneId: formZoneId,
                    workType: formWorkType,
                    vendorId: formVendorId || undefined,
                    plannedStartDate: formStartDate || undefined,
                    targetEndDate: formEndDate || undefined,
                });
                setValidationResult(res);
            }
            catch (err) {
            setValidationResult({eligible:false,code:'BLOCKED',message:err.response?.data?.message||err.message,blockedDependencies:[],conflicts:[]});
            }
            finally {
                setValidating(false);
            }
        }, 350);
        return () => clearTimeout(timer);
    }, [formProjectId, formZoneId, formWorkType, formVendorId, formStartDate, formEndDate]);
    const fetchAssignments = stable(async () => {
        try {
            setLoadingAssignments(true);
            setTableError(null);
                const data = await workAssignmentService.getAssignments({
                    projectId: projectFilter !== 'ALL' ? projectFilter : undefined,
                    status: statusFilter !== 'ALL' ? statusFilter : undefined,
                    workType: workTypeFilter !== 'ALL' ? workTypeFilter : undefined,
                    priority: priorityFilter !== 'ALL' ? priorityFilter : undefined,
                    search: search.trim() || undefined,
                    page,
                    size: pageSize,
                });
        setAssignments(data.content);setTotalPages(Math.max(1,data.totalPages));setTotalElements(data.totalElements);
        }
        catch (err) {
            console.error('Failed to load assignments ledger', err);
            setTableError('Failed to load assignments ledger from server');
        }
        finally {
            setLoadingAssignments(false);
        }
    }, [projectFilter, statusFilter, workTypeFilter, priorityFilter, search, page, pageSize]);
    observe(() => {
        fetchAssignments();
    }, [fetchAssignments]);
    // Date and duration calculations
    const startDayInfo = derive(() => getDayDetails(formStartDate), [formStartDate]);
    const endDayInfo = derive(() => getDayDetails(formEndDate), [formEndDate]);
    const calculatedDuration = derive(() => getDurationDays(formStartDate, formEndDate), [formStartDate, formEndDate]);
    // Preset duration button helper
    const applyQuickDuration = (daysToAdd) => {
        const baseStart = formStartDate || todayIso;
        if (!formStartDate) {
            setFormStartDate(baseStart);
        }
        const [y, m, d] = baseStart.split('-').map(Number);
        const target = new Date(y, m - 1, d + daysToAdd - 1);
        const yStr = target.getFullYear();
        const mStr = String(target.getMonth() + 1).padStart(2, '0');
        const dStr = String(target.getDate()).padStart(2, '0');
        setFormEndDate(`${yStr}-${mStr}-${dStr}`);
    };
    // Handle Form Submission Review Trigger
    const handleReviewSubmission = (e) => {
        e.preventDefault();
        setFormError(null);
        if (!formProjectId) {
            setFormError('Please select a master project.');
            return;
        }
        if (!formPinCode || formPinCode.length !== 6 || !/^\d{6}$/.test(formPinCode)) {
            setFormError('A valid 6-digit postal PIN code is mandatory.');
            return;
        }
        if (!formZoneId) {
            setFormError('Please select a specific work zone under this PIN code.');
            return;
        }
        if (!formVendorId) {
            setFormError('Please select an eligible, qualified vendor associated with this project.');
            return;
        }
        if (!formStartDate || !formEndDate) {
            setFormError('Both planned start date and target completion date are mandatory.');
            return;
        }
        if (new Date(formEndDate) < new Date(formStartDate)) {
            setFormError('Target completion date cannot be before planned start date.');
            return;
        }
        if (validationResult && !validationResult.eligible) {
            setFormError(validationResult.message || 'Cannot proceed: assignment is blocked by the dependency or conflict engine.');
            return;
        }
        setShowConfirmModal(true);
    };
    // Perform Real Assignment Creation & Persistence
    const handleConfirmCreate = async () => {
        try {
            setSubmitting(true);
            setFormError(null);
            const zoneObj = matchingZones.find(z => z.id === formZoneId);
            const generatedTitle = formTitle.trim() || `${WORK_TYPE_OPTIONS.find(w => w.code === formWorkType)?.label || formWorkType} — ${zoneObj?.zoneName || 'Work Zone'}`;
            const vendorObj = activeVendors.find(v => v.vendorId === formVendorId) || activeVendors[0];
            const projectObj = projects.find(p => p.id === formProjectId) || selectedProjectDetail;
            const choices=validationResult?.reservations||[];
            if(choices.length!==1)throw Error('Choose the exact reservation and signed line in Dispatch and daily progress.');
            const b=choices[0];
            const grants=(await api.get('/v1/packages/access')).data.data;
            const grant=grants.find(g=>g.projectId===formProjectId&&g.duty==='MANAGER');
            if(!grant)throw Error('Responsible manager delegation required.');
            const body={bookingId:b.bookingId,orderId:b.orderId,zoneId:formZoneId,lineId:b.lineId,vendorId:formVendorId,priority:formPriority,
                reason:formInstructions.trim()||generatedTitle,title:generatedTitle,description:formDescription.trim()};
            const signature=JSON.stringify([grant.grantId,b.revision,body]);
            if(pendingAllocation.current?.signature!==signature)pendingAllocation.current={signature,id:crypto.randomUUID()};
            const result=await api.post('/v1/work-assignments/from-reservation',body,
                {grantId:grant.grantId,operationId:pendingAllocation.current.id,revision:b.revision});
            pendingAllocation.current=null;
            const createdItem={...result.data.data,vendorName:vendorObj?.companyName||formVendorId};
            setValidationResult(null);
            await fetchAssignments();
            // 3. Increment active tasks count on the matched work zone
            setMatchingZones(prev => prev.map(z => z.id === formZoneId ? { ...z, activeAssignmentsCount: (z.activeAssignmentsCount || 0) + 1 } : z));
            setShowConfirmModal(false);
            const daysCount = getDurationDays(formStartDate, formEndDate);
            setSuccessToast({
                code: createdItem.assignmentCode,
                message: `Work package ${createdItem.assignmentCode} (${daysCount ? `${daysCount} days duration: ` : ''}${startDayInfo?.dayName || ''} ${formStartDate} → ${endDayInfo?.dayName || ''} ${formEndDate}) assigned to ${createdItem.vendorName}! Data saved and replicated in ledger.`,
            });
            // Reset directives
            setFormTitle('');
            setFormDescription('');
            setFormInstructions('');
            // Scroll smoothly down to the ledger table so user sees the replicated data immediately
            setTimeout(() => {
                const ledgerEl = document.getElementById('assignment-ledger-table');
                if (ledgerEl) {
                    ledgerEl.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
                }
            }, 300);
            setTimeout(() => setSuccessToast(null), 8000);
        }
        catch (err) {
            const respData = err.response?.data;
            if (respData?.code === 'DEPENDENCY_NOT_SATISFIED' && respData?.blockedDependencies?.length > 0) {
                const reasons = respData.blockedDependencies.map((b) => `${b.predecessorWorkType}: ${b.reason}`).join('; ');
                setFormError(`${respData.message} [${reasons}]`);
            }
            else {
                const backendMsg = respData?.message || err.message || 'Work assignment creation failed';
                setFormError(backendMsg);
            }
            setShowConfirmModal(false);
        }
        finally {
            setSubmitting(false);
        }
    };
    // Handle Assignment Cancellation
    const handleConfirmCancel = async () => {
        if (!cancelModalAssignment)
            return;
        if (!cancelReason.trim()) {
            setCancelError('A meaningful cancellation reason is required.');
            return;
        }
        try {
            setCancelling(true);
            setCancelError(null);
            await workAssignmentService.cancelAssignment(cancelModalAssignment.id, {
                reason: cancelReason.trim(),
        });
            setCancelModalAssignment(null);
            setCancelReason('');
            fetchAssignments();
        }
        catch (err) {
            setCancelError(err.response?.data?.message || 'Failed to cancel work assignment.');
        }
        finally {
            setCancelling(false);
        }
    };
    const selectedZone = matchingZones.find(z => z.id === formZoneId);
    const selectedVendor = activeVendors.find(v => v.vendorId === formVendorId);
    return (element(PageContainer, null,
        element(PageHeader, { title: "Work allocation", subtitle: "Match work to a qualified contractor by PIN code and work zone.", badge: element("span", { className: "px-2.5 py-1 text-xs font-semibold bg-blue-50 text-blue-700 rounded-full border border-blue-200 flex items-center gap-1.5" },
                element("span", { className: "w-2 h-2 rounded-full bg-blue-500 animate-pulse" }),
                "Stage 05 Live Engine") }),
        element('nav',{className:'ip-actions mb-4'},
                element(RegisterLink,{id:'orders',label:'Reviewed work orders'}),
                element(RegisterLink,{id:'extents',label:'Boundary review'}),
                element(RegisterLink,{id:'notices',label:'Tender register'})),
            element(SiteSummary, {}),
        successToast && (element("div", { className: "mb-6 p-4 bg-emerald-50 border border-emerald-300 rounded-xl shadow-sm text-emerald-900 flex items-start justify-between gap-3 animate-in fade-in" },
            element("div", { className: "flex items-center gap-3" },
                element(CheckCircle2, { className: "w-5 h-5 text-emerald-600 shrink-0" }),
                element("div", null,
                    element("p", { className: "font-bold text-sm" },
                        "Assignment Confirmed: ",
                        successToast.code),
                    element("p", { className: "text-xs text-emerald-800" }, successToast.message))),
            element("button", { onClick: () => setSuccessToast(null), className: "text-emerald-700 hover:text-emerald-900 text-xs font-semibold" }, "Dismiss"))),
        element("div", { className: "grid grid-cols-1 lg:grid-cols-12 gap-6 mb-8" },
            element("div", { className: "lg:col-span-7 bg-white rounded-xl p-5 border border-surface-border shadow-card" },
                element("div", { className: "flex items-center justify-between pb-3 mb-4 border-b border-surface-border" },
                    element("div", null,
                        element("h3", { className: "font-bold text-sm text-ink-primary flex items-center gap-2" },
                            element(Layers, { className: "w-4 h-4 text-blue-600" }),
                            "Issue Infrastructure Work Assignment"),
                        element("p", { className: "text-xs text-ink-secondary" }, "Select project, PIN code, zone parcel, qualified vendor, and timeline")),
                    element("span", { className: "px-2 py-0.5 text-[10px] font-bold rounded bg-slate-100 text-ink-muted uppercase tracking-wider" }, "RBAC Verified")),
                formError && (element("div", { className: "mb-4 p-3 bg-rose-50 border border-rose-200 rounded-lg text-xs text-rose-800 flex items-start gap-2" },
                    element(AlertCircle, { className: "w-4 h-4 text-rose-600 shrink-0 mt-0.5" }),
                    element("div", null,
                        element("span", { className: "font-bold" }, "Validation Error:"),
                        " ",
                        formError))),
                element("form", { onSubmit: handleReviewSubmission, className: "space-y-4 text-xs" },
                    element("div", null,
                        element("label", { className: "block font-semibold text-ink-primary mb-1" },
                            "Step 1 \u2014 Master Project ",
                            element("span", { className: "text-rose-500" }, "*")),
                        element("select", { value: formProjectId, onChange: (e) => setFormProjectId(e.target.value), disabled: loadingProjects || !canAllocate, className: "w-full px-3 py-2 bg-slate-50 border border-surface-border rounded-lg text-ink-primary focus:bg-white focus:ring-2 focus:ring-blue-500/20 focus:border-blue-600 outline-none cursor-pointer" }, projects.map((p) => (element("option", { key: p.id, value: p.id },
                            p.projectName,
                            " (",
                            p.projectCode,
                            ") \u2014 ",
                            p.district,
                            ", ",
                            p.state,
                            " [",
                            p.status,
                            "]")))),
                        selectedProjectDetail && (element("div", { className: "mt-1 flex items-center gap-3 text-[11px] text-ink-muted" },
                            element("span", null,
                                "Type: ",
                                element("strong", null, selectedProjectDetail.projectType)),
                            element("span", null, "\u2022"),
                            element("span", null,
                                "Default PIN: ",
                                element("strong", null, selectedProjectDetail.primaryPincode)),
                            element("span", null, "\u2022"),
                            element("span", null,
                                "Vendors: ",
                                element("strong", null,
                                    activeVendors.length,
                                    " qualified"))))),
                    element("div", { className: "grid grid-cols-1 sm:grid-cols-2 gap-4" },
                        element("div", null,
                            element("label", { className: "block font-semibold text-ink-primary mb-1" },
                                "Step 2 \u2014 Postal PIN Code ",
                                element("span", { className: "text-rose-500" }, "*")),
                            element("div", { className: "relative" },
                                element(MapPin, { className: "w-4 h-4 text-ink-muted absolute left-3 top-2.5" }),
                                element("input", { type: "text", maxLength: 6, value: formPinCode, onChange: (e) => setFormPinCode(e.target.value.replace(/\D/g, '')), placeholder: "e.g. 560001", disabled: !canAllocate, className: "w-full pl-9 pr-3 py-2 bg-slate-50 border border-surface-border rounded-lg text-ink-primary focus:bg-white focus:ring-2 focus:ring-blue-500/20 focus:border-blue-600 outline-none font-mono" })),
                            element("span", { className: "text-[10px] text-ink-muted" }, "Enter 6 digits to discover sub-zones")),
                        element("div", null,
                            element("label", { className: "block font-semibold text-ink-primary mb-1" },
                                "Step 3 \u2014 Specific Work Zone ",
                                element("span", { className: "text-rose-500" }, "*")),
                            element("select", { value: formZoneId, onChange: (e) => setFormZoneId(e.target.value), disabled: loadingZones || matchingZones.length === 0 || !canAllocate, className: "w-full px-3 py-2 bg-slate-50 border border-surface-border rounded-lg text-ink-primary focus:bg-white focus:ring-2 focus:ring-blue-500/20 focus:border-blue-600 outline-none cursor-pointer" }, matchingZones.length === 0 ? (element("option", { value: "" }, loadingZones ? 'Loading work zones...' : 'No zones mapped for this PIN')) : (matchingZones.map((z) => (element("option", { key: z.id, value: z.id },
                                z.zoneName,
                                " (",
                                z.zoneCode,
                                ") \u2014 ",
                                z.locality,
                                " [",
                                z.status,
                                "]"))))),
                            element("span", { className: "text-[10px] text-ink-muted" },
                                matchingZones.length,
                                " parcel(s) located in PIN ",
                                formPinCode))),
                    element("div", null,
                        element("label", { className: "block font-semibold text-ink-primary mb-1" },
                            "Step 4 \u2014 Infrastructure Work Type ",
                            element("span", { className: "text-rose-500" }, "*")),
                        element("select", { value: formWorkType, onChange: (e) => setFormWorkType(e.target.value), disabled: !canAllocate, className: "w-full px-3 py-2 bg-slate-50 border border-surface-border rounded-lg text-ink-primary focus:bg-white focus:ring-2 focus:ring-blue-500/20 focus:border-blue-600 outline-none cursor-pointer font-medium" }, WORK_TYPE_OPTIONS.map((w) => (element("option", { key: w.code, value: w.code },
                            w.label,
                            " \u2014 ",
                            w.desc))))),
                    element("div", null,
                        element("label", { className: "block font-semibold text-ink-primary mb-1" },
                            "Step 5 \u2014 Contracted & Qualified Vendor ",
                            element("span", { className: "text-rose-500" }, "*")),
                        element("select", { "aria-label":"Eligible vendor",value: formVendorId, onChange: (e) => setFormVendorId(e.target.value), disabled: activeVendors.length === 0 || !canAllocate, className: "w-full px-3 py-2 bg-slate-50 border border-surface-border rounded-lg text-ink-primary focus:bg-white focus:ring-2 focus:ring-blue-500/20 focus:border-blue-600 outline-none cursor-pointer" }, activeVendors.map((v) => (element("option", { key: v.vendorId, value: v.vendorId },
                            v.companyName,
                            " (",
                            v.vendorCode,
                            ") \u2022 Contact: ",
                            v.contactPerson,
                            " [",
                            v.serviceCategories?.join(', '),
                            "]")))),
                        element("div", { className: "mt-1 flex items-center gap-1.5 text-[11px] text-blue-800" },
                            element(CheckCircle2, { className: "w-3.5 h-3.5 text-blue-600 shrink-0" }),
                            element("span", null,
                                activeVendors.length,
                                " vendor(s) certified with ",
                                element("strong", null, WORK_TYPE_OPTIONS.find(w => w.code === formWorkType)?.label || formWorkType),
                                " capability."))),
                    element("div", { className: "p-3.5 bg-slate-50/80 rounded-xl border border-slate-200/80 space-y-3" },
                        element("div", { className: "flex items-center justify-between" },
                            element("span", { className: "font-semibold text-ink-primary flex items-center gap-1.5 text-xs" },
                                element(Calendar, { className: "w-4 h-4 text-blue-600" }),
                                "Step 6 \u2014 Timeline, Schedule & Duration"),
                            element("span", { className: "text-[11px] text-ink-muted" }, "Select dates to calculate calendar days automatically")),
                        element("div", { className: "grid grid-cols-1 sm:grid-cols-3 gap-3" },
                            element("div", null,
                                element("label", { className: "block font-semibold text-ink-primary mb-1" },
                                    "Planned Start Date ",
                                    element("span", { className: "text-rose-500" }, "*")),
                                element("input", { type: "date", value: formStartDate, onChange: (e) => setFormStartDate(e.target.value), disabled: !canAllocate, className: "w-full px-3 py-2 bg-white border border-surface-border rounded-lg text-ink-primary outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-600 font-mono text-xs cursor-pointer" }),
                                startDayInfo && (element("div", { className: "mt-1 flex items-center gap-1 text-[11px] text-blue-700 font-medium" },
                                    element(Clock, { className: "w-3 h-3 text-blue-600 shrink-0" }),
                                    element("span", null, startDayInfo.displayDate)))),
                            element("div", null,
                                element("label", { className: "block font-semibold text-ink-primary mb-1" },
                                    "Target Due Date ",
                                    element("span", { className: "text-rose-500" }, "*")),
                                element("input", { type: "date", value: formEndDate, onChange: (e) => setFormEndDate(e.target.value), disabled: !canAllocate, className: "w-full px-3 py-2 bg-white border border-surface-border rounded-lg text-ink-primary outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-600 font-mono text-xs cursor-pointer" }),
                                endDayInfo && (element("div", { className: "mt-1 flex items-center gap-1 text-[11px] text-blue-700 font-medium" },
                                    element(Clock, { className: "w-3 h-3 text-blue-600 shrink-0" }),
                                    element("span", null, endDayInfo.displayDate)))),
                            element("div", null,
                                element("label", { className: "block font-semibold text-ink-primary mb-1" },
                                    "Assignment Priority ",
                                    element("span", { className: "text-rose-500" }, "*")),
                                element("select", { value: formPriority, onChange: (e) => setFormPriority(e.target.value), disabled: !canAllocate, className: "w-full px-3 py-2 bg-white border border-surface-border rounded-lg text-ink-primary outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-600 text-xs cursor-pointer" },
                                    element("option", { value: "LOW" }, "LOW"),
                                    element("option", { value: "MEDIUM" }, "MEDIUM"),
                                    element("option", { value: "HIGH" }, "HIGH"),
                                    element("option", { value: "CRITICAL" }, "CRITICAL")))),
                        element("div", { className: "pt-2 border-t border-slate-200/60 flex flex-wrap items-center justify-between gap-2" },
                            element("div", { className: "flex items-center gap-2" },
                                element("span", { className: "text-[11px] text-ink-muted" }, "Quick Presets:"),
                                element("div", { className: "flex items-center gap-1" }, [
                                    { days: 7, label: '+7 Days' },
                                    { days: 14, label: '+14 Days' },
                                    { days: 21, label: '+21 Days' },
                                    { days: 30, label: '+30 Days' },
                                    { days: 60, label: '+60 Days' },
                                ].map((preset) => (element("button", { key: preset.days, type: "button", onClick: () => applyQuickDuration(preset.days), className: "px-2 py-0.5 text-[10px] font-semibold bg-white border border-slate-200 text-slate-700 rounded hover:bg-blue-50 hover:border-blue-300 hover:text-blue-800 transition-colors" }, preset.label))))),
                            calculatedDuration !== null ? (element("div", { className: "px-2.5 py-1 rounded bg-blue-50 border border-blue-200 text-blue-800 text-[11px] font-semibold flex items-center gap-1.5" },
                                element(Sparkles, { className: "w-3.5 h-3.5 text-blue-600" }),
                                element("span", null,
                                    "Duration: ",
                                    element("strong", null,
                                        calculatedDuration,
                                        " Calendar Days")))) : (formStartDate && formEndDate && (element("span", { className: "text-[11px] text-rose-600 font-semibold" }, "Invalid: Target date cannot precede start date"))))),
                    element("div", null,
                        element("label", { className: "block font-semibold text-ink-primary mb-1" }, "Package Title (Optional)"),
                        element("input", { type: "text", value: formTitle, onChange: (e) => setFormTitle(e.target.value), placeholder: "e.g. Primary Cable Trenching - Sector 1", disabled: !canAllocate, className: "w-full px-3 py-2 bg-slate-50 border border-surface-border rounded-lg text-ink-primary outline-none focus:bg-white" })),
                    element("div", null,
                        element("label", { className: "block font-semibold text-ink-primary mb-1" }, "Work Instructions & Directives"),
                        element("textarea", { rows: 2, value: formInstructions, onChange: (e) => setFormInstructions(e.target.value), placeholder: "Safety precautions, municipal clearance IDs, night shift allowances...", disabled: !canAllocate, className: "w-full px-3 py-2 bg-slate-50 border border-surface-border rounded-lg text-ink-primary outline-none focus:bg-white" })),
                    validating && (element("div", { className: "p-3 bg-slate-50 border border-slate-200 rounded-lg flex items-center gap-2 text-xs text-ink-muted" },
                        element(RefreshCw, { className: "w-4 h-4 text-blue-600 animate-spin shrink-0" }),
                        element("span", null, "Evaluating prerequisite dependency graph & zone operational conflicts..."))),
                    !validating && validationResult && (validationResult.eligible ? (element("div", { className: "p-3 bg-emerald-50 border border-emerald-200 rounded-lg text-xs space-y-1" },
                        element("div", { className: "flex items-center gap-1.5 font-semibold text-emerald-800" },
                            element(CheckCircle2, { className: "w-4 h-4 text-emerald-600 shrink-0" }),
                            element("span", null, "Dependency Ready & Conflict Free")),
                        element("p", { className: "text-emerald-700 text-[11px]" }, validationResult.message || `Activity ${formWorkType} is cleared for assignment in this work zone.`))) : (element("div", { className: "p-3.5 bg-rose-50/80 border border-rose-200 rounded-lg text-xs space-y-2.5" },
                        element("div", { className: "flex items-start justify-between gap-2" },
                            element("div", { className: "flex items-center gap-1.5 font-bold text-rose-900" },
                                element(ShieldAlert, { className: "w-4 h-4 text-rose-600 shrink-0" }),
                                element("span", null,
                                    "Allocation Blocked: ",
                                    validationResult.code)),
                            element("span", { className: "px-2 py-0.5 bg-rose-100 text-rose-800 text-[10px] font-mono font-bold rounded" }, "BLOCKED")),
                        element("p", { className: "text-rose-800 font-medium text-[11px] leading-relaxed" }, validationResult.message)))),
                    element("div", { className: "pt-2 flex items-center justify-between" },
                        element("span", { className: "text-[11px] text-ink-muted" }, "Assignments are committed transactionally with sequence codes (INF-WA-YYYY-XXXXXX)."),
                        element("button", { type: "submit", disabled: !canAllocate ||
                                activeVendors.length === 0 ||
                                matchingZones.length === 0 ||
                                (validationResult !== null && !validationResult.eligible) ||
                                validating, className: "px-5 py-2.5 bg-[#2563EB] text-white shadow-[0_2px_8px_rgba(37,99,235,0.22)] rounded-lg font-semibold text-xs hover:bg-[#1D4ED8] disabled:opacity-50 disabled:cursor-not-allowed transition-all flex items-center gap-1.5 shadow-sm" }, validationResult && !validationResult.eligible ? (element(Fragment, null,
                            element(ShieldAlert, { className: "w-3.5 h-3.5 text-rose-400" }),
                            element("span", null, "Blocked by Dependency Engine"))) : (element(Fragment, null,
                            element(Plus, { className: "w-3.5 h-3.5 text-blue-400" }),
                            element("span", null, "Review & Create Assignment"))))))),
            element("div", { className: "lg:col-span-5 space-y-4" },
                element("div", { className: "bg-white rounded-xl p-5 border border-surface-border shadow-card" },
                    element("div", { className: "flex items-center justify-between pb-3 mb-3 border-b border-surface-border" },
                        element("h4", { className: "font-bold text-sm text-ink-primary flex items-center gap-1.5" },
                            element(MapPin, { className: "w-4 h-4 text-blue-600" }),
                            "Geographical Work Zones (",
                            matchingZones.length,
                            ")"),
                        element("span", { className: "text-[11px] text-blue-700 font-mono" },
                            "PIN: ",
                            formPinCode || '—')),
                    matchingZones.length === 0 ? (element("div", { className: "py-8 text-center text-ink-muted text-xs" },
                        element("p", null,
                            "No work zones registered for PIN code ",
                            element("strong", null, formPinCode || 'none'),
                            " in this project."),
                        element("button", { onClick: () => navigate('/work-zones'), className: "mt-3 px-3 py-1.5 text-xs font-semibold text-blue-700 bg-blue-50 border border-blue-200 rounded-lg hover:bg-blue-100" }, "Manage / Register Work Zones"))) : (element("div", { className: "space-y-2.5 max-h-[380px] overflow-y-auto pr-1" }, matchingZones.map((z) => {
                        const isSelected = z.id === formZoneId;
                        return (element("div", { key: z.id, onClick: () => setFormZoneId(z.id), className: `p-3 rounded-lg border text-xs cursor-pointer transition-all ${isSelected
                                ? 'border-blue-500 bg-blue-50/50 shadow-sm'
                                : 'border-slate-200 bg-slate-50/50 hover:bg-slate-100/70'}` },
                            element("div", { className: "flex items-start justify-between" },
                                element("div", null,
                                    element("div", { className: "flex items-center gap-2" },
                                        element("span", { className: "font-mono font-bold text-blue-800" }, z.zoneCode),
                                        element("span", { className: "font-semibold text-ink-primary" }, z.zoneName)),
                                    element("p", { className: "text-[11px] text-ink-secondary mt-0.5" },
                                        z.locality,
                                        ", ",
                                        z.district)),
                                element(StatusBadge, { status: z.status, size: "sm" })),
                            element("div", { className: "mt-2 pt-2 border-t border-slate-200/60 flex items-center justify-between text-[11px] text-ink-muted" },
                                element("span", null,
                                    "Active Tasks: ",
                                    element("strong", null, z.activeAssignmentsCount)),
                                z.centerLatitude && z.centerLongitude ? (element("span", { className: "font-mono text-[10px]" },
                                    z.centerLatitude.toFixed(4),
                                    ", ",
                                    z.centerLongitude.toFixed(4))) : (element("span", { className: "italic text-[10px]" }, "No GPS set")))));
                    })))),
                element("div", { className: "bg-white rounded-xl p-5 border border-surface-border shadow-card text-xs" },
                    element("h4", { className: "font-bold text-ink-primary mb-1 flex items-center gap-1.5" },
                        element(ShieldAlert, { className: "w-4 h-4 text-navy-800" }),
                        "Stage 6 Prerequisite Rules Preview"),
                    element("p", { className: "text-ink-secondary mb-3" }, "Prerequisite sequence rules enforced by Stage 6 Dependency Engine:"),
                    element("div", { className: "space-y-1.5" },
                        element("div", { className: "flex items-center gap-2 p-2 rounded-lg bg-slate-50 border border-slate-200" },
                            element("span", { className: "w-5 h-5 rounded-full bg-[#2563EB] text-white shadow-[0_2px_8px_rgba(37,99,235,0.22)] font-bold text-[10px] flex items-center justify-center" }, "1"),
                            element("span", { className: "font-semibold text-ink-primary" }, "Trenching"),
                            element("span", { className: "text-ink-muted ml-auto text-[11px]" }, "Excavation phase")),
                        element("div", { className: "flex items-center gap-2 p-2 rounded-lg bg-slate-50 border border-slate-200" },
                            element("span", { className: "w-5 h-5 rounded-full bg-[#2563EB] text-white shadow-[0_2px_8px_rgba(37,99,235,0.22)] font-bold text-[10px] flex items-center justify-center" }, "2"),
                            element("span", { className: "font-semibold text-ink-primary" }, "Cable / Conduit Laying"),
                            element("span", { className: "text-ink-muted ml-auto text-[11px]" }, "Prerequisite: Approved trench")),
                        element("div", { className: "flex items-center gap-2 p-2 rounded-lg bg-slate-50 border border-slate-200" },
                            element("span", { className: "w-5 h-5 rounded-full bg-[#2563EB] text-white shadow-[0_2px_8px_rgba(37,99,235,0.22)] font-bold text-[10px] flex items-center justify-center" }, "3"),
                            element("span", { className: "font-semibold text-ink-primary" }, "Backfilling"),
                            element("span", { className: "text-ink-muted ml-auto text-[11px]" }, "Prerequisite: Cable installed")),
                        element("div", { className: "flex items-center gap-2 p-2 rounded-lg bg-slate-50 border border-slate-200" },
                            element("span", { className: "w-5 h-5 rounded-full bg-[#2563EB] text-white shadow-[0_2px_8px_rgba(37,99,235,0.22)] font-bold text-[10px] flex items-center justify-center" }, "4"),
                            element("span", { className: "font-semibold text-ink-primary" }, "Road Resurfacing"),
                            element("span", { className: "text-rose-600 font-bold ml-auto text-[11px]" }, "Requires approved backfill")))))),
        element("div", { id: "assignment-ledger-table", className: "bg-white rounded-xl border border-surface-border shadow-card overflow-hidden" },
            element("div", { className: "p-4 border-b border-surface-border space-y-3" },
                element("div", { className: "flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3" },
                    element("div", null,
                        element("h3", { className: "font-bold text-sm text-ink-primary flex items-center gap-2" },
                            element("span", null, "Active Work Allocation Ledger"),
                            element("span", { className: "px-2 py-0.5 text-xs rounded-full bg-blue-50 text-blue-700 font-bold border border-blue-200" },
                                totalElements,
                                " total")),
                        element("p", { className: "text-xs text-ink-secondary" }, "Database-persisted infrastructure work assignments across geographical zones")),
                    element("button", { onClick: fetchAssignments, disabled: loadingAssignments, className: "px-3 py-1.5 text-xs font-semibold text-ink-primary bg-slate-50 border border-surface-border rounded-lg hover:bg-slate-100 flex items-center gap-1.5 self-start sm:self-auto" },
                        element(RefreshCw, { className: `w-3.5 h-3.5 ${loadingAssignments ? 'animate-spin' : ''}` }),
                        element("span", null, "Refresh"))),
                element("div", { className: "grid grid-cols-1 sm:grid-cols-2 md:grid-cols-5 gap-2.5 pt-2 border-t border-slate-100 text-xs" },
                    element("div", null,
                        element("select", { value: projectFilter, onChange: (e) => { setProjectFilter(e.target.value); setPage(0); }, className: "w-full px-2.5 py-1.5 border border-surface-border rounded-lg bg-slate-50 outline-none" },
                            element("option", { value: "ALL" }, "All Projects"),
                            projects.map((p) => (element("option", { key: p.id, value: p.id }, p.projectName))))),
                    element("div", null,
                        element("select", { 'aria-label':'Filter by assignment status', value: statusFilter, onChange: (e) => { setStatusFilter(e.target.value); setPage(0); }, className: "w-full px-2.5 py-1.5 border border-surface-border rounded-lg bg-slate-50 outline-none" },
                            element("option", { value: "ALL" }, "All Statuses"),
                            element("option", { value:"DRAFT" }, "Draft"),
                            element("option", { value: "ASSIGNED" }, "ASSIGNED"),
                            element("option", { value: "ACCEPTED" }, "ACCEPTED"),
                            element("option", { value: "IN_PROGRESS" }, "IN_PROGRESS"),
                            element("option", { value: "SUBMITTED_FOR_REVIEW" }, "SUBMITTED_FOR_REVIEW"),
                            element("option", { value: "COMPLETED" }, "COMPLETED"),
                            element("option", { value: "REJECTED" }, "REJECTED"),
                            element("option", { value: "CANCELLED" }, "CANCELLED"))),
                    element("div", null,
                        element("select", { value: workTypeFilter, onChange: (e) => { setWorkTypeFilter(e.target.value); setPage(0); }, className: "w-full px-2.5 py-1.5 border border-surface-border rounded-lg bg-slate-50 outline-none" },
                            element("option", { value: "ALL" }, "All Work Types"),
                            WORK_TYPE_OPTIONS.map((w) => (element("option", { key: w.code, value: w.code }, w.label))))),
                    element("div", null,
                        element("select", { value: priorityFilter, onChange: (e) => { setPriorityFilter(e.target.value); setPage(0); }, className: "w-full px-2.5 py-1.5 border border-surface-border rounded-lg bg-slate-50 outline-none" },
                            element("option", { value: "ALL" }, "All Priorities"),
                            element("option", { value: "LOW" }, "LOW"),
                            element("option", { value: "MEDIUM" }, "MEDIUM"),
                            element("option", { value: "HIGH" }, "HIGH"),
                            element("option", { value: "CRITICAL" }, "CRITICAL"))),
                    element("div", { className: "relative" },
                        element(Search, { className: "w-3.5 h-3.5 text-ink-muted absolute left-2.5 top-2.5" }),
                        element("input", { type: "text", value: search, onChange: (e) => { setSearch(e.target.value); setPage(0); }, placeholder: "Search code, zone, vendor...", className: "w-full pl-8 pr-2.5 py-1.5 border border-surface-border rounded-lg bg-slate-50 outline-none" })))),
            loadingAssignments ? (element("div", { className: "py-12 text-center text-ink-muted text-xs" },
                element(RefreshCw, { className: "w-6 h-6 animate-spin mx-auto mb-2 text-blue-600" }),
                element("p", null, "Loading work assignments from database..."))) : tableError ? (element("div", { className: "py-12 text-center text-rose-600 text-xs" },
                element(AlertCircle, { className: "w-6 h-6 mx-auto mb-2" }),
                element("p", null, tableError),
                element("button", { onClick: fetchAssignments, className: "mt-3 px-3 py-1.5 text-xs font-semibold text-blue-700 bg-blue-50 border border-blue-200 rounded-lg hover:bg-blue-100" }, "Retry"))) : assignments.length === 0 ? (element("div", { className: "py-12 text-center text-ink-muted text-xs" },
                element("p", { className: "font-semibold text-ink-primary" }, "No work assignments found"),
                element("p", { className: "mt-1" }, "Try adjusting the filters or issue a new work package using the form above."))) : (element("div", { className: "overflow-x-auto" },
                element("table", { className: "w-full text-left text-xs" },
                    element("thead", { className: "bg-slate-50 border-b border-surface-border text-ink-muted uppercase tracking-wider font-semibold" },
                        element("tr", null,
                            element("th", { className: "py-3 px-4" }, "Assignment ID"),
                            element("th", { className: "py-3 px-4" }, "Project"),
                            element("th", { className: "py-3 px-4" }, "PIN / Zone"),
                            element("th", { className: "py-3 px-4" }, "Work Category"),
                            element("th", { className: "py-3 px-4" }, "Contracted Vendor"),
                            element("th", { className: "py-3 px-4" }, "Schedule & Duration"),
                            element("th", { className: "py-3 px-4" }, "Priority"),
                            element("th", { className: "py-3 px-4" }, "Status"),
                            element("th", { className: "py-3 px-4 text-right" }, "Actions"))),
                    element("tbody", { className: "divide-y divide-slate-100 text-ink-primary" }, assignments.map((asn) => {
                        const duration = getDurationDays(asn.plannedStartDate, asn.targetEndDate);
                        const startDay = getDayDetails(asn.plannedStartDate);
                        return (element("tr", { key: asn.id, className: "hover:bg-slate-50/70 transition-colors" },
                            element("td", { className: "py-3 px-4 font-mono font-bold text-blue-700" },
                                element("button", { type: "button", onClick: () => navigate(`/work-allocation/${asn.id}`), className: "hover:underline text-left font-mono font-bold text-blue-700", title: `Open ${asn.assignmentCode}` }, asn.assignmentCode)),
                            element("td", { className: "py-3 px-4 font-semibold max-w-[150px] truncate", title: asn.projectName }, asn.projectName),
                            element("td", { className: "py-3 px-4" },
                                element("div", { className: "font-semibold" }, asn.zoneName),
                                element("div", { className: "text-[11px] text-ink-muted font-mono" },
                                    "PIN: ",
                                    asn.pincode)),
                            element("td", { className: "py-3 px-4 font-medium" }, asn.workTypeDisplayName || asn.workType),
                            element("td", { className: "py-3 px-4" },
                                element("div", { className: "font-semibold" }, asn.vendorName),
                                element("div", { className: "text-[10px] text-ink-muted" }, asn.vendorCode)),
                            element("td", { className: "py-3 px-4 text-ink-secondary text-[11px] whitespace-nowrap" },
                                element("div", { className: "font-medium text-ink-primary" },
                                    asn.plannedStartDate,
                                    " \u2192 ",
                                    asn.targetEndDate),
                                duration !== null && (element("div", { className: "text-[10px] text-blue-700 font-mono flex items-center gap-1 mt-0.5" },
                                    element("span", null, startDay?.dayName?.slice(0, 3)),
                                    element("span", null, "\u2022"),
                                    element("span", { className: "font-semibold" },
                                        duration,
                                        " calendar days")))),
                            element("td", { className: "py-3 px-4" },
                                element("span", { className: `px-2 py-0.5 rounded text-[10px] font-bold ${asn.priority === 'CRITICAL' ? 'bg-rose-100 text-rose-800' :
                                        asn.priority === 'HIGH' ? 'bg-amber-100 text-amber-800' :
                                            asn.priority === 'MEDIUM' ? 'bg-blue-100 text-blue-800' :
                                                'bg-slate-100 text-slate-800'}` }, asn.priority)),
                            element("td", { className: "py-3 px-4" },
                                element(StatusBadge, { status: asn.status, size: "sm" })),
                            element("td", { className: "py-3 px-4 text-right" },
                                element("div", { className: "flex items-center justify-end gap-1.5" },
                                    element("button", { type: "button", onClick: () => navigate(`/work-allocation/${asn.id}`), className: "px-2.5 py-1 text-[11px] font-semibold text-blue-700 hover:text-blue-800 bg-blue-50 hover:bg-blue-100 rounded-md border border-blue-200 transition-colors flex items-center gap-1", title: "Inspect Assignment Details" },
                                        element(Eye, { className: "w-3 h-3" }),
                                        element("span", null, "View")),
                                    canCancel && asn.status !== 'CANCELLED' && asn.status !== 'COMPLETED' && (element("button", { onClick: () => {
                                            setCancelModalAssignment(asn);
                                            setCancelReason('');
                                            setCancelError(null);
                                        }, className: "px-2.5 py-1 text-[11px] font-semibold text-rose-700 hover:text-rose-800 bg-rose-50 hover:bg-rose-100 rounded-md border border-rose-200 transition-colors", title: "Cancel Assignment" }, "Cancel"))))));
                    }))))),
            totalPages > 1 && (element("div", { className: "p-3 border-t border-surface-border flex items-center justify-between text-xs text-ink-muted" },
                element("span", null,
                    "Page ",
                    page + 1,
                    " of ",
                    totalPages,
                    " (",
                    totalElements,
                    " total assignments)"),
                element("div", { className: "flex items-center gap-1.5" },
                    element("button", { onClick: () => setPage(p => Math.max(0, p - 1)), disabled: page === 0, className: "px-3 py-1 border border-surface-border rounded bg-slate-50 disabled:opacity-50 hover:bg-slate-100 font-semibold" }, "Previous"),
                    element("button", { onClick: () => setPage(p => Math.min(totalPages - 1, p + 1)), disabled: page >= totalPages - 1, className: "px-3 py-1 border border-surface-border rounded bg-slate-50 disabled:opacity-50 hover:bg-slate-100 font-semibold" }, "Next"))))),
        showConfirmModal && (element(Modal, { isOpen: showConfirmModal, onClose: () => setShowConfirmModal(false), title: "Confirm Infrastructure Work Package Allocation", subtitle: "Please verify the project, zone, timeline, and duration before committing to database.", footer: element("div", { className: "flex items-center justify-end gap-2" },
                element("button", { onClick: () => setShowConfirmModal(false), disabled: submitting, className: "px-4 py-2 border border-surface-border rounded-lg text-xs font-semibold text-ink-secondary hover:bg-slate-50" }, "Go Back & Edit"),
                element("button", { onClick: handleConfirmCreate, disabled: submitting, className: "px-4 py-2 bg-[#2563EB] text-white shadow-[0_2px_8px_rgba(37,99,235,0.22)] rounded-lg text-xs font-semibold hover:bg-[#1D4ED8] flex items-center gap-1.5" },
                    submitting && element(RefreshCw, { className: "w-3.5 h-3.5 animate-spin" }),
                    element("span", null, "Confirm & Create"))) },
            element("div", { className: "space-y-3 text-xs" },
                element("div", { className: "p-3 bg-slate-50 rounded-lg border border-slate-200 space-y-2" },
                    element("div", { className: "flex justify-between" },
                        element("span", { className: "text-ink-muted" }, "Project:"),
                        element("span", { className: "font-semibold text-ink-primary" }, selectedProjectDetail?.projectName || projects.find(p => p.id === formProjectId)?.projectName)),
                    element("div", { className: "flex justify-between" },
                        element("span", { className: "text-ink-muted" }, "PIN Code & Zone:"),
                        element("span", { className: "font-semibold text-ink-primary" },
                            selectedZone?.zoneName,
                            " (PIN: ",
                            formPinCode,
                            ")")),
                    element("div", { className: "flex justify-between" },
                        element("span", { className: "text-ink-muted" }, "Work Category:"),
                        element("span", { className: "font-semibold text-blue-700" }, WORK_TYPE_OPTIONS.find(w => w.code === formWorkType)?.label)),
                    element("div", { className: "flex justify-between" },
                        element("span", { className: "text-ink-muted" }, "Contracted Vendor:"),
                        element("span", { className: "font-semibold text-ink-primary" }, selectedVendor?.companyName)),
                    element("div", { className: "flex justify-between" },
                        element("span", { className: "text-ink-muted" }, "Schedule & Duration:"),
                        element("span", { className: "font-semibold text-ink-primary" },
                            startDayInfo?.dayName,
                            " ",
                            formStartDate,
                            " \u2192 ",
                            endDayInfo?.dayName,
                            " ",
                            formEndDate,
                            calculatedDuration ? ` (${calculatedDuration} calendar days)` : '')),
                    element("div", { className: "flex justify-between" },
                        element("span", { className: "text-ink-muted" }, "Priority:"),
                        element("span", { className: "font-bold text-ink-primary" }, formPriority))),
                element("div", { className: "p-2.5 bg-blue-50 border border-blue-200 rounded text-[11px] text-blue-800 flex items-center gap-2" },
                    element(Sparkles, { className: "w-4 h-4 text-blue-600 shrink-0" }),
                    element("span", null, "Upon confirmation, this work assignment will be persisted in the active database and immediately reflected in the work allocation ledger."))))),
        cancelModalAssignment && (element(Modal, { isOpen: !!cancelModalAssignment, onClose: () => setCancelModalAssignment(null), title: `Cancel Work Assignment: ${cancelModalAssignment.assignmentCode}`, subtitle: "Cancelling will update the assignment lifecycle status and preserve full audit history.", footer: element("div", { className: "flex items-center justify-end gap-2" },
                element("button", { onClick: () => setCancelModalAssignment(null), disabled: cancelling, className: "px-4 py-2 border border-surface-border rounded-lg text-xs font-semibold text-ink-secondary hover:bg-slate-50" }, "Abort"),
                element("button", { onClick: handleConfirmCancel, disabled: cancelling || !cancelReason.trim(), className: "px-4 py-2 bg-rose-600 text-white rounded-lg text-xs font-semibold hover:bg-rose-700 disabled:opacity-50 flex items-center gap-1.5" },
                    cancelling && element(RefreshCw, { className: "w-3.5 h-3.5 animate-spin" }),
                    element("span", null, "Confirm Cancellation"))) },
            element("div", { className: "space-y-3 text-xs" },
                cancelError && (element("div", { className: "p-2.5 bg-rose-50 border border-rose-200 rounded text-rose-800 text-[11px]" }, cancelError)),
                element("p", { className: "text-ink-secondary" },
                    "Provide an administrative reason for cancelling ",
                    element("strong", null, cancelModalAssignment.assignmentCode),
                    " (",
                    cancelModalAssignment.workTypeDisplayName,
                    "):"),
                element("textarea", { rows: 3, value: cancelReason, onChange: (e) => setCancelReason(e.target.value), placeholder: "e.g. Municipal road widening postponed; realignment approved by chief engineer...", className: "w-full px-3 py-2 border border-surface-border rounded-lg outline-none focus:ring-2 focus:ring-rose-500/20 focus:border-rose-600 text-xs" }))))));
};
