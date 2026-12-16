import {RegisterLink} from '../components/layout/DutyActions';
import {SiteSummary} from './SiteAccess';
import {element,Fragment,localSignal,derive,observe,stable,reference,authState,themeState} from "../view";

import { routeParams, routeNavigate, Link } from '../navigation';
import { ArrowLeft, Calendar, Clock, Building2, MapPin, HardHat, AlertCircle, CheckCircle2, XCircle, Play, Ban, Layers, Camera, FileCheck2, Landmark, Sparkles, Info, ShieldCheck, UserCheck } from "../icons";
import { PageContainer } from '../components/layout/PageContainer';
import { StatusBadge } from '../components/common/StatusBadge';
import { Modal } from '../components/common/Modal';
import { workAssignmentService } from '../services/workAssignmentService';

import { EvidenceUploadPanel } from '../components/evidence/EvidenceUploadPanel';
import { EvidenceGallery } from '../components/evidence/EvidenceGallery';
export const WorkAssignmentDetailPage = () => {
    const { id } = routeParams();
    const navigate = routeNavigate();
    const { user, hasPermission } = authState();
    const [assignment, setAssignment] = localSignal(null);
    const [loading, setLoading] = localSignal(true);
    const [error, setError] = localSignal(null);
    const [evidenceRefreshKey, setEvidenceRefreshKey] = localSignal(0);
    // Status Action Modal (Reject / Cancel)
    const [isActionModalOpen, setIsActionModalOpen] = localSignal(false);
    const [actionType, setActionType] = localSignal(null);
    const [actionReason, setActionReason] = localSignal('');
    const [actionSubmitting, setActionSubmitting] = localSignal(false);
    const [actionError, setActionError] = localSignal(null);
    // Stage 6 Prerequisite Release Modal State
    const [isReleaseModalOpen, setIsReleaseModalOpen] = localSignal(false);
    const [releaseDecision, setReleaseDecision] = localSignal('RELEASED');
    const [releaseNotes, setReleaseNotes] = localSignal('');
    const [releaseSubmitting, setReleaseSubmitting] = localSignal(false);
    const [releaseError, setReleaseError] = localSignal(null);
    const fetchAssignment = stable(async () => {
        if (!id)
            return;
        try {
            setLoading(true);
            setError(null);
                const data = await workAssignmentService.getAssignmentById(id);
                if (data) {
                    setAssignment(data);
                    return;
                }
        setError('Work assignment could not be found.');
    }catch(err){setError(err.response?.data?.message||err.message);
        }
        finally {
            setLoading(false);
        }
    }, [id]);
    observe(() => {
        fetchAssignment();
    }, [fetchAssignment]);
    const handleStatusTransition = async (newStatus, reason) => {
        if (!id || !assignment)
            return;
        try {
            setActionSubmitting(true);
            setActionError(null);
                if (newStatus === 'CANCELLED') {
                    await workAssignmentService.cancelAssignment(id, { reason: reason || 'Administrative schedule cancellation' });
                }
                else {
                    await workAssignmentService.updateAssignmentStatus(id, { status: newStatus, reason });
                }
                setIsActionModalOpen(false);
                setActionReason('');
                setActionType(null);
                await fetchAssignment();
                return;
    }catch(err){setActionError(err.response?.data?.message||err.message);
        }
        finally {
            setActionSubmitting(false);
        }
    };
    // Stage 6: Prerequisite Release Action
    const handlePrerequisiteRelease = async () => {
        if (!id || !assignment)
            return;
        if (!releaseNotes.trim()) {
            setReleaseError('A mandatory review note is required to record this operational release decision.');
            return;
        }
        try {
            setReleaseSubmitting(true);
            setReleaseError(null);
                await workAssignmentService.releasePrerequisite(id, {
                    decision: releaseDecision,
                    notes: releaseNotes.trim(),
                });
                setIsReleaseModalOpen(false);
                setReleaseNotes('');
                await fetchAssignment();
                return;
    }catch(err){setReleaseError(err.response?.data?.message||err.message);
        }
        finally {
            setReleaseSubmitting(false);
        }
    };
    const getPriorityBadgeClass = (priority) => {
        switch (priority) {
            case 'CRITICAL':
                return 'bg-rose-50 text-rose-700 border-rose-200';
            case 'HIGH':
                return 'bg-amber-50 text-amber-700 border-amber-200';
            case 'MEDIUM':
                return 'bg-blue-50 text-blue-700 border-blue-200';
            case 'LOW':
            default:
                return 'bg-slate-50 text-slate-700 border-slate-200';
        }
    };
    const isTerminal = assignment?.status === 'COMPLETED' || assignment?.status === 'CANCELLED';
    const isVendor = user?.role === 'VENDOR';
    const canCancel = (hasPermission('WORK_ASSIGNMENT_CANCEL') || user?.role === 'PLATFORM_ADMIN' || user?.role === 'PROJECT_MANAGER') && !isTerminal;
    const canRelease = !assignment.executionId && !isVendor && (user?.role === 'PLATFORM_ADMIN' ||
        user?.role === 'PROJECT_MANAGER' ||
        user?.role === 'FIELD_ENGINEER' ||
        hasPermission('WORK_ASSIGNMENT_RELEASE'));
    if (loading) {
        return (element(PageContainer, null,
            element("div", { className: "flex flex-col items-center justify-center min-h-[400px] text-slate-500" },
                element("div", { className: "w-10 h-10 border-4 border-blue-500 border-t-transparent rounded-full animate-spin mb-3" }),
                element("p", { className: "text-sm font-medium" }, "Loading infrastructure work assignment..."))));
    }
    if (error || !assignment) {
        return (element(PageContainer, null,
            element("div", { className: "bg-rose-50 border border-rose-200 rounded-xl p-8 text-center max-w-xl mx-auto my-12" },
                element(AlertCircle, { className: "w-12 h-12 text-rose-500 mx-auto mb-3" }),
                element("h2", { className: "text-lg font-bold text-slate-900 mb-2" }, "Assignment Not Accessible"),
                element("p", { className: "text-sm text-slate-600 mb-6" }, error || 'Work assignment could not be found or you do not have permission to view it.'),
                element("button", { onClick: () => navigate('/work-allocation'), className: "inline-flex items-center gap-2 px-4 py-2 bg-slate-900 hover:bg-slate-800 text-white rounded-lg text-sm font-medium transition-colors" },
                    element(ArrowLeft, { className: "w-4 h-4" }),
                    "Back to Work Allocation"))));
    }
    return (element(PageContainer, null,
        element(SiteSummary, {assignment}),
            element("div", { className: "flex flex-col sm:flex-row sm:items-center justify-between gap-4 mb-6" },
            element(Link, { to: isVendor ? '/my-work' : '/work-allocation', className: "inline-flex items-center gap-2 text-sm font-medium text-slate-600 hover:text-blue-600 transition-colors" },
                element(ArrowLeft, { className: "w-4 h-4" }),
                element("span", null, isVendor ? 'Back to My Work' : 'Back to Work Allocation Ledger')),
            element("div", { className: "flex items-center gap-3" },
                isVendor && !assignment.executionId && assignment.status === 'ASSIGNED' && (element(Fragment, null,
                    element("button", { onClick: () => handleStatusTransition('ACCEPTED'), disabled: actionSubmitting, className: "inline-flex items-center gap-2 px-4 py-2 bg-emerald-600 hover:bg-emerald-700 text-white rounded-lg text-sm font-medium shadow-sm transition-colors" },
                        element(CheckCircle2, { className: "w-4 h-4" }),
                        "Accept Assignment"),
                    element("button", { onClick: () => {
                            setActionType('REJECT');
                            setIsActionModalOpen(true);
                        }, disabled: actionSubmitting, className: "inline-flex items-center gap-2 px-4 py-2 bg-rose-50 hover:bg-rose-100 text-rose-700 border border-rose-300 rounded-lg text-sm font-medium transition-colors" },
                        element(XCircle, { className: "w-4 h-4" }),
                        "Reject"))),
                isVendor && !assignment.executionId && assignment.status === 'ACCEPTED' && (element("button", { onClick: () => handleStatusTransition('IN_PROGRESS'), disabled: actionSubmitting, className: "inline-flex items-center gap-2 px-4 py-2 bg-blue-600 hover:bg-blue-700 text-white rounded-lg text-sm font-medium shadow-sm transition-colors" },
                    element(Play, { className: "w-4 h-4" }),
                    "Start Work")),
                isVendor && !assignment.executionId && assignment.status === 'IN_PROGRESS' && (element("button", { onClick: () => handleStatusTransition('COMPLETED', 'Vendor completed work and submitted for prerequisite release review'), disabled: actionSubmitting, className: "inline-flex items-center gap-2 px-4 py-2 bg-emerald-600 hover:bg-emerald-700 text-white rounded-lg text-sm font-medium shadow-sm transition-colors" },
                    element(CheckCircle2, { className: "w-4 h-4" }),
                    "Complete & Submit Work")),
                canRelease && (element("button", { onClick: () => {
                        setReleaseDecision(assignment.releaseStatus === 'REJECTED' ? 'RELEASED' : (assignment.releaseStatus || 'RELEASED'));
                        setIsReleaseModalOpen(true);
                    }, className: "inline-flex items-center gap-2 px-3.5 py-2 bg-blue-600 hover:bg-blue-700 text-white rounded-lg text-xs font-semibold shadow-sm transition-colors" },
                    element(ShieldCheck, { className: "w-4 h-4" }),
                    "Review Prerequisite Release")),
                canCancel && (element("button", { onClick: () => {
                        setActionType('CANCEL');
                        setIsActionModalOpen(true);
                    }, className: "inline-flex items-center gap-2 px-3 py-2 bg-rose-50 hover:bg-rose-100 text-rose-700 border border-rose-200 rounded-lg text-xs font-semibold transition-colors" },
                    element(Ban, { className: "w-3.5 h-3.5" }),
                    "Cancel Assignment")))),
        element("div", { className: "bg-white rounded-xl border border-surface-border p-6 shadow-card mb-6" },
            element("div", { className: "flex flex-col lg:flex-row lg:items-center justify-between gap-4" },
                element("div", null,
                    element("div", { className: "flex flex-wrap items-center gap-2.5 mb-2" },
                        element("span", { className: "font-mono text-xs font-bold px-2.5 py-1 bg-slate-100 text-slate-800 rounded-md border border-slate-200" }, assignment.assignmentCode),
                        element(StatusBadge, { status: assignment.status }),
                        element("span", { className: `text-xs font-semibold px-2.5 py-0.5 rounded-full border ${getPriorityBadgeClass(assignment.priority)}` },
                            assignment.priority,
                            " PRIORITY"),
                        element("span", { className: "text-xs font-medium px-2.5 py-0.5 rounded-full bg-blue-50 text-blue-800 border border-blue-200" }, assignment.workTypeDisplayName),
                        assignment.releaseStatus && (element("span", { className: `text-xs font-bold px-2.5 py-0.5 rounded-full border ${assignment.releaseStatus === 'RELEASED'
                                ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                                : assignment.releaseStatus === 'PENDING_RELEASE'
                                    ? 'bg-amber-50 text-amber-700 border-amber-200'
                                    : 'bg-rose-50 text-rose-700 border-rose-200'}` },
                            "PREREQUISITE: ",
                            assignment.releaseStatus))),
                    element(RegisterLink,{id:'orders',projectId:assignment.projectId,label:'Reviewed work orders'}),
                element("h1", { className: "text-2xl font-bold text-slate-900 tracking-tight" }, assignment.title),
                    element("p", { className: "text-sm text-slate-500 mt-1 max-w-3xl" }, assignment.description || 'No detailed scope description provided.')),
                element("div", { className: "flex flex-col items-start lg:items-end justify-center p-3 rounded-lg bg-slate-50 border border-slate-200 text-xs text-slate-600 shrink-0" },
                    element("div", null,
                        "Assigned to: ",
                        element("strong", { className: "text-slate-900" }, assignment.vendorName)),
                    element("div", { className: "text-[11px] text-slate-500 font-mono mt-0.5" },
                        "Vendor Code: ",
                        assignment.vendorCode)))),
        element("div", { className: "grid grid-cols-1 lg:grid-cols-3 gap-6" },
            element("div", { className: "lg:col-span-2 space-y-6" },
                element("div", { className: "bg-white rounded-xl border border-surface-border p-5 shadow-card" },
                    element("h2", { className: "text-sm font-bold text-slate-900 uppercase tracking-wider flex items-center gap-2 mb-4" },
                        element(MapPin, { className: "w-4 h-4 text-blue-600" }),
                        "Project & Geographical Work Zone"),
                    element("div", { className: "grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs" },
                        element("div", { className: "p-3 rounded-lg bg-slate-50 border border-slate-200" },
                            element("span", { className: "text-slate-500 font-medium block" }, "Project Context"),
                            element("span", { className: "text-slate-900 font-semibold text-sm block mt-1" }, assignment.projectName),
                            element("span", { className: "text-[11px] font-mono text-slate-500" }, assignment.projectCode)),
                        element("div", { className: "p-3 rounded-lg bg-slate-50 border border-slate-200" },
                            element("span", { className: "text-slate-500 font-medium block" }, "Allocated Work Zone"),
                            element("span", { className: "text-slate-900 font-semibold text-sm block mt-1" }, assignment.zoneName),
                            element("span", { className: "text-[11px] font-mono text-slate-500" }, assignment.zoneCode)),
                        element("div", { className: "p-3 rounded-lg bg-slate-50 border border-slate-200" },
                            element("span", { className: "text-slate-500 font-medium block" }, "PIN Code Area"),
                            element("span", { className: "text-slate-900 font-semibold text-sm block mt-1 font-mono" }, assignment.pincode),
                            element("span", { className: "text-[11px] text-slate-500" }, assignment.locality)),
                        element("div", { className: "p-3 rounded-lg bg-slate-50 border border-slate-200" },
                            element("span", { className: "text-slate-500 font-medium block" }, "Work Category"),
                            element("span", { className: "text-slate-900 font-semibold text-sm block mt-1" }, assignment.workTypeDisplayName),
                            element("span", { className: "text-[11px] font-mono text-slate-500" }, assignment.workType)))),
                element("div", { className: "bg-white rounded-xl border border-surface-border p-5 shadow-card" },
                    element("h2", { className: "text-sm font-bold text-slate-900 uppercase tracking-wider flex items-center gap-2 mb-4" },
                        element(Calendar, { className: "w-4 h-4 text-blue-600" }),
                        "Execution Schedule"),
                    element("div", { className: "grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs" },
                        element("div", { className: "p-3 rounded-lg bg-slate-50 border border-slate-200" },
                            element("span", { className: "text-slate-500 font-medium block" }, "Planned Start Date"),
                            element("span", { className: "text-slate-900 font-semibold text-sm block mt-1 font-mono" }, assignment.plannedStartDate)),
                        element("div", { className: "p-3 rounded-lg bg-slate-50 border border-slate-200" },
                            element("span", { className: "text-slate-500 font-medium block" }, "Target Completion Date"),
                            element("span", { className: "text-slate-900 font-semibold text-sm block mt-1 font-mono" }, assignment.targetEndDate)),
                        element("div", { className: "p-3 rounded-lg bg-slate-50 border border-slate-200" },
                            element("span", { className: "text-slate-500 font-medium block" }, "Actual Commencement"),
                            element("span", { className: "text-slate-900 font-semibold text-sm block mt-1 font-mono" }, assignment.actualStartDate || 'Not Yet Commenced')),
                        element("div", { className: "p-3 rounded-lg bg-slate-50 border border-slate-200" },
                            element("span", { className: "text-slate-500 font-medium block" }, "Actual Completion"),
                            element("span", { className: "text-slate-900 font-semibold text-sm block mt-1 font-mono" }, assignment.actualEndDate || 'Incomplete')))),
                assignment.instructions && (element("div", { className: "bg-white rounded-xl border border-surface-border p-5 shadow-card" },
                    element("h2", { className: "text-sm font-bold text-slate-900 uppercase tracking-wider flex items-center gap-2 mb-3" },
                        element(Info, { className: "w-4 h-4 text-blue-600" }),
                        "Work Execution & Safety Instructions"),
                    element("div", { className: "p-4 rounded-lg bg-slate-50 border border-slate-200 text-xs text-slate-700 leading-relaxed font-sans whitespace-pre-line" }, assignment.instructions))),
                (assignment.cancellationReason || assignment.rejectionReason) && (element("div", { className: "bg-rose-50 border border-rose-200 rounded-xl p-5" },
                    element("h3", { className: "text-xs font-bold text-rose-800 uppercase tracking-wide flex items-center gap-2 mb-2" },
                        element(AlertCircle, { className: "w-4 h-4 text-rose-600" }),
                        assignment.cancellationReason ? 'Cancellation Justification' : 'Vendor Rejection Rationale'),
                    element("p", { className: "text-xs text-rose-700 leading-relaxed" }, assignment.cancellationReason || assignment.rejectionReason))),
                element("div", { className: "bg-white rounded-xl border border-surface-border p-5 shadow-card" },
                    element("div", { className: "flex items-center justify-between pb-3 mb-4 border-b border-surface-border" },
                        element("div", { className: "flex items-center gap-2" },
                            element(ShieldCheck, { className: "w-4 h-4 text-blue-600" }),
                            element("h2", { className: "text-sm font-bold text-slate-900 uppercase tracking-wider" }, "Prerequisite Release & Dependency Governance")),
                        element("span", { className: `text-xs font-bold px-2.5 py-0.5 rounded-full border ${assignment.releaseStatus === 'RELEASED'
                                ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                                : assignment.releaseStatus === 'PENDING_RELEASE'
                                    ? 'bg-amber-50 text-amber-700 border-amber-200'
                                    : 'bg-rose-50 text-rose-700 border-rose-200'}` }, assignment.releaseStatus || 'PENDING_RELEASE')),
                    element("div", { className: "space-y-4 text-xs" },
                        element("div", { className: "p-3.5 bg-slate-50 border border-slate-200 rounded-lg" },
                            element("div", { className: "flex items-start justify-between" },
                                element("div", null,
                                    element("span", { className: "text-slate-500 font-medium block" }, "Prerequisite Clearance State"),
                                    element("span", { className: "text-sm font-bold text-slate-900 mt-0.5 block" }, assignment.releaseStatus === 'RELEASED'
                                        ? 'Authorized Operational Clearance Granted'
                                        : assignment.releaseStatus === 'REJECTED'
                                            ? 'Prerequisite Clearance Denied (Remediation Required)'
                                            : 'Awaiting Authorized Field Review & Release')),
                                assignment.releaseStatus === 'RELEASED' ? (element(CheckCircle2, { className: "w-5 h-5 text-emerald-600 shrink-0" })) : assignment.releaseStatus === 'REJECTED' ? (element(XCircle, { className: "w-5 h-5 text-rose-600 shrink-0" })) : (element(Clock, { className: "w-5 h-5 text-amber-600 shrink-0" }))),
                            assignment.releasedBy && (element("div", { className: "mt-3 pt-3 border-t border-slate-200 grid grid-cols-1 sm:grid-cols-2 gap-2 text-[11px]" },
                                element("div", null,
                                    element("span", { className: "text-slate-500" }, "Authorized Reviewer:"),
                                    ' ',
                                    element("strong", { className: "text-slate-800" }, assignment.releasedBy.fullName)),
                                element("div", null,
                                    element("span", { className: "text-slate-500" }, "Decision Recorded:"),
                                    ' ',
                                    element("span", { className: "font-mono text-slate-700" }, assignment.releasedAt)))),
                            assignment.releaseNotes && (element("div", { className: "mt-2.5 p-2.5 rounded bg-white border border-slate-200 text-xs text-slate-700" },
                                element("span", { className: "font-semibold text-slate-900 block mb-0.5" }, "Authorization Review Note:"),
                                element("p", { className: "italic text-slate-600" }, assignment.releaseNotes)))),
                        element("div", { className: "p-3 bg-blue-50/50 border border-blue-200/70 rounded-lg text-blue-900 flex items-start gap-2.5" },
                            element(Info, { className: "w-4 h-4 text-blue-600 shrink-0 mt-0.5" }),
                            element("div", { className: "text-[11px] leading-relaxed" },
                                element("strong", null, "Backend Dependency Rule:"),
                                " Dependent infrastructure activities in work zone ",
                                element("strong", null, assignment.zoneName),
                                " (such as Backfilling or Road Resurfacing) remain strictly blocked until this prerequisite work package has been completed and authorized for release.")),
                        canRelease && (element("div", { className: "pt-2 flex justify-end" },
                            element("button", { onClick: () => {
                                    setReleaseDecision(assignment.releaseStatus === 'REJECTED' ? 'RELEASED' : (assignment.releaseStatus || 'RELEASED'));
                                    setIsReleaseModalOpen(true);
                                }, className: "inline-flex items-center gap-1.5 px-3.5 py-2 bg-[#2563EB] hover:bg-[#1D4ED8] text-white shadow-[0_2px_8px_rgba(37,99,235,0.22)] rounded-lg font-semibold text-xs transition-colors shadow-sm" },
                                element(UserCheck, { className: "w-3.5 h-3.5 text-blue-400" }),
                                element("span", null, "Record Prerequisite Release Decision")))))),
                element("div", { className: "bg-white rounded-xl border border-surface-border p-5 shadow-card" },
                    element("div", { className: "flex items-center justify-between mb-4 pb-3 border-b border-surface-border" },
                        element("div", { className: "flex items-center gap-2" },
                            element(Sparkles, { className: "w-4 h-4 text-[#2563EB]" }),
                            element("h3", { className: "font-bold text-sm text-slate-900" }, "Upcoming Lifecycle Modules")),
                        element("span", { className: "text-[10px] font-mono font-semibold px-2.5 py-0.5 rounded-full bg-blue-50 text-[#1D4ED8] border border-blue-200" }, "Architectural Modules")),
                    element("div", { className: "grid grid-cols-1 sm:grid-cols-2 gap-3" },
                        element("div", { className: "p-3.5 rounded-xl bg-blue-50/70 border border-blue-200/90" },
                            element("div", { className: "flex items-center justify-between gap-2 mb-1.5" },
                                element("div", { className: "flex items-center gap-2 text-xs font-bold text-[#1D4ED8]" },
                                    element(Layers, { className: "w-3.5 h-3.5 text-[#2563EB]" }),
                                    element("span", null, "Stage 6: Dependency Engine")),
                                element("span", { className: "text-[9px] font-bold font-mono text-emerald-700 bg-emerald-50 px-2 py-0.5 rounded-full border border-emerald-200 shrink-0" }, "LIVE ACTIVE")),
                            element("p", { className: "text-[11px] text-slate-600 leading-relaxed" }, "Sequential activity gating, transactional work zone locking, and authorized operational clearance verification.")),
                        element("div", { className: "p-3.5 rounded-xl bg-slate-50 border border-slate-200/90" },
                            element("div", { className: "flex items-center gap-2 text-xs font-bold text-slate-900 mb-1.5" },
                                element(Camera, { className: "w-3.5 h-3.5 text-[#2563EB]" }),
                                element("span", null, "Stage 8: Photo Evidence Vault")),
                            element("p", { className: "text-[11px] text-slate-600 leading-relaxed" }, "Cryptographic SHA-256 verified field photography with GPS telemetry and EXIF metadata preservation.")),
                        element("div", { className: "p-3.5 rounded-xl bg-slate-50 border border-slate-200/90" },
                            element("div", { className: "flex items-center gap-2 text-xs font-bold text-slate-900 mb-1.5" },
                                element(FileCheck2, { className: "w-3.5 h-3.5 text-[#2563EB]" }),
                                element("span", null, "Stage 9 & 10: Quality Assessment")),
                            element("p", { className: "text-[11px] text-slate-600 leading-relaxed" }, "AI-assisted computer vision defect detection and explainable compliance findings.")),
                        element("div", { className: "p-3.5 rounded-xl bg-slate-50 border border-slate-200/90" },
                            element("div", { className: "flex items-center gap-2 text-xs font-bold text-slate-900 mb-1.5" },
                                element(Landmark, { className: "w-3.5 h-3.5 text-[#2563EB]" }),
                                element("span", null, "Stage 11: Human Inspection Review")),
                            element("p", { className: "text-[11px] text-slate-600 leading-relaxed" }, "Field engineer review queue, physical measurement verification, and corrective actions.")))),
                element("div", { className: "bg-white rounded-xl border border-surface-border p-6 shadow-card space-y-6", id: "work-assignment-evidence-section" },
                    element("div", { className: "flex items-center justify-between pb-4 border-b border-surface-border" },
                        element("div", { className: "flex items-center gap-2.5" },
                            element("div", { className: "w-9 h-9 rounded-lg bg-indigo-50 border border-indigo-200 flex items-center justify-center text-indigo-600" },
                                element(Camera, { className: "w-5 h-5" })),
                            element("div", null,
                                element("h2", { className: "text-sm font-bold text-slate-900 uppercase tracking-wider" }, "Photographic Field Evidence & Verification"),
                                element("p", { className: "text-xs text-slate-500" }, "High-resolution site documentation with cryptographic SHA-256 integrity checks.")))),
                    element(EvidenceUploadPanel, { assignmentId: assignment.id, onUploadSuccess: () => setEvidenceRefreshKey((k) => k + 1) }),
                    element("div", null,
                        element("h3", { className: "text-xs font-bold text-slate-800 uppercase tracking-wider mb-3" }, "Submitted Photographic Records"),
                        element(EvidenceGallery, { assignmentId: assignment.id, refreshKey: evidenceRefreshKey })))),
            element("div", { className: "space-y-6" },
                element("div", { className: "bg-white rounded-xl border border-surface-border p-5 shadow-card" },
                    element("h2", { className: "text-sm font-bold text-slate-900 uppercase tracking-wider flex items-center gap-2 mb-4" },
                        element(HardHat, { className: "w-4 h-4 text-blue-600" }),
                        "Assigned Vendor"),
                    element("div", { className: "space-y-3 text-xs" },
                        element("div", null,
                            element("span", { className: "text-slate-500 font-medium block" }, "Vendor Enterprise"),
                            element("span", { className: "text-slate-900 font-bold text-sm block mt-0.5" }, assignment.vendorName)),
                        element("div", { className: "flex items-center justify-between py-2 border-y border-slate-100" },
                            element("span", { className: "text-slate-500" }, "Vendor Code"),
                            element("span", { className: "font-mono font-semibold text-slate-800" }, assignment.vendorCode)),
                        element("div", { className: "flex items-center justify-between" },
                            element("span", { className: "text-slate-500" }, "Primary Contact"),
                            element("span", { className: "font-medium text-slate-800" }, "Authorized Personnel")),
                        element("div", { className: "pt-2" },
                            element(Link, { to: `/vendors/${assignment.vendorId}`, className: "w-full inline-flex items-center justify-center gap-2 px-3 py-2 bg-slate-50 hover:bg-slate-100 text-slate-700 border border-slate-200 rounded-lg text-xs font-semibold transition-colors" },
                                element(Building2, { className: "w-3.5 h-3.5" }),
                                "View Vendor Profile")))),
                element("div", { className: "bg-white rounded-xl border border-surface-border p-5 shadow-card" },
                    element("h2", { className: "text-sm font-bold text-slate-900 uppercase tracking-wider flex items-center gap-2 mb-4" },
                        element(Clock, { className: "w-4 h-4 text-blue-600" }),
                        "Recorded Audit Events"),
                    element("div", { className: "relative pl-6 space-y-5 before:content-[''] before:absolute before:left-2.5 before:top-2 before:bottom-2 before:w-0.5 before:bg-slate-200 text-xs" },
                        element("div", { className: "relative" },
                            element("span", { className: "absolute -left-6 top-0.5 w-3 h-3 rounded-full bg-blue-500 border-2 border-white ring-2 ring-blue-100" }),
                            element("div", { className: "font-semibold text-slate-900" }, "Work Package Created"),
                            element("div", { className: "text-[11px] text-slate-500" },
                                "By ",
                                assignment.createdBy?.fullName || 'Project Admin',
                                " (",
                                assignment.createdBy?.email || 'System',
                                ")"),
                            element("div", { className: "text-[10px] font-mono text-slate-400 mt-0.5" }, assignment.createdAt)),
                        element("div", { className: "relative" },
                            element("span", { className: "absolute -left-6 top-0.5 w-3 h-3 rounded-full bg-blue-500 border-2 border-white ring-2 ring-blue-100" }),
                            element("div", { className: "font-semibold text-slate-900" }, "Vendor Assigned"),
                            element("div", { className: "text-[11px] text-slate-500" },
                                "Allocated to ",
                                assignment.vendorName),
                            element("div", { className: "text-[10px] font-mono text-slate-400 mt-0.5" }, assignment.createdAt)),
                        (assignment.status === 'ACCEPTED' || assignment.status === 'IN_PROGRESS' || assignment.status === 'COMPLETED') && (element("div", { className: "relative" },
                            element("span", { className: "absolute -left-6 top-0.5 w-3 h-3 rounded-full bg-emerald-500 border-2 border-white ring-2 ring-emerald-100" }),
                            element("div", { className: "font-semibold text-slate-900" }, "Assignment Accepted"),
                            element("div", { className: "text-[11px] text-slate-500" }, "Acknowledged by contractor"),
                            element("div", { className: "text-[10px] font-mono text-slate-400 mt-0.5" }, assignment.updatedAt))),
                        assignment.status === 'REJECTED' && (element("div", { className: "relative" },
                            element("span", { className: "absolute -left-6 top-0.5 w-3 h-3 rounded-full bg-rose-500 border-2 border-white ring-2 ring-rose-100" }),
                            element("div", { className: "font-semibold text-slate-900" }, "Assignment Rejected"),
                            element("div", { className: "text-[11px] text-rose-600" }, "Contractor declined assignment"),
                            element("div", { className: "text-[10px] font-mono text-slate-400 mt-0.5" }, assignment.updatedAt))),
                        (assignment.status === 'IN_PROGRESS' || assignment.status === 'COMPLETED' || assignment.actualStartDate) && (element("div", { className: "relative" },
                            element("span", { className: "absolute -left-6 top-0.5 w-3 h-3 rounded-full bg-indigo-500 border-2 border-white ring-2 ring-indigo-100" }),
                            element("div", { className: "font-semibold text-slate-900" }, "Physical Work Commenced"),
                            element("div", { className: "text-[11px] text-slate-500" }, "Field operations initiated"),
                            element("div", { className: "text-[10px] font-mono text-slate-400 mt-0.5" }, assignment.actualStartDate || assignment.updatedAt))),
                        assignment.status === 'CANCELLED' && (element("div", { className: "relative" },
                            element("span", { className: "absolute -left-6 top-0.5 w-3 h-3 rounded-full bg-rose-500 border-2 border-white ring-2 ring-rose-100" }),
                            element("div", { className: "font-semibold text-slate-900" }, "Assignment Cancelled"),
                            element("div", { className: "text-[11px] text-rose-600" }, "Work package deactivated"),
                            element("div", { className: "text-[10px] font-mono text-slate-400 mt-0.5" }, assignment.updatedAt))),
                        assignment.releaseStatus && assignment.releaseStatus !== 'PENDING_RELEASE' && (element("div", { className: "relative" },
                            element("span", { className: `absolute -left-6 top-0.5 w-3 h-3 rounded-full border-2 border-white ring-2 ${assignment.releaseStatus === 'RELEASED' ? 'bg-emerald-500 ring-emerald-100' : 'bg-rose-500 ring-rose-100'}` }),
                            element("div", { className: "font-semibold text-slate-900" },
                                "Prerequisite Release ",
                                assignment.releaseStatus === 'RELEASED' ? 'Approved' : 'Rejected'),
                            element("div", { className: "text-[11px] text-slate-500" },
                                "By ",
                                assignment.releasedBy?.fullName || 'Authorized Field Engineer',
                                " (",
                                assignment.releasedBy?.email || 'System',
                                ")"),
                            assignment.releaseNotes && (element("div", { className: "text-[11px] text-slate-700 bg-slate-50 p-2 rounded mt-1 border border-slate-200" },
                                element("strong", null, "Review Note:"),
                                " ",
                                assignment.releaseNotes)),
                            element("div", { className: "text-[10px] font-mono text-slate-400 mt-0.5" }, assignment.releasedAt || assignment.updatedAt))))))),
        element(Modal, { isOpen: isActionModalOpen, onClose: () => {
                setIsActionModalOpen(false);
                setActionReason('');
                setActionType(null);
                setActionError(null);
            }, title: actionType === 'CANCEL' ? 'Cancel Work Assignment' : 'Reject Work Assignment' },
            element("div", { className: "space-y-4" },
                element("p", { className: "text-xs text-slate-600" }, actionType === 'CANCEL'
                    ? 'Please specify a valid operational reason for cancelling this infrastructure assignment. This action will be permanently recorded in the audit trail.'
                    : 'Please provide the vendor rationale for declining this work assignment. Project administrators will be notified.'),
                actionError && (element("div", { className: "p-3 rounded-lg bg-rose-50 border border-rose-200 text-xs text-rose-700" }, actionError)),
                element("div", null,
                    element("label", { className: "block text-xs font-semibold text-slate-700 mb-1" }, actionType === 'CANCEL' ? 'Cancellation Justification *' : 'Rejection Reason *'),
                    element("textarea", { rows: 3, value: actionReason, onChange: (e) => setActionReason(e.target.value), placeholder: "Provide a detailed explanation...", className: "w-full px-3 py-2 text-xs border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500" })),
                element("div", { className: "flex justify-end gap-3 pt-3 border-t border-slate-200" },
                    element("button", { type: "button", onClick: () => setIsActionModalOpen(false), disabled: actionSubmitting, className: "px-4 py-2 text-xs font-semibold text-slate-600 hover:bg-slate-100 rounded-lg" }, "Close"),
                    element("button", { type: "button", onClick: () => {
                            if (actionType === 'CANCEL') {
                                handleStatusTransition('CANCELLED', actionReason);
                            }
                            else if (actionType === 'REJECT') {
                                handleStatusTransition('REJECTED', actionReason);
                            }
                        }, disabled: actionSubmitting || !actionReason.trim(), className: "px-4 py-2 text-xs font-semibold bg-rose-600 hover:bg-rose-700 text-white rounded-lg disabled:opacity-50" }, actionSubmitting ? 'Processing...' : actionType === 'CANCEL' ? 'Confirm Cancellation' : 'Confirm Rejection')))),
        element(Modal, { isOpen: isReleaseModalOpen, onClose: () => {
                setIsReleaseModalOpen(false);
                setReleaseNotes('');
                setReleaseError(null);
            }, title: "Authorized Prerequisite Release Clearance" },
            element("div", { className: "space-y-4" },
                element("div", { className: "p-3 bg-blue-50 border border-blue-200 rounded-lg text-xs text-blue-900 leading-relaxed" },
                    element("span", { className: "font-semibold block mb-0.5" }, "Operational Release Directive"),
                    "Record an authorized operational clearance decision for ",
                    element("strong", null, assignment.workTypeDisplayName),
                    " (",
                    assignment.assignmentCode,
                    ") in work zone ",
                    element("strong", null, assignment.zoneName),
                    ". Only released activities allow successor infrastructure work to proceed."),
                releaseError && (element("div", { className: "p-3 rounded-lg bg-rose-50 border border-rose-200 text-xs text-rose-700" }, releaseError)),
                element("div", null,
                    element("label", { className: "block text-xs font-semibold text-slate-700 mb-1.5" },
                        "Clearance Decision ",
                        element("span", { className: "text-rose-500" }, "*")),
                    element("div", { className: "grid grid-cols-2 gap-3" },
                        element("button", { type: "button", onClick: () => setReleaseDecision('RELEASED'), className: `p-3 rounded-lg border text-left flex flex-col gap-1 transition-all ${releaseDecision === 'RELEASED'
                                ? 'border-emerald-500 bg-emerald-50/50 text-emerald-950 ring-1 ring-emerald-500'
                                : 'border-slate-200 hover:bg-slate-50 text-slate-700'}` },
                            element("div", { className: "flex items-center gap-1.5 font-bold text-xs text-emerald-800" },
                                element(CheckCircle2, { className: "w-4 h-4 text-emerald-600" }),
                                element("span", null, "RELEASED")),
                            element("span", { className: "text-[11px] text-slate-600" }, "Grant operational clearance. Authorize dependent activities.")),
                        element("button", { type: "button", onClick: () => setReleaseDecision('REJECTED'), className: `p-3 rounded-lg border text-left flex flex-col gap-1 transition-all ${releaseDecision === 'REJECTED'
                                ? 'border-rose-500 bg-rose-50/50 text-rose-950 ring-1 ring-rose-500'
                                : 'border-slate-200 hover:bg-slate-50 text-slate-700'}` },
                            element("div", { className: "flex items-center gap-1.5 font-bold text-xs text-rose-800" },
                                element(XCircle, { className: "w-4 h-4 text-rose-600" }),
                                element("span", null, "REJECTED")),
                            element("span", { className: "text-[11px] text-slate-600" }, "Deny clearance. Block dependent work until remediated.")))),
                element("div", null,
                    element("label", { className: "block text-xs font-semibold text-slate-700 mb-1" },
                        "Mandatory Review Note / Field Verification Log ",
                        element("span", { className: "text-rose-500" }, "*")),
                    element("textarea", { rows: 3, value: releaseNotes, onChange: (e) => setReleaseNotes(e.target.value), placeholder: "Record physical trenching inspection observations, municipal depth verification, clearance reference numbers...", className: "w-full px-3 py-2 text-xs border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500" })),
                element("div", { className: "flex justify-end gap-3 pt-3 border-t border-slate-200" },
                    element("button", { type: "button", onClick: () => setIsReleaseModalOpen(false), disabled: releaseSubmitting, className: "px-4 py-2 text-xs font-semibold text-slate-600 hover:bg-slate-100 rounded-lg" }, "Cancel"),
                    element("button", { type: "button", onClick: handlePrerequisiteRelease, disabled: releaseSubmitting || !releaseNotes.trim(), className: `px-4 py-2 text-xs font-semibold rounded-lg text-white shadow-sm transition-colors ${releaseDecision === 'RELEASED'
                            ? 'bg-emerald-600 hover:bg-emerald-700 disabled:opacity-50'
                            : 'bg-rose-600 hover:bg-rose-700 disabled:opacity-50'}` }, releaseSubmitting ? 'Recording Clearance...' : releaseDecision === 'RELEASED' ? 'Confirm Release Clearance' : 'Reject Prerequisite Clearance'))))));
};
