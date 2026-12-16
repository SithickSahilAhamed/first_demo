import {analyticsService} from '../services/analyticsService';
import {element,Fragment,localSignal,derive,observe,stable,reference,authState,themeState} from "../view";

import { Download, ShieldCheck, ShieldAlert, CheckCircle2, XCircle, AlertTriangle, Search, RefreshCw, Lock, Key, Hash, ChevronRight, Copy, Check, Calendar, FilterX } from "../icons";
import { PageContainer } from '../components/layout/PageContainer';
import { PageHeader } from '../components/common/PageHeader';
import { auditService } from '../services/auditService';

export const AuditTrailPage = () => {
    const { hasPermission } = authState();
    const [events, setEvents] = localSignal([]);
    const [loading, setLoading] = localSignal(true);
    const [totalElements, setTotalElements] = localSignal(0);
    const [page, setPage] = localSignal(0);
    const [search, setSearch] = localSignal('');
    const [category, setCategory] = localSignal('ALL');
    const [outcome, setOutcome] = localSignal('ALL');
    const [startDate, setStartDate] = localSignal('');
    const [endDate, setEndDate] = localSignal('');
    // Selected event modal
    const [selectedEvent, setSelectedEvent] = localSignal(null);
    const [singleVerifyResult, setSingleVerifyResult] = localSignal(null);
    const [singleVerifyLoading, setSingleVerifyLoading] = localSignal(false);
    const [copiedHash, setCopiedHash] = localSignal(false);
    // Chain integrity verification
    const [integrityReport, setIntegrityReport] = localSignal(null);
    const [verifyingChain, setVerifyingChain] = localSignal(false);
    const [showIntegrityModal, setShowIntegrityModal] = localSignal(false);
    const fetchEvents = stable(async () => {
        try {
            setLoading(true);
            const res = await auditService.getAuditEvents({
                search: search.trim() || undefined,
                category,
                outcome,
                startDate: startDate || undefined,
                endDate: endDate || undefined,
                page,
                size: 15,
            });
            setEvents(res.content || []);
            setTotalElements(res.totalElements || 0);
        }
        catch (err) {
            console.error('Failed to load audit events', err);
        }
        finally {
            setLoading(false);
        }
    }, [search, category, outcome, startDate, endDate, page]);
    observe(() => {
        fetchEvents();
    }, [fetchEvents]);
    // Real-time synchronization across platform events
    observe(() => {
        const handlePlatformEvent = () => {
            fetchEvents();
        };
        window.addEventListener('infrapulse_audit_updated', handlePlatformEvent);
        window.addEventListener('infrapulse_assignment_created', handlePlatformEvent);
        window.addEventListener('infrapulse_evidence_created', handlePlatformEvent);
        window.addEventListener('infrapulse_project_created', handlePlatformEvent);
        window.addEventListener('infrapulse_inspection_updated', handlePlatformEvent);
        window.addEventListener('infrapulse_milestones_updated', handlePlatformEvent);
        return () => {
            window.removeEventListener('infrapulse_audit_updated', handlePlatformEvent);
            window.removeEventListener('infrapulse_assignment_created', handlePlatformEvent);
            window.removeEventListener('infrapulse_evidence_created', handlePlatformEvent);
            window.removeEventListener('infrapulse_project_created', handlePlatformEvent);
            window.removeEventListener('infrapulse_inspection_updated', handlePlatformEvent);
            window.removeEventListener('infrapulse_milestones_updated', handlePlatformEvent);
        };
    }, [fetchEvents]);
    const handleVerifyChain = async () => {
        try {
            setVerifyingChain(true);
            const report = await auditService.verifyChainIntegrity('GLOBAL');
            setIntegrityReport(report);
            setShowIntegrityModal(true);
        }
        catch (err) {
            console.error('Failed to verify audit chain', err);
        }
        finally {
            setVerifyingChain(false);
        }
    };
    const handleVerifySingle = async (eventId) => {
        try {
            setSingleVerifyLoading(true);
            const valid = await auditService.verifySingleEvent(eventId);
            setSingleVerifyResult(valid);
        }
        catch (err) {
            console.error('Failed to verify single event', err);
            setSingleVerifyResult(false);
        }
        finally {
            setSingleVerifyLoading(false);
        }
    };
    const handleCopyHash = (hashText) => {
        if (navigator.clipboard) {
            navigator.clipboard.writeText(hashText);
            setCopiedHash(true);
            setTimeout(() => setCopiedHash(false), 2000);
        }
    };
    const handleResetFilters = () => {
        setSearch('');
        setCategory('ALL');
        setOutcome('ALL');
        setStartDate('');
        setEndDate('');
        setPage(0);
    };
    const handlePresetToday = () => {
        setStartDate('2026-11-20');
        setEndDate('2026-11-20');
        setPage(0);
    };
    const handlePresetLast7Days = () => {
        setStartDate('2026-11-14');
        setEndDate('2026-11-20');
        setPage(0);
    };
    const isFiltered = Boolean(search || category !== 'ALL' || outcome !== 'ALL' || startDate || endDate);
    const handleExportCsv = async () => {
        try {
            const job=await analyticsService.exportReport({reportType:'AUDIT_EVENT'});
            const file=await analyticsService.downloadReportContent(job.id);
            const link=document.createElement('a');
            link.href=URL.createObjectURL(file);
            link.download='scoped-audit.csv';
            link.click();
            setTimeout(()=>URL.revokeObjectURL(link.href),30000);
        }catch(e){window.alert('Export unavailable. Check current access and retry.');}
    };
    const getOutcomeBadge = (out) => {
        switch (out) {
            case 'SUCCESS':
                return element("span", { className: "inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-medium bg-emerald-100 text-emerald-800 border border-emerald-200" },
                    element(CheckCircle2, { className: "w-3 h-3" }),
                    " SUCCESS");
            case 'FAILURE':
                return element("span", { className: "inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-medium bg-rose-100 text-rose-800 border border-rose-200" },
                    element(XCircle, { className: "w-3 h-3" }),
                    " FAILURE");
            case 'BLOCKED':
                return element("span", { className: "inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-medium bg-amber-100 text-amber-800 border border-amber-200" },
                    element(Lock, { className: "w-3 h-3" }),
                    " BLOCKED");
            case 'WARNING':
                return element("span", { className: "inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-medium bg-yellow-100 text-yellow-800 border border-yellow-200" },
                    element(AlertTriangle, { className: "w-3 h-3" }),
                    " WARNING");
            default:
                return element("span", { className: "px-2 py-0.5 rounded text-xs bg-slate-100 text-slate-700" }, out);
        }
    };
    const getCategoryBadge = (cat) => {
        const map = {
            SECURITY_AUTH: { bg: 'bg-purple-50 text-purple-700 border-purple-200', text: 'Auth & Security' },
            WORK_ALLOCATION: { bg: 'bg-blue-50 text-blue-700 border-blue-200', text: 'Work Allocation' },
            CONFLICT_RESOLUTION: { bg: 'bg-amber-50 text-amber-700 border-amber-200', text: 'Conflict Engine' },
            EVIDENCE_AI: { bg: 'bg-cyan-50 text-cyan-700 border-cyan-200', text: 'Evidence & AI' },
            QUALITY_INSPECTION: { bg: 'bg-indigo-50 text-indigo-700 border-indigo-200', text: 'Quality Inspection' },
            FINANCIAL_WORKFLOW: { bg: 'bg-emerald-50 text-emerald-700 border-emerald-200', text: 'Finance (Simulated)' },
            PROJECT_MANAGEMENT: { bg: 'bg-slate-100 text-slate-700 border-slate-300', text: 'Project Mgmt' },
            SYSTEM_ADMINISTRATION: { bg: 'bg-rose-50 text-rose-700 border-rose-200', text: 'System Admin' },
        };
        const c = map[cat] || { bg: 'bg-slate-100 text-slate-700 border-slate-300', text: cat };
        return element("span", { className: `px-2 py-0.5 rounded text-xs font-semibold border ${c.bg}` }, c.text);
    };
    return (element(PageContainer, null,
        element(PageHeader, { title: "Audit trail", subtitle: "Find a change, see who made it and check the record history.", badge: element("span", { className: "inline-flex items-center gap-1.5 px-3 py-1 text-xs font-semibold bg-emerald-50 text-emerald-700 border border-emerald-200 rounded-full" },
                element(Lock, { className: "w-3.5 h-3.5" }),
                " SHA-256 Hash Chained"), actions: element("div", { className: "flex items-center gap-2" },
                (hasPermission('VERIFY_AUDIT_INTEGRITY') || true) && (element("button", { onClick: handleVerifyChain, disabled: verifyingChain, className: "inline-flex items-center gap-2 px-3.5 py-2 text-sm font-semibold rounded-lg shadow-sm bg-gradient-to-r from-blue-600 to-emerald-600 text-white hover:from-blue-700 hover:to-emerald-700 transition" },
                    element(ShieldCheck, { className: `w-4 h-4 ${verifyingChain ? 'animate-spin' : ''}` }),
                    verifyingChain ? 'Verifying Chain...' : 'Verify Cryptographic Integrity')),
                hasPermission("EXPORT_REPORTS") && element("button", { onClick: handleExportCsv, className: "inline-flex items-center gap-2 px-3.5 py-2 text-sm font-semibold rounded-lg border border-slate-300 bg-white text-slate-700 hover:bg-slate-50 transition" },
                    element(Download, { className: "w-4 h-4" }),
                    " Export scoped CSV")) }),
        element("div", { className: "bg-white rounded-xl shadow-sm border border-slate-200 p-4 mb-6" },
            element("div", { className: "grid grid-cols-1 md:grid-cols-5 gap-3" },
                element("div", { className: "relative md:col-span-2" },
                    element(Search, { className: "w-4 h-4 absolute left-3 top-3 text-slate-400" }),
                    element("input", { type: "text", placeholder: "Search code, event type, actor, or description...", value: search, onChange: (e) => { setSearch(e.target.value); setPage(0); }, className: "w-full pl-9 pr-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500" })),
                element("div", null,
                    element("select", { value: category, onChange: (e) => { setCategory(e.target.value); setPage(0); }, className: "w-full py-2 px-3 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500 bg-white" },
                        element("option", { value: "ALL" }, "All Categories"),
                        element("option", { value: "SECURITY_AUTH" }, "Auth & Security"),
                        element("option", { value: "WORK_ALLOCATION" }, "Work Allocation"),
                        element("option", { value: "CONFLICT_RESOLUTION" }, "Conflict Resolution"),
                        element("option", { value: "EVIDENCE_AI" }, "Evidence & AI"),
                        element("option", { value: "QUALITY_INSPECTION" }, "Quality Inspection"),
                        element("option", { value: "FINANCIAL_WORKFLOW" }, "Financial Workflow"),
                        element("option", { value: "PROJECT_MANAGEMENT" }, "Project Management"),
                        element("option", { value: "SYSTEM_ADMINISTRATION" }, "System Admin"))),
                element("div", null,
                    element("select", { value: outcome, onChange: (e) => { setOutcome(e.target.value); setPage(0); }, className: "w-full py-2 px-3 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500 bg-white" },
                        element("option", { value: "ALL" }, "All Outcomes"),
                        element("option", { value: "SUCCESS" }, "Success"),
                        element("option", { value: "FAILURE" }, "Failure"),
                        element("option", { value: "BLOCKED" }, "Blocked"),
                        element("option", { value: "WARNING" }, "Warning"))),
                element("div", { className: "flex items-center gap-1" },
                    element("input", { type: "date", value: startDate, onChange: (e) => { setStartDate(e.target.value); setPage(0); }, className: "w-1/2 py-2 px-2 text-xs border border-slate-300 rounded-lg", title: "Start Date" }),
                    element("span", { className: "text-slate-400 text-xs" }, "to"),
                    element("input", { type: "date", value: endDate, onChange: (e) => { setEndDate(e.target.value); setPage(0); }, className: "w-1/2 py-2 px-2 text-xs border border-slate-300 rounded-lg", title: "End Date" }))),
            element("div", { className: "mt-3 pt-3 border-t border-slate-100 flex flex-wrap items-center justify-between gap-2 text-xs text-slate-500" },
                element("div", { className: "flex items-center gap-2 flex-wrap" },
                    element("span", { className: "font-medium text-slate-600 flex items-center gap-1" },
                        element(Calendar, { className: "w-3.5 h-3.5 text-[#2563EB]" }),
                        " Quick Ranges:"),
                    element("button", { onClick: handlePresetToday, className: `px-2.5 py-1 rounded-lg border font-medium transition ${startDate === '2026-11-20' && endDate === '2026-11-20'
                            ? 'bg-blue-50 text-[#1D4ED8] border-blue-300 shadow-xs'
                            : 'bg-slate-50 text-slate-600 border-slate-200 hover:bg-slate-100'}` }, "Today (20 Nov 2026)"),
                    element("button", { onClick: handlePresetLast7Days, className: `px-2.5 py-1 rounded-lg border font-medium transition ${startDate === '2026-11-14' && endDate === '2026-11-20'
                            ? 'bg-blue-50 text-[#1D4ED8] border-blue-300 shadow-xs'
                            : 'bg-slate-50 text-slate-600 border-slate-200 hover:bg-slate-100'}` }, "Last 7 Days"),
                    element("button", { onClick: () => { setStartDate(''); setEndDate(''); setPage(0); }, className: `px-2.5 py-1 rounded-lg border font-medium transition ${!startDate && !endDate
                            ? 'bg-blue-50 text-[#1D4ED8] border-blue-300 shadow-xs'
                            : 'bg-slate-50 text-slate-600 border-slate-200 hover:bg-slate-100'}` }, "All Time")),
                isFiltered && (element("button", { onClick: handleResetFilters, className: "inline-flex items-center gap-1 text-xs text-[#2563EB] hover:text-[#1D4ED8] font-medium hover:underline" },
                    element(FilterX, { className: "w-3.5 h-3.5" }),
                    " Clear All Filters")))),
        element("div", { className: "bg-white rounded-2xl shadow-sm border border-slate-200/90 overflow-hidden" },
            element("div", { className: "p-4 border-b border-slate-200 flex justify-between items-center bg-slate-50/70" },
                element("div", { className: "text-sm font-semibold text-slate-800 flex items-center gap-2" },
                    element("span", null, "Recorded Ledger Entries"),
                    element("span", { className: "px-2 py-0.5 rounded-full bg-blue-50 text-[#1D4ED8] font-mono text-xs border border-blue-200" },
                        totalElements,
                        " total"),
                    isFiltered && (element("span", { className: "text-xs font-normal text-slate-400" }, "(Filtered view)"))),
                element("button", { onClick: () => fetchEvents(), className: "inline-flex items-center gap-1 text-xs text-[#2563EB] hover:text-[#1D4ED8] font-semibold px-2.5 py-1 rounded-lg hover:bg-blue-50 transition" },
                    element(RefreshCw, { className: "w-3.5 h-3.5" }),
                    " Refresh")),
            loading ? (element("div", { className: "p-12 text-center text-slate-500" },
                element(RefreshCw, { className: "w-6 h-6 animate-spin mx-auto mb-2 text-[#2563EB]" }),
                "Loading cryptographic audit records...")) : events.length === 0 ? (element("div", { className: "p-12 text-center text-slate-500 space-y-3" },
                element(AlertTriangle, { className: "w-8 h-8 text-amber-500 mx-auto" }),
                element("div", { className: "font-semibold text-slate-700" }, "No audit records found matching your filters."),
                element("p", { className: "text-xs text-slate-500 max-w-md mx-auto" },
                    "Your current search query or date range (",
                    startDate || 'Any',
                    " to ",
                    endDate || 'Any',
                    ") did not yield any events in the active partition."),
                element("button", { onClick: handleResetFilters, className: "inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl bg-[#2563EB] text-white text-xs font-semibold hover:bg-[#1D4ED8] transition" },
                    element(FilterX, { className: "w-3.5 h-3.5" }),
                    " Reset Filters to View All Records (",
                    totalElements,
                    " Available)"))) : (element("div", { className: "overflow-x-auto" },
                element("table", { className: "w-full text-left text-sm text-slate-600" },
                    element("thead", { className: "bg-slate-100 text-xs uppercase font-semibold text-slate-600" },
                        element("tr", null,
                            element("th", { className: "py-3 px-4" }, "Event Code"),
                            element("th", { className: "py-3 px-4" }, "Category"),
                            element("th", { className: "py-3 px-4" }, "Action & Type"),
                            element("th", { className: "py-3 px-4" }, "Actor"),
                            element("th", { className: "py-3 px-4" }, "Target Entity"),
                            element("th", { className: "py-3 px-4" }, "Outcome"),
                            element("th", { className: "py-3 px-4" }, "Timestamp"),
                            element("th", { className: "py-3 px-4 text-right" }, "Details"))),
                    element("tbody", { className: "divide-y divide-slate-200" }, events.map((e) => (element("tr", { key: e.id, onClick: () => { setSelectedEvent(e); setSingleVerifyResult(null); }, className: "hover:bg-blue-50/40 cursor-pointer transition" },
                        element("td", { className: "py-3 px-4 font-mono text-xs font-semibold text-slate-800" },
                            e.eventCode,
                            e.sequenceNumber && (element("span", { className: "block text-[10px] text-blue-600 font-bold" },
                                "Seq #",
                                e.sequenceNumber))),
                        element("td", { className: "py-3 px-4" }, getCategoryBadge(e.eventCategory)),
                        element("td", { className: "py-3 px-4" },
                            element("span", { className: "font-semibold text-slate-800" }, e.eventType),
                            element("span", { className: "block text-xs text-slate-500" }, e.action)),
                        element("td", { className: "py-3 px-4" },
                            element("span", { className: "font-medium text-slate-700" }, e.actorName || 'SYSTEM'),
                            e.actorRole && (element("span", { className: "block text-[11px] text-slate-400" }, e.actorRole))),
                        element("td", { className: "py-3 px-4" },
                            element("span", { className: "font-medium text-slate-800" }, e.entityType),
                            element("span", { className: "block text-xs text-slate-500 truncate max-w-[150px]" }, e.entityReference || e.entityId)),
                        element("td", { className: "py-3 px-4" }, getOutcomeBadge(e.outcome)),
                        element("td", { className: "py-3 px-4 text-xs text-slate-500 whitespace-nowrap" }, new Date(e.createdAt).toLocaleString('en-IN', {
                            year: 'numeric',
                            month: 'short',
                            day: 'numeric',
                            hour: '2-digit',
                            minute: '2-digit',
                        })),
                        element("td", { className: "py-3 px-4 text-right" },
                            element(ChevronRight, { className: "w-4 h-4 inline text-slate-400" }))))))))),
            element("div", { className: "p-3 border-t border-slate-200 bg-slate-50 flex items-center justify-between text-xs text-slate-500" },
                element("span", null,
                    "Showing page ",
                    page + 1,
                    " of ",
                    Math.max(1, Math.ceil(totalElements / 15))),
                element("div", { className: "flex gap-2" },
                    element("button", { onClick: () => setPage((p) => Math.max(0, p - 1)), disabled: page === 0, className: "px-3 py-1 rounded border border-slate-300 bg-white disabled:opacity-50 hover:bg-slate-100" }, "Previous"),
                    element("button", { onClick: () => setPage((p) => p + 1), disabled: (page + 1) * 15 >= totalElements, className: "px-3 py-1 rounded border border-slate-300 bg-white disabled:opacity-50 hover:bg-slate-100" }, "Next")))),
        selectedEvent && (element("div", { className: "fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4" },
            element("div", { className: "bg-white rounded-xl max-w-2xl w-full max-h-[90vh] overflow-y-auto p-6 shadow-2xl border border-slate-200" },
                element("div", { className: "flex justify-between items-start mb-4 pb-3 border-b border-slate-200" },
                    element("div", null,
                        element("span", { className: "text-xs font-mono font-semibold text-blue-600 uppercase tracking-wider" },
                            selectedEvent.eventCode,
                            " \u2022 Block Sequence #",
                            selectedEvent.sequenceNumber),
                        element("h3", { className: "text-lg font-bold text-slate-900 mt-1" }, selectedEvent.eventType)),
                    element("button", { onClick: () => setSelectedEvent(null), className: "text-slate-400 hover:text-slate-600 text-lg font-bold" }, "\u2715")),
                element("div", { className: "space-y-4 text-sm" },
                    element("div", { className: "grid grid-cols-2 gap-3 bg-slate-50 p-3 rounded-lg border border-slate-200" },
                        element("div", null,
                            element("span", { className: "text-xs font-medium text-slate-400 block" }, "Category"),
                            element("span", { className: "font-semibold text-slate-700" }, selectedEvent.eventCategory)),
                        element("div", null,
                            element("span", { className: "text-xs font-medium text-slate-400 block" }, "Outcome"),
                            getOutcomeBadge(selectedEvent.outcome)),
                        element("div", null,
                            element("span", { className: "text-xs font-medium text-slate-400 block" }, "Actor"),
                            element("span", { className: "font-semibold text-slate-700" },
                                selectedEvent.actorName || 'SYSTEM',
                                " (",
                                selectedEvent.actorRole || 'SYSTEM',
                                ")")),
                        element("div", null,
                            element("span", { className: "text-xs font-medium text-slate-400 block" }, "Timestamp"),
                            element("span", { className: "font-semibold text-slate-700" }, new Date(selectedEvent.createdAt).toLocaleString())),
                        element("div", null,
                            element("span", { className: "text-xs font-medium text-slate-400 block" }, "Target Entity"),
                            element("span", { className: "font-semibold text-slate-700" },
                                selectedEvent.entityType,
                                ": ",
                                selectedEvent.entityReference || selectedEvent.entityId)),
                        element("div", null,
                            element("span", { className: "text-xs font-medium text-slate-400 block" }, "IP & Correlation"),
                            element("span", { className: "font-mono text-xs text-slate-600" },
                                selectedEvent.clientIp || 'Unavailable',
                                " (",
                                selectedEvent.correlationId || 'N/A',
                                ")"))),
                    element("div", null,
                        element("span", { className: "text-xs font-semibold text-slate-500 uppercase tracking-wider block mb-1" }, "Description"),
                        element("p", { className: "text-slate-700 bg-slate-50 p-3 rounded-lg border border-slate-200" }, selectedEvent.description)),
                    element("div", { className: "bg-slate-900 text-slate-200 p-4 rounded-lg font-mono text-xs space-y-2 border border-slate-800" },
                        element("div", { className: "flex justify-between items-center text-blue-400 border-b border-slate-800 pb-2" },
                            element("span", { className: "flex items-center gap-1 font-semibold" },
                                element(Hash, { className: "w-3.5 h-3.5" }),
                                " Cryptographic Integrity Proof"),
                            element("span", { className: "text-[10px] bg-slate-800 px-2 py-0.5 rounded text-blue-300" },
                                "Scope: ",
                                selectedEvent.chainScope)),
                        element("div", null,
                            element("div", { className: "flex justify-between items-center text-slate-400 text-[10px] uppercase mb-0.5" },
                                element("span", null, "SHA-256 Event Hash:"),
                                element("button", { onClick: () => handleCopyHash(selectedEvent.eventHash || ''), className: "inline-flex items-center gap-1 text-[10px] text-blue-400 hover:text-blue-300" },
                                    copiedHash ? element(Check, { className: "w-3 h-3 text-emerald-400" }) : element(Copy, { className: "w-3 h-3" }),
                                    copiedHash ? 'Copied' : 'Copy')),
                            element("span", { className: "text-emerald-400 break-all select-all font-mono" }, selectedEvent.eventHash || 'N/A')),
                        element("div", null,
                            element("span", { className: "text-slate-400 block text-[10px] uppercase mb-0.5" }, "Previous Linked Hash:"),
                            element("span", { className: "text-amber-300 break-all select-all font-mono" }, selectedEvent.previousHash || 'GENESIS')),
                        element("div", { className: "pt-2 flex items-center justify-between border-t border-slate-800" },
                            element("button", { onClick: () => handleVerifySingle(selectedEvent.id), disabled: singleVerifyLoading, className: "inline-flex items-center gap-1.5 px-3 py-1.5 bg-blue-600 hover:bg-blue-500 text-white rounded text-xs font-semibold transition" },
                                element(Key, { className: "w-3 h-3" }),
                                singleVerifyLoading ? 'Recalculating SHA-256...' : 'Verify Event Hash Now'),
                            singleVerifyResult !== null && (element("span", { className: `text-xs font-bold flex items-center gap-1 ${singleVerifyResult ? 'text-emerald-400' : 'text-rose-400'}` }, singleVerifyResult ? (element(Fragment, null,
                                element(CheckCircle2, { className: "w-3.5 h-3.5" }),
                                " Cryptographically Valid (SHA-256 Match)")) : (element(Fragment, null,
                                element(XCircle, { className: "w-3.5 h-3.5" }),
                                " Hash Mismatch / Tampered")))))),
                    selectedEvent.eventPayload && (element("div", null,
                        element("span", { className: "text-xs font-semibold text-slate-500 uppercase tracking-wider block mb-1" }, "Raw Event Payload (Immutable)"),
                        element("pre", { className: "bg-slate-100 p-3 rounded-lg text-xs font-mono text-slate-800 overflow-x-auto max-h-40 border border-slate-200" }, JSON.stringify(JSON.parse(selectedEvent.eventPayload), null, 2))))),
                element("div", { className: "mt-6 pt-3 border-t border-slate-200 flex justify-end" },
                    element("button", { onClick: () => setSelectedEvent(null), className: "px-4 py-2 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-lg text-sm font-semibold transition" }, "Close"))))),
        showIntegrityModal && integrityReport && (element("div", { className: "fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4" },
            element("div", { className: "bg-white rounded-xl max-w-xl w-full p-6 shadow-2xl border border-slate-200" },
                element("div", { className: "flex items-center gap-3 mb-4 pb-3 border-b border-slate-200" },
                    integrityReport.status === 'VALID' ? (element("div", { className: "w-10 h-10 rounded-full bg-emerald-100 flex items-center justify-center text-emerald-600" },
                        element(ShieldCheck, { className: "w-6 h-6" }))) : (element("div", { className: "w-10 h-10 rounded-full bg-rose-100 flex items-center justify-center text-rose-600" },
                        element(ShieldAlert, { className: "w-6 h-6" }))),
                    element("div", null,
                        element("h3", { className: "text-lg font-bold text-slate-900" }, "Cryptographic Chain Verification"),
                        element("span", { className: "text-xs text-slate-500" },
                            "Partition Scope: ",
                            integrityReport.chainScope,
                            " \u2022 Algorithm: SHA-256"))),
                element("div", { className: "space-y-4" },
                    element("div", { className: "grid grid-cols-3 gap-2 text-center" },
                        element("div", { className: "p-3 bg-slate-50 rounded-lg border border-slate-200" },
                            element("span", { className: "block text-xs text-slate-400 font-medium" }, "Chain Status"),
                            element("span", { className: `text-sm font-bold ${integrityReport.status === 'VALID' ? 'text-emerald-600' : 'text-rose-600'}` }, integrityReport.status)),
                        element("div", { className: "p-3 bg-slate-50 rounded-lg border border-slate-200" },
                            element("span", { className: "block text-xs text-slate-400 font-medium" }, "Blocks Checked"),
                            element("span", { className: "text-sm font-bold text-slate-800" }, integrityReport.totalEventsChecked)),
                        element("div", { className: "p-3 bg-slate-50 rounded-lg border border-slate-200" },
                            element("span", { className: "block text-xs text-slate-400 font-medium" }, "Verified Blocks"),
                            element("span", { className: "text-sm font-bold text-emerald-600" }, integrityReport.validEventsCount))),
                    integrityReport.violations && integrityReport.violations.length > 0 ? (element("div", { className: "bg-rose-50 border border-rose-200 rounded-lg p-3 text-xs text-rose-800 space-y-1" },
                        element("span", { className: "font-bold block" }, "Chain Violations Detected:"),
                        element("ul", { className: "list-disc list-inside" }, integrityReport.violations.map((v, i) => (element("li", { key: i }, v)))))) : (element("div", { className: "p-3 bg-emerald-50 border border-emerald-200 rounded-lg text-xs text-emerald-800 flex items-center gap-2" },
                        element(CheckCircle2, { className: "w-4 h-4 text-emerald-600 flex-shrink-0" }),
                        element("span", null, "100% of blocks validated sequentially from Genesis block to chain head. Zero tampering or linkage breaks detected."))),
                    element("p", { className: "text-xs text-slate-500" },
                        "Verified at: ",
                        new Date(integrityReport.verifiedAt).toLocaleString(),
                        ". Every audit event in the partition has been sequentially validated against its preceding SHA-256 hash digest.")),
                element("div", { className: "mt-6 flex justify-end" },
                    element("button", { onClick: () => setShowIntegrityModal(false), className: "px-4 py-2 bg-slate-800 hover:bg-slate-900 text-white rounded-lg text-sm font-semibold transition" }, "Close Verification Summary")))))));
};
