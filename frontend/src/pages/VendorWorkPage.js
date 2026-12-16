import {allPages} from '../services/records';
import {SiteSummary} from './SiteAccess';
import {element,Fragment,localSignal,derive,observe,stable,reference,authState,themeState} from "../view";

import { Link } from '../navigation';
import { Briefcase, CheckCircle2, Play, XCircle, AlertCircle, Search, MapPin, Calendar, RotateCw, HardHat, ChevronRight } from "../icons";
import { PageContainer } from '../components/layout/PageContainer';
import { PageHeader } from '../components/common/PageHeader';
import { StatusBadge } from '../components/common/StatusBadge';
import { Modal } from '../components/common/Modal';
import { workAssignmentService } from '../services/workAssignmentService';
export const VendorWorkPage = () => {
    const {user}=authState();
    const [assignments, setAssignments] = localSignal([]);
    const [loading, setLoading] = localSignal(true);
    const [error, setError] = localSignal(null);
    // Filters
    const [statusFilter, setStatusFilter] = localSignal('ALL');
    const [search, setSearch] = localSignal('');
    // Action modal
    const [selectedAssignment, setSelectedAssignment] = localSignal(null);
    const [actionType, setActionType] = localSignal(null);
    const [rejectReason, setRejectReason] = localSignal('');
    const [actionSubmitting, setActionSubmitting] = localSignal(false);
    const [actionError, setActionError] = localSignal(null);
    const fetchMyAssignments = stable(async () => {
        try {
            setLoading(true);
            setError(null);
            const rows=user.role==='VENDOR'?await allPages('/v1/vendors/me/work-assignments'):
                (await workAssignmentService.getAssignments({size:100})).content;
            setAssignments(rows);
        }
        catch (err) {
            setError(err?.response?.data?.message || 'Failed to fetch vendor work assignments.');
        }
        finally {
            setLoading(false);
        }
    }, []);
    observe(() => {
        fetchMyAssignments();
    }, [fetchMyAssignments]);
    const metrics = derive(() => {
        return {
            total: assignments.length,
            review: assignments.filter(a=>a.status==='SUBMITTED_FOR_REVIEW').length,
            pending: assignments.filter((a) => a.status === 'ASSIGNED').length,
            accepted: assignments.filter((a) => a.status === 'ACCEPTED').length,
            inProgress: assignments.filter((a) => a.status === 'IN_PROGRESS').length,
            closed: assignments.filter((a) => a.status === 'COMPLETED' || a.status === 'CANCELLED' || a.status === 'REJECTED').length,
        };
    }, [assignments]);
    const filteredAssignments = derive(() => {
        return assignments.filter((a) => {
            const matchesStatus = statusFilter === 'ALL' ||
                (statusFilter==='REVIEW' && a.status==='SUBMITTED_FOR_REVIEW') ||
                (statusFilter === 'PENDING' && a.status === 'ASSIGNED') ||
                (statusFilter === 'ACCEPTED' && a.status === 'ACCEPTED') ||
                (statusFilter === 'IN_PROGRESS' && a.status === 'IN_PROGRESS') ||
                (statusFilter === 'CLOSED' && (a.status === 'COMPLETED' || a.status === 'CANCELLED' || a.status === 'REJECTED'));
            const q = search.toLowerCase();
            const matchesSearch = !q ||
                a.assignmentCode.toLowerCase().includes(q) ||
                a.title.toLowerCase().includes(q) ||
                a.projectName.toLowerCase().includes(q) ||
                a.zoneName.toLowerCase().includes(q) ||
                a.pincode.includes(q) ||
                a.workTypeDisplayName.toLowerCase().includes(q);
            return matchesStatus && matchesSearch;
        });
    }, [assignments, statusFilter, search]);
    const handleActionConfirm = async () => {
        if (!selectedAssignment || !actionType)
            return;
        try {
            setActionSubmitting(true);
            setActionError(null);
            let targetStatus = 'ACCEPTED';
            let reason = undefined;
            if (actionType === 'ACCEPT') {
                targetStatus = 'ACCEPTED';
            }
            else if (actionType === 'REJECT') {
                targetStatus = 'REJECTED';
                reason = rejectReason.trim();
            }
            else if (actionType === 'START') {
                targetStatus = 'IN_PROGRESS';
            }
            await workAssignmentService.updateAssignmentStatus(selectedAssignment.id, {
                status: targetStatus,
                reason,
            });
            setSelectedAssignment(null);
            setActionType(null);
            setRejectReason('');
            await fetchMyAssignments();
        }
        catch (err) {
            setActionError(err?.response?.data?.message || 'Failed to update work assignment status.');
        }
        finally {
            setActionSubmitting(false);
        }
    };
    const getPriorityStyle = (priority) => {
        switch (priority) {
            case 'CRITICAL':
                return 'bg-rose-50 text-rose-700 border-rose-200';
            case 'HIGH':
                return 'bg-amber-50 text-amber-700 border-amber-200';
            case 'MEDIUM':
                return 'bg-blue-50 text-blue-700 border-blue-200';
            default:
                return 'bg-slate-50 text-slate-700 border-slate-200';
        }
    };
    const tabs=[['ALL','All orders',metrics.total],['PENDING','To accept',metrics.pending],
        ['ACCEPTED','Accepted',metrics.accepted],['IN_PROGRESS','In progress',metrics.inProgress],
        ['REVIEW','In review',metrics.review],['CLOSED','Closed',metrics.closed]];
    return (element(PageContainer,{className:'ip-vendor'},
        element('div',{className:'ip-page-heading'},
            element('div',{},element('h1',{},'My work orders'),element('p',{},'Accept new work, check site access and report your progress.')),
            element('div',{className:'ip-actions'},
                element(Link,{to:'/operations/orders',className:'ip-action'},'Reviewed work orders'),
                element(Link,{to:'/operations/execution',className:'ip-action primary'},element(HardHat,{size:17}),'Open dispatch'))),
        element(SiteSummary,{}),
        element('div',{className:'ip-tabs','aria-label':'Filter orders by status',role:'group'},
            tabs.map(([status,label,count])=>element('button',{key:status,'aria-pressed':statusFilter===status,onClick:()=>setStatusFilter(status)},
                label,element('span',{},count)))),
        element("div", { className: "flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-4 mb-6" },
            element("div", { className: "relative flex-1 max-w-md" },
                element(Search, { className: "w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" }),
                element("input", { 'aria-label':'Search work orders', type: "text", value: search, onChange: (e) => setSearch(e.target.value), placeholder: "Search by code, project, work zone, or PIN...", className: "w-full pl-9 pr-3 py-2 text-xs border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500 bg-white" })),
            element("button", { onClick: fetchMyAssignments, disabled: loading, className: "inline-flex items-center gap-2 px-3 py-2 bg-white hover:bg-slate-50 text-slate-700 border border-slate-200 rounded-lg text-xs font-semibold shadow-sm transition-colors" },
                element(RotateCw, { className: `w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}` }),
                "Refresh Orders")),
        loading && (element("div", { className: "flex flex-col items-center justify-center py-16 text-slate-500" },
            element("div", { className: "w-8 h-8 border-3 border-blue-500 border-t-transparent rounded-full animate-spin mb-3" }),
            element("p", { className: "text-xs font-medium" }, "Fetching authorized work orders..."))),
        error && !loading && (element("div", { className: "p-4 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 text-xs mb-6 flex items-start gap-3" },
            element(AlertCircle, { className: "w-4 h-4 shrink-0 mt-0.5" }),
            element("div", null,
                element("div", { className: "font-semibold" }, "Unable to load vendor orders"),
                element("div", null, error)))),
        !loading && !error && filteredAssignments.length === 0 && (element("div", { className: "bg-white rounded-xl border border-surface-border p-12 text-center shadow-card" },
            element(Briefcase, { className: "w-12 h-12 text-slate-300 mx-auto mb-3" }),
            element("h3", { className: "text-sm font-bold text-slate-900 mb-1" }, "No Work Orders Found"),
            element("p", { className: "text-xs text-slate-500 max-w-sm mx-auto" }, search || statusFilter !== 'ALL'
                ? 'No assignments match your current search or filter criteria.'
                : 'There are currently no active infrastructure work packages assigned to your vendor profile.'))),
        !loading && !error && filteredAssignments.length > 0 && (element("div", { className: "ip-orders grid gap-5" }, filteredAssignments.map((assignment) => (element("div", { key: assignment.id, className: "bg-white rounded-xl border border-surface-border p-5 shadow-card hover:shadow-card-hover transition-all flex flex-col justify-between" },
            element("div", null,
                element("div", { className: "flex items-center justify-between flex-wrap gap-2 mb-3" },
                    element("span", { className: "font-mono text-xs font-bold text-slate-800 bg-slate-100 px-2 py-0.5 rounded border border-slate-200" }, assignment.assignmentCode),
                    element(StatusBadge, { status: assignment.status })),
                element("h3", { className: "font-bold text-sm text-slate-900 mb-1 line-clamp-1" }, assignment.title),
                element("div", { className: "flex items-center gap-2 mb-3" },
                    element("span", { className: `text-[10px] font-semibold px-2 py-0.5 rounded-full border ${getPriorityStyle(assignment.priority)}` }, assignment.priority),
                    element("span", { className: "text-[10px] font-medium text-blue-800 bg-blue-50 px-2 py-0.5 rounded-full border border-blue-200" }, assignment.workTypeDisplayName)),
                element("div", { className: "space-y-2 py-3 border-y border-slate-100 text-xs text-slate-600 mb-4" },
                    element("div", { className: "flex items-center gap-2" },
                        element(Briefcase, { className: "w-3.5 h-3.5 text-slate-400 shrink-0" }),
                        element("span", { className: "truncate" }, assignment.projectName)),
                    element("div", { className: "flex items-center gap-2" },
                        element(MapPin, { className: "w-3.5 h-3.5 text-slate-400 shrink-0" }),
                        element("span", { className: "truncate font-mono text-slate-800" },
                            "PIN: ",
                            assignment.pincode,
                            " \u2022 ",
                            assignment.zoneName)),
                    element("div", { className: "flex items-center gap-2" },
                        element(Calendar, { className: "w-3.5 h-3.5 text-slate-400 shrink-0" }),
                        element("span", null,
                            assignment.plannedStartDate,
                            " \u2192 ",
                            assignment.targetEndDate)))),
            element("div", { className: "space-y-2 pt-2" },
                assignment.executionId && element("a",{className:"ip-action primary",href:'/operations/execution?projectId='+encodeURIComponent(assignment.projectId)+'&assignment='+encodeURIComponent(assignment.id)},'Open shift and review'),
                !assignment.executionId && assignment.status === 'ASSIGNED' && (element("div", { className: "grid grid-cols-2 gap-2" },
                    element("button", { onClick: () => {
                            setSelectedAssignment(assignment);
                            setActionType('ACCEPT');
                            handleActionConfirm();
                        }, className: "w-full inline-flex items-center justify-center gap-1.5 px-3 py-2 bg-emerald-600 hover:bg-emerald-700 text-white rounded-lg text-xs font-semibold shadow-sm transition-colors" },
                        element(CheckCircle2, { className: "w-3.5 h-3.5" }),
                        "Accept"),
                    element("button", { onClick: () => {
                            setSelectedAssignment(assignment);
                            setActionType('REJECT');
                        }, className: "w-full inline-flex items-center justify-center gap-1.5 px-3 py-2 bg-rose-50 hover:bg-rose-100 text-rose-700 border border-rose-200 rounded-lg text-xs font-semibold transition-colors" },
                        element(XCircle, { className: "w-3.5 h-3.5" }),
                        "Reject"))),
                !assignment.executionId && assignment.status === 'ACCEPTED' && (element("button", { onClick: () => {
                        setSelectedAssignment(assignment);
                        setActionType('START');
                        handleActionConfirm();
                    }, className: "w-full inline-flex items-center justify-center gap-1.5 px-3 py-2 bg-blue-600 hover:bg-blue-700 text-white rounded-lg text-xs font-semibold shadow-sm transition-colors" },
                    element(Play, { className: "w-3.5 h-3.5" }),
                    "Start Work Operations")),
                assignment.status === 'IN_PROGRESS' && (element("div", { className: "p-2 rounded-lg bg-blue-50 border border-blue-200 text-center text-[11px] font-medium text-blue-800" }, "Operations in Progress on Site")),
                element(Link, { to: `/work-allocation/${assignment.id}`, className: "w-full inline-flex items-center justify-center gap-1.5 px-3 py-2 bg-slate-50 hover:bg-slate-100 text-slate-700 border border-slate-200 rounded-lg text-xs font-semibold transition-colors" },
                    "View Details & Instructions",
                    element(ChevronRight, { className: "w-3.5 h-3.5" })))))))),
        element(Modal, { isOpen: actionType === 'REJECT', onClose: () => {
                setActionType(null);
                setSelectedAssignment(null);
                setRejectReason('');
                setActionError(null);
            }, title: "Decline Work Assignment" },
            element("div", { className: "space-y-4" },
                element("p", { className: "text-xs text-slate-600" },
                    "Please provide a valid rationale for rejecting assignment",
                    ' ',
                    element("strong", { className: "text-slate-900" }, selectedAssignment?.assignmentCode),
                    ". This explanation will be shared with the project director."),
                actionError && (element("div", { className: "p-3 rounded-lg bg-rose-50 border border-rose-200 text-xs text-rose-700" }, actionError)),
                element("div", null,
                    element("label", { className: "block text-xs font-semibold text-slate-700 mb-1" }, "Rejection Reason *"),
                    element("textarea", { rows: 3, value: rejectReason, onChange: (e) => setRejectReason(e.target.value), placeholder: "e.g., Resource constraints in specified work zone during the scheduled dates...", className: "w-full px-3 py-2 text-xs border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500" })),
                element("div", { className: "flex justify-end gap-3 pt-3 border-t border-slate-200" },
                    element("button", { type: "button", onClick: () => {
                            setActionType(null);
                            setSelectedAssignment(null);
                            setRejectReason('');
                        }, disabled: actionSubmitting, className: "px-4 py-2 text-xs font-semibold text-slate-600 hover:bg-slate-100 rounded-lg" }, "Cancel"),
                    element("button", { type: "button", onClick: handleActionConfirm, disabled: actionSubmitting || !rejectReason.trim(), className: "px-4 py-2 text-xs font-semibold bg-rose-600 hover:bg-rose-700 text-white rounded-lg disabled:opacity-50" }, actionSubmitting ? 'Declining...' : 'Confirm Rejection'))))));
};
