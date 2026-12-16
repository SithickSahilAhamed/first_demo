import {element,Fragment,localSignal,derive,observe,stable,reference,authState,themeState} from "../view";

import { FileSpreadsheet, Download, RefreshCw, CheckCircle2, Clock, AlertTriangle, AlertCircle, FileCheck2 } from "../icons";
import { PageContainer } from '../components/layout/PageContainer';
import { PageHeader } from '../components/common/PageHeader';
import { analyticsService } from '../services/analyticsService';
const REPORT_TYPES = [
    {
        type: 'VENDOR_PERFORMANCE',
        label: 'Contractor Performance & 10-KPI Evaluation',
        description: 'Empirical KPI rates, explainable weighted scores, ranking tiers, and sample counts.',
    },
    {
        type: 'PROJECT_PERFORMANCE',
        label: 'Master Project Delivery Velocity & Progress',
        description: 'Corridor completion velocity, work order tallies, milestone disbursements, and rates.',
    },
    {
        type: 'WORK_ASSIGNMENT',
        label: 'Operational Work Allocation Ledger',
        description: 'All work assignment orders across zones, dates, contractors, and live statuses.',
    },
    {
        type: 'QUALITY_INSPECTION',
        label: 'Quality Inspection & AI Evidence Verification',
        description: 'First-pass inspection results, checklist evaluations, and human sign-off history.',
    },
    {
        type: 'CORRECTIVE_ACTION',
        label: 'Corrective Action & Rework Tracking',
        description: 'Defect remediation tickets, vendor response times, and verification outcomes.',
    },
    {
        type: 'AUDIT_EVENT',
        label: 'Cryptographic Enterprise Audit Trail',
        description: 'Tamper-evident audit log with canonical SHA-256 hashes and sequence chaining.',
    },
    {
        type: 'MILESTONE_FINANCIAL',
        label: 'Milestone Claims & Simulated Settlements',
        description: 'Commercial agreements, payment authorizations, and simulated financial settlements.',
    },
];
export const ReportsPage = () => {
    const [loading, setLoading] = localSignal(false);
    const [jobs, setJobs] = localSignal([]);
    const [selectedType, setSelectedType] = localSignal('VENDOR_PERFORMANCE');
    const [startDate, setStartDate] = localSignal('');
    const [endDate, setEndDate] = localSignal('');
    const [exporting, setExporting] = localSignal(false);
    const [downloadingId, setDownloadingId] = localSignal(null);
    const fetchJobs = stable(async () => {
        setLoading(true);
        try {
            const pageData = await analyticsService.getReportJobs(0, 20);
            setJobs(pageData.content || []);
        }
        catch (err) {
            console.error('Failed to load report export jobs:', err);
        }
        finally {
            setLoading(false);
        }
    }, []);
    observe(() => {
        fetchJobs();
    }, [fetchJobs]);
    const handleGenerateReport = async (e) => {
        e.preventDefault();
        setExporting(true);
        try {
            const req = {
                reportType: selectedType,
                format: 'CSV',
                startDate: startDate || undefined,
                endDate: endDate || undefined,
            };
            const job = await analyticsService.exportReport(req);
            // Trigger instant direct download
            await handleDownload(job.id, job.fileName);
            await fetchJobs();
        }
        catch (err) {
            console.error('Failed to generate report:', err);
            alert('Failed to generate report export');
        }
        finally {
            setExporting(false);
        }
    };
    const handleDownload = async (jobId, fileName) => {
        setDownloadingId(jobId);
        try {
            const blob = await analyticsService.downloadReportContent(jobId);
            const url = window.URL.createObjectURL(blob);
            const a = document.createElement('a');
            a.href = url;
            a.download = fileName || `infrapulse_export_${jobId}.csv`;
            document.body.appendChild(a);
            a.click();
            a.remove();
            window.URL.revokeObjectURL(url);
        }
        catch (err) {
            console.error('Failed to download report content:', err);
            alert('Failed to download report file');
        }
        finally {
            setDownloadingId(null);
        }
    };
    const getStatusBadge = (status) => {
        switch (status) {
            case 'COMPLETED':
                return (element("span", { className: "inline-flex items-center gap-1 text-[11px] font-semibold text-emerald-700 bg-emerald-50 px-2 py-0.5 rounded border border-emerald-200" },
                    element(CheckCircle2, { className: "w-3 h-3 text-emerald-600" }),
                    " Ready"));
            case 'GENERATING':
            case 'PENDING':
                return (element("span", { className: "inline-flex items-center gap-1 text-[11px] font-semibold text-amber-700 bg-amber-50 px-2 py-0.5 rounded border border-amber-200" },
                    element(Clock, { className: "w-3 h-3 text-amber-600 animate-spin" }),
                    " Processing"));
            case 'FAILED':
                return (element("span", { className: "inline-flex items-center gap-1 text-[11px] font-semibold text-rose-700 bg-rose-50 px-2 py-0.5 rounded border border-rose-200" },
                    element(AlertTriangle, { className: "w-3 h-3 text-rose-600" }),
                    " Failed"));
            default:
                return element("span", null, status);
        }
    };
    return (element(PageContainer, null,
        element(PageHeader, { title: "Reports", subtitle: "Export activity, contractor performance and work records as CSV files.", badge: element("span", { className: "px-2.5 py-1 text-xs font-semibold bg-blue-50 text-blue-700 rounded-full border border-blue-200 flex items-center gap-1.5" },
                element(FileSpreadsheet, { className: "w-3.5 h-3.5 text-blue-600" }),
                "CSV Export Engine"), actions: element("button", { onClick: fetchJobs, disabled: loading, className: "p-1.5 text-slate-600 bg-white border border-slate-200 rounded-lg hover:bg-slate-50 disabled:opacity-50", title: "Refresh Jobs" },
                element(RefreshCw, { className: `w-4 h-4 ${loading ? 'animate-spin' : ''}` })) }),
        element("div", { className: "bg-amber-500/10 border border-amber-500/30 rounded-xl p-3.5 mb-6 flex items-start gap-3" },
            element(AlertCircle, { className: "w-5 h-5 text-amber-500 shrink-0 mt-0.5" }),
            element("div", { className: "text-xs text-amber-900/90 leading-relaxed" },
                element("span", { className: "font-bold uppercase tracking-wider text-[11px] block mb-0.5 text-amber-700" }, "Exported Financial Data Simulation Notice"),
                "All financial figures, payment authorizations, and settlement amounts exported in these reports represent simulated testbed records for workflow validation. They are not legal accounting records.")),
        element("div", { className: "bg-white rounded-xl p-6 border border-surface-border shadow-card mb-8" },
            element("h3", { className: "font-bold text-sm text-slate-800 mb-4 flex items-center gap-2" },
                element(FileCheck2, { className: "w-4 h-4 text-blue-600" }),
                element("span", null, "Generate New CSV Report")),
            element("form", { onSubmit: handleGenerateReport, className: "space-y-6" },
                element("div", null,
                    element("label", { className: "block text-xs font-semibold text-slate-700 mb-2" }, "Select Dataset to Export:"),
                    element("div", { className: "grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3" }, REPORT_TYPES.map((rt) => {
                        const isSelected = selectedType === rt.type;
                        return (element("div", { key: rt.type, onClick: () => setSelectedType(rt.type), className: `p-3.5 rounded-xl border cursor-pointer transition-all ${isSelected
                                ? 'border-blue-500 bg-blue-50/40 ring-2 ring-blue-500/20'
                                : 'border-slate-200 hover:border-slate-300 bg-white'}` },
                            element("div", { className: "flex items-center justify-between mb-1" },
                                element("span", { className: "font-bold text-xs text-slate-900" }, rt.label),
                                isSelected && (element(CheckCircle2, { className: "w-4 h-4 text-blue-600 shrink-0" }))),
                            element("p", { className: "text-[11px] text-slate-500 leading-normal" }, rt.description)));
                    }))),
                element("div", { className: "grid grid-cols-1 sm:grid-cols-3 gap-4 pt-2 border-t border-slate-100" },
                    element("div", null,
                        element("label", { className: "block text-xs font-semibold text-slate-700 mb-1" }, "Start Date (Optional)"),
                        element("input", { type: "date", value: startDate, onChange: (e) => setStartDate(e.target.value), className: "w-full px-3 py-2 text-xs border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500/20" })),
                    element("div", null,
                        element("label", { className: "block text-xs font-semibold text-slate-700 mb-1" }, "End Date (Optional)"),
                        element("input", { type: "date", value: endDate, onChange: (e) => setEndDate(e.target.value), className: "w-full px-3 py-2 text-xs border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500/20" })),
                    element("div", null,
                        element("label", { className: "block text-xs font-semibold text-slate-700 mb-1" }, "Export Format"),
                        element("input", { type: "text", disabled: true, value: "Comma Separated Values (.CSV)", className: "w-full px-3 py-2 text-xs border border-slate-200 rounded-lg bg-slate-50 text-slate-600 font-semibold cursor-not-allowed" }))),
                element("div", { className: "flex items-center justify-end pt-2" },
                    element("button", { type: "submit", disabled: exporting, className: "px-5 py-2.5 text-xs font-bold text-white bg-blue-600 hover:bg-blue-700 rounded-lg shadow-sm flex items-center gap-2 disabled:opacity-50 transition-colors" },
                        element(Download, { className: `w-4 h-4 ${exporting ? 'animate-bounce' : ''}` }),
                        exporting ? 'Generating & Downloading...' : 'Generate & Export CSV Report')))),
        element("div", { className: "bg-white rounded-xl border border-surface-border shadow-card overflow-hidden" },
            element("div", { className: "p-4 border-b border-slate-200 bg-slate-50/50 flex items-center justify-between" },
                element("h4", { className: "font-bold text-xs uppercase tracking-wider text-slate-700" }, "Report Generation History & Downloads"),
                element("span", { className: "text-xs text-slate-400 font-mono" },
                    jobs.length,
                    " Reports Logged")),
            element("div", { className: "overflow-x-auto" },
                element("table", { className: "w-full text-left border-collapse text-xs" },
                    element("thead", null,
                        element("tr", { className: "bg-slate-50 border-b border-slate-200 font-semibold text-slate-600" },
                            element("th", { className: "py-3 px-4" }, "Report Code & File"),
                            element("th", { className: "py-3 px-4" }, "Type"),
                            element("th", { className: "py-3 px-4" }, "Format"),
                            element("th", { className: "py-3 px-4" }, "Status"),
                            element("th", { className: "py-3 px-4 text-right" }, "Records"),
                            element("th", { className: "py-3 px-4" }, "Created At"),
                            element("th", { className: "py-3 px-4 text-center" }, "Action"))),
                    element("tbody", { className: "divide-y divide-slate-100" },
                        jobs.length === 0 && (element("tr", null,
                            element("td", { colSpan: 7, className: "py-12 text-center text-slate-400" }, "No export jobs executed yet. Generate your first report above!"))),
                        jobs.map((job) => (element("tr", { key: job.id, className: "hover:bg-slate-50/80 transition-colors" },
                            element("td", { className: "py-3 px-4 font-medium text-slate-900" },
                                element("div", { className: "font-mono font-bold text-blue-800" }, job.reportCode),
                                element("div", { className: "text-[11px] text-slate-400 font-mono" }, job.fileName)),
                            element("td", { className: "py-3 px-4 text-slate-700 font-medium" }, job.reportType),
                            element("td", { className: "py-3 px-4 font-mono font-semibold text-slate-600" }, job.format),
                            element("td", { className: "py-3 px-4" }, getStatusBadge(job.status)),
                            element("td", { className: "py-3 px-4 text-right font-mono font-semibold text-slate-800" },
                                job.recordCount,
                                " rows"),
                            element("td", { className: "py-3 px-4 text-slate-500 text-[11px]" }, new Date(job.createdAt).toLocaleString()),
                            element("td", { className: "py-3 px-4 text-center" },
                                element("button", { onClick: () => handleDownload(job.id, job.fileName), disabled: job.status !== 'COMPLETED' || downloadingId === job.id, className: "inline-flex items-center gap-1 px-3 py-1 text-xs font-semibold text-blue-700 bg-blue-50 border border-blue-200 rounded-lg hover:bg-blue-100 disabled:opacity-40" },
                                    element(Download, { className: `w-3.5 h-3.5 ${downloadingId === job.id ? 'animate-bounce' : ''}` }),
                                    "Download")))))))))));
};
export default ReportsPage;
