import {element,Fragment,localSignal,derive,observe,stable,reference,authState,themeState} from "../view";

import { routeParams, Link } from '../navigation';
import { ArrowLeft, Activity, Search, ShieldCheck, AlertTriangle, XCircle, CheckCircle2, RefreshCw, ExternalLink, Code2, Lock, Hash, User, Clock } from "../icons";
import { PageContainer } from '../components/layout/PageContainer';
import { PageHeader } from '../components/common/PageHeader';
import { auditService } from '../services/auditService';
export const ProjectActivityPage = () => {
    const { id: projectId } = routeParams();
    const [loading, setLoading] = localSignal(true);
    const [events, setEvents] = localSignal([]);
    const [totalElements, setTotalElements] = localSignal(0);
    const [page, setPage] = localSignal(0);
    const [pageSize] = localSignal(20);
    const [search, setSearch] = localSignal('');
    const [selectedOutcome, setSelectedOutcome] = localSignal('ALL');
    const [selectedCategory, setSelectedCategory] = localSignal('ALL');
    const [selectedEvent, setSelectedEvent] = localSignal(null);
    const [verifyStatus, setVerifyStatus] = localSignal({});
    const fetchActivity = stable(async () => {
        if (!projectId)
            return;
        setLoading(true);
        try {
            const res = await auditService.getProjectActivity(projectId, page, pageSize);
            setEvents(res.content || []);
            setTotalElements(res.totalElements || 0);
        }
        catch (err) {
            console.error('Failed to load project activity:', err);
        }
        finally {
            setLoading(false);
        }
    }, [projectId, page, pageSize]);
    observe(() => {
        fetchActivity();
    }, [fetchActivity]);
    const handleVerifyEvent = async (eventItem) => {
        setVerifyStatus((prev) => ({ ...prev, [eventItem.id]: 'verifying' }));
        try {
            const isValid = await auditService.verifySingleEvent(eventItem.id);
            setVerifyStatus((prev) => ({ ...prev, [eventItem.id]: isValid ? 'valid' : 'invalid' }));
        }
        catch {
            setVerifyStatus((prev) => ({ ...prev, [eventItem.id]: 'invalid' }));
        }
    };
    const filteredEvents = events.filter((e) => {
        if (selectedOutcome !== 'ALL' && e.outcome !== selectedOutcome)
            return false;
        if (selectedCategory !== 'ALL' && e.eventCategory !== selectedCategory)
            return false;
        if (search.trim()) {
            const q = search.toLowerCase();
            return (e.action?.toLowerCase().includes(q) ||
                e.description?.toLowerCase().includes(q) ||
                e.actorName?.toLowerCase().includes(q) ||
                e.eventCode?.toLowerCase().includes(q) ||
                e.entityType?.toLowerCase().includes(q));
        }
        return true;
    });
    const getOutcomeBadge = (outcome) => {
        switch (outcome) {
            case 'SUCCESS':
                return (element("span", { className: "inline-flex items-center gap-1 px-2 py-0.5 rounded text-xs font-semibold bg-emerald-50 text-emerald-700 border border-emerald-200" },
                    element(CheckCircle2, { className: "w-3 h-3 text-emerald-600" }),
                    " Success"));
            case 'BLOCKED':
                return (element("span", { className: "inline-flex items-center gap-1 px-2 py-0.5 rounded text-xs font-semibold bg-amber-50 text-amber-700 border border-amber-200" },
                    element(AlertTriangle, { className: "w-3 h-3 text-amber-600" }),
                    " Blocked"));
            case 'FAILURE':
                return (element("span", { className: "inline-flex items-center gap-1 px-2 py-0.5 rounded text-xs font-semibold bg-rose-50 text-rose-700 border border-rose-200" },
                    element(XCircle, { className: "w-3 h-3 text-rose-600" }),
                    " Failure"));
            default:
                return (element("span", { className: "inline-flex items-center gap-1 px-2 py-0.5 rounded text-xs font-semibold bg-slate-50 text-slate-700 border border-slate-200" }, outcome));
        }
    };
    return (element(PageContainer, null,
        element("div", { className: "mb-4" },
            element(Link, { to: `/projects/${projectId}`, className: "inline-flex items-center gap-1.5 text-xs font-medium text-slate-500 hover:text-blue-600 transition-colors" },
                element(ArrowLeft, { className: "w-3.5 h-3.5" }),
                element("span", null, "Back to Project Detail"))),
        element(PageHeader, { title: "Project activity", subtitle: "Review the history of changes to this project.", badge: element("span", { className: "px-2.5 py-1 text-xs font-semibold bg-blue-50 text-blue-700 rounded-full border border-blue-200 flex items-center gap-1.5" },
                element(Activity, { className: "w-3.5 h-3.5 text-blue-600" }),
                totalElements,
                " Events Recorded"), actions: element("div", { className: "flex items-center gap-2" },
                element(Link, { to: "/audit-trail", className: "px-3 py-1.5 text-xs font-medium text-slate-700 bg-white border border-slate-200 rounded-lg hover:bg-slate-50 flex items-center gap-1.5" },
                    element(ExternalLink, { className: "w-3.5 h-3.5" }),
                    "Global Audit Trail"),
                element("button", { onClick: fetchActivity, disabled: loading, className: "p-1.5 text-slate-600 bg-white border border-slate-200 rounded-lg hover:bg-slate-50 disabled:opacity-50", title: "Refresh" },
                    element(RefreshCw, { className: `w-4 h-4 ${loading ? 'animate-spin' : ''}` }))) }),
        element("div", { className: "bg-white rounded-xl p-4 border border-surface-border shadow-card mb-6" },
            element("div", { className: "flex flex-col md:flex-row items-center justify-between gap-4" },
                element("div", { className: "relative w-full md:w-80" },
                    element(Search, { className: "w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" }),
                    element("input", { type: "text", placeholder: "Search actions, actors, descriptions...", value: search, onChange: (e) => setSearch(e.target.value), className: "w-full pl-9 pr-3 py-2 text-xs border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500" })),
                element("div", { className: "flex flex-wrap items-center gap-3 w-full md:w-auto" },
                    element("select", { value: selectedOutcome, onChange: (e) => setSelectedOutcome(e.target.value), className: "text-xs px-3 py-2 border border-slate-200 rounded-lg bg-white focus:outline-none focus:ring-2 focus:ring-blue-500/20" },
                        element("option", { value: "ALL" }, "All Outcomes"),
                        element("option", { value: "SUCCESS" }, "Success"),
                        element("option", { value: "BLOCKED" }, "Blocked"),
                        element("option", { value: "FAILURE" }, "Failure")),
                    element("select", { value: selectedCategory, onChange: (e) => setSelectedCategory(e.target.value), className: "text-xs px-3 py-2 border border-slate-200 rounded-lg bg-white focus:outline-none focus:ring-2 focus:ring-blue-500/20" },
                        element("option", { value: "ALL" }, "All Categories"),
                        element("option", { value: "PROJECT_MANAGEMENT" }, "Project Management"),
                        element("option", { value: "WORK_ALLOCATION" }, "Work Allocation"),
                        element("option", { value: "EVIDENCE_AI" }, "Evidence & AI"),
                        element("option", { value: "HUMAN_REVIEW" }, "Quality & Inspection"),
                        element("option", { value: "FINANCIAL_WORKFLOW" }, "Financial Workflow"),
                        element("option", { value: "AUTHENTICATION" }, "Authentication"))))),
        element("div", { className: "space-y-4" },
            loading && (element("div", { className: "text-center py-12 text-slate-500 text-xs" },
                element(RefreshCw, { className: "w-6 h-6 animate-spin mx-auto text-blue-600 mb-2" }),
                "Loading project audit trail...")),
            !loading && filteredEvents.length === 0 && (element("div", { className: "bg-white rounded-xl p-12 text-center border border-surface-border shadow-card" },
                element(Activity, { className: "w-10 h-10 text-slate-300 mx-auto mb-3" }),
                element("h4", { className: "text-sm font-semibold text-slate-800" }, "No Activity Events Found"),
                element("p", { className: "text-xs text-slate-500 mt-1" }, "No audit events match the current filter criteria for this project."))),
            !loading && filteredEvents.map((eventItem) => {
                const status = verifyStatus[eventItem.id] || 'idle';
                return (element("div", { key: eventItem.id, className: "bg-white rounded-xl p-4 border border-surface-border shadow-card hover:border-slate-300 transition-all" },
                    element("div", { className: "flex flex-col md:flex-row md:items-center justify-between gap-3" },
                        element("div", { className: "flex items-start gap-3" },
                            element("div", { className: "w-8 h-8 rounded-lg bg-slate-100 border border-slate-200 flex items-center justify-center shrink-0 mt-0.5" },
                                element(Activity, { className: "w-4 h-4 text-slate-600" })),
                            element("div", null,
                                element("div", { className: "flex flex-wrap items-center gap-2" },
                                    element("span", { className: "font-mono text-xs font-bold text-blue-700 bg-blue-50 px-2 py-0.5 rounded border border-blue-100" }, eventItem.eventCode || eventItem.action),
                                    getOutcomeBadge(eventItem.outcome),
                                    element("span", { className: "text-xs text-slate-500" },
                                        "Entity: ",
                                        element("span", { className: "font-semibold text-slate-700" }, eventItem.entityType),
                                        " (",
                                        eventItem.entityId?.slice(0, 8),
                                        ")")),
                                element("p", { className: "text-xs text-slate-700 font-medium mt-1" }, eventItem.description || eventItem.action),
                                element("div", { className: "flex flex-wrap items-center gap-4 text-[11px] text-slate-400 mt-2" },
                                    element("span", { className: "flex items-center gap-1" },
                                        element(User, { className: "w-3 h-3" }),
                                        eventItem.actorName || 'System',
                                        " (",
                                        eventItem.actorRole || 'SYSTEM',
                                        ")"),
                                    element("span", { className: "flex items-center gap-1" },
                                        element(Clock, { className: "w-3 h-3" }),
                                        new Date(eventItem.createdAt).toLocaleString()),
                                    eventItem.sequenceNumber !== undefined && (element("span", { className: "flex items-center gap-1 font-mono" },
                                        element(Hash, { className: "w-3 h-3" }),
                                        "Seq #",
                                        eventItem.sequenceNumber))))),
                        element("div", { className: "flex items-center gap-2 self-end md:self-center shrink-0" },
                            status === 'valid' && (element("span", { className: "inline-flex items-center gap-1 text-[11px] font-semibold text-emerald-700 bg-emerald-50 px-2 py-1 rounded border border-emerald-200" },
                                element(ShieldCheck, { className: "w-3.5 h-3.5 text-emerald-600" }),
                                " SHA-256 Valid")),
                            status === 'invalid' && (element("span", { className: "inline-flex items-center gap-1 text-[11px] font-semibold text-rose-700 bg-rose-50 px-2 py-1 rounded border border-rose-200" },
                                element(AlertTriangle, { className: "w-3.5 h-3.5 text-rose-600" }),
                                " Tampered")),
                            status === 'idle' && (element("button", { onClick: () => handleVerifyEvent(eventItem), className: "px-2.5 py-1 text-xs font-medium text-slate-700 bg-slate-50 border border-slate-200 rounded-lg hover:bg-slate-100 flex items-center gap-1", title: "Verify event cryptographic signature" },
                                element(Lock, { className: "w-3 h-3 text-slate-500" }),
                                "Verify Hash")),
                            status === 'verifying' && (element("span", { className: "text-xs text-slate-400 flex items-center gap-1 px-2 py-1" },
                                element(RefreshCw, { className: "w-3 h-3 animate-spin text-blue-600" }),
                                "Verifying...")),
                            element("button", { onClick: () => setSelectedEvent(eventItem), className: "px-2.5 py-1 text-xs font-medium text-blue-700 bg-blue-50 border border-blue-200 rounded-lg hover:bg-blue-100 flex items-center gap-1" },
                                element(Code2, { className: "w-3 h-3 text-blue-600" }),
                                "Payload")))));
            })),
        totalElements > pageSize && (element("div", { className: "flex items-center justify-between mt-6 pt-4 border-t border-slate-200 text-xs text-slate-500" },
            element("div", null,
                "Showing ",
                page * pageSize + 1,
                " to ",
                Math.min((page + 1) * pageSize, totalElements),
                " of ",
                totalElements,
                " events"),
            element("div", { className: "flex items-center gap-2" },
                element("button", { onClick: () => setPage((p) => Math.max(0, p - 1)), disabled: page === 0, className: "px-3 py-1 border border-slate-200 rounded bg-white hover:bg-slate-50 disabled:opacity-50" }, "Previous"),
                element("span", { className: "font-semibold text-slate-700" },
                    "Page ",
                    page + 1),
                element("button", { onClick: () => setPage((p) => p + 1), disabled: (page + 1) * pageSize >= totalElements, className: "px-3 py-1 border border-slate-200 rounded bg-white hover:bg-slate-50 disabled:opacity-50" }, "Next")))),
        selectedEvent && (element("div", { className: "fixed inset-0 z-50 flex items-center justify-center bg-navy-950/60 backdrop-blur-sm p-4" },
            element("div", { className: "bg-white rounded-xl shadow-2xl border border-slate-200 max-w-2xl w-full max-h-[85vh] flex flex-col" },
                element("div", { className: "flex items-center justify-between p-4 border-b border-slate-200 bg-slate-50/50" },
                    element("div", { className: "flex items-center gap-2" },
                        element(Code2, { className: "w-4 h-4 text-blue-600" }),
                        element("h3", { className: "font-bold text-sm text-slate-800" }, "Canonical Audit Payload & Cryptographic Proof")),
                    element("button", { onClick: () => setSelectedEvent(null), className: "text-slate-400 hover:text-slate-600 text-lg font-bold" }, "\u00D7")),
                element("div", { className: "p-4 overflow-y-auto space-y-4 text-xs" },
                    element("div", { className: "grid grid-cols-2 gap-3 bg-slate-50 p-3 rounded-lg border border-slate-200 font-mono text-[11px]" },
                        element("div", null,
                            element("span", { className: "text-slate-400 block" }, "Event Code:"),
                            element("span", { className: "font-bold text-slate-700" }, selectedEvent.eventCode || selectedEvent.action)),
                        element("div", null,
                            element("span", { className: "text-slate-400 block" }, "Chain Scope:"),
                            element("span", { className: "font-bold text-slate-700" }, selectedEvent.chainScope)),
                        element("div", null,
                            element("span", { className: "text-slate-400 block" }, "Sequence Number:"),
                            element("span", { className: "font-bold text-slate-700" },
                                "#",
                                selectedEvent.sequenceNumber ?? 'N/A')),
                        element("div", null,
                            element("span", { className: "text-slate-400 block" }, "Outcome:"),
                            element("span", { className: "font-bold text-slate-700" }, selectedEvent.outcome)),
                        element("div", { className: "col-span-2" },
                            element("span", { className: "text-slate-400 block" }, "Event Hash (SHA-256):"),
                            element("span", { className: "text-blue-700 break-all" }, selectedEvent.eventHash || 'N/A')),
                        element("div", { className: "col-span-2" },
                            element("span", { className: "text-slate-400 block" }, "Previous Hash:"),
                            element("span", { className: "text-slate-600 break-all" }, selectedEvent.previousHash || 'GENESIS'))),
                    element("div", null,
                        element("span", { className: "font-semibold text-slate-700 block mb-1" }, "Normalized Event Payload:"),
                        element("pre", { className: "p-3 bg-slate-900 text-blue-400 rounded-lg overflow-x-auto text-[11px] font-mono whitespace-pre-wrap" }, selectedEvent.eventPayload
                            ? JSON.stringify(JSON.parse(selectedEvent.eventPayload), null, 2)
                            : JSON.stringify(selectedEvent, null, 2)))),
                element("div", { className: "p-4 border-t border-slate-200 bg-slate-50 flex justify-end" },
                    element("button", { onClick: () => setSelectedEvent(null), className: "px-4 py-1.5 text-xs font-semibold text-white bg-slate-800 hover:bg-slate-700 rounded-lg transition-colors" }, "Close")))))));
};
export default ProjectActivityPage;
