import {element,Fragment,localSignal,derive,observe,stable,reference,authState,themeState} from "../view";

import { Link } from '../navigation';
import { FolderKanban, Search, Download, RefreshCw, Activity, AlertCircle } from "../icons";
import { PageContainer } from '../components/layout/PageContainer';
import { PageHeader } from '../components/common/PageHeader';
import { analyticsService } from '../services/analyticsService';
export const ProjectAnalyticsPage = () => {
    const [loading, setLoading] = localSignal(true);
    const [projects, setProjects] = localSignal([]);
    const [search, setSearch] = localSignal('');
    const [exporting, setExporting] = localSignal(false);
    const fetchProjects = stable(async () => {
        setLoading(true);
        try {
            const data = await analyticsService.getAllProjectsPerformance();
            setProjects(data);
        }
        catch (err) {
            console.error('Failed to load project performance analytics:', err);
        }
        finally {
            setLoading(false);
        }
    }, []);
    observe(() => {
        fetchProjects();
    }, [fetchProjects]);
    const handleExportCsv = async () => {
        setExporting(true);
        try {
            const job = await analyticsService.exportReport({
                reportType: 'PROJECT_PERFORMANCE',
                format: 'CSV',
            });
            const blob = await analyticsService.downloadReportContent(job.id);
            const url = window.URL.createObjectURL(blob);
            const a = document.createElement('a');
            a.href = url;
            a.download = `project_performance_report_${Date.now()}.csv`;
            a.click();
            window.URL.revokeObjectURL(url);
        }
        catch (err) {
            console.error('Failed to export project analytics CSV:', err);
            alert('Failed to export project analytics CSV');
        }
        finally {
            setExporting(false);
        }
    };
    const filteredProjects = projects.filter((p) => {
        if (!search.trim())
            return true;
        const q = search.toLowerCase();
        return (p.projectName.toLowerCase().includes(q) ||
            p.projectCode.toLowerCase().includes(q) ||
            (p.clientName && p.clientName.toLowerCase().includes(q)));
    });
    const totalBudget = projects.reduce((acc, curr) => acc + (curr.budget || 0), 0);
    const totalSettled = projects.reduce((acc, curr) => acc + (curr.simulatedSettledTotal || 0), 0);
    const totalOrders = projects.reduce((acc, curr) => acc + (curr.totalAssignments || 0), 0);
    return (element(PageContainer, null,
        element(PageHeader, { title: "Project analytics", subtitle: "Compare completion, milestones and simulated payments.", badge: element("span", { className: "px-2.5 py-1 text-xs font-semibold bg-blue-50 text-blue-700 rounded-full border border-blue-200 flex items-center gap-1.5" },
                element(FolderKanban, { className: "w-3.5 h-3.5 text-blue-600" }),
                projects.length,
                " Master Projects"), actions: element("div", { className: "flex items-center gap-2" },
                element("button", { onClick: handleExportCsv, disabled: exporting || projects.length === 0, className: "px-3 py-1.5 text-xs font-semibold text-slate-700 bg-white border border-slate-200 rounded-lg hover:bg-slate-50 flex items-center gap-1.5 disabled:opacity-50" },
                    element(Download, { className: `w-3.5 h-3.5 ${exporting ? 'animate-bounce' : ''}` }),
                    "Export Projects CSV"),
                element("button", { onClick: fetchProjects, disabled: loading, className: "p-1.5 text-slate-600 bg-white border border-slate-200 rounded-lg hover:bg-slate-50 disabled:opacity-50", title: "Refresh" },
                    element(RefreshCw, { className: `w-4 h-4 ${loading ? 'animate-spin' : ''}` }))) }),
        element("div", { className: "bg-amber-500/10 border border-amber-500/30 rounded-xl p-3.5 mb-6 flex items-start gap-3" },
            element(AlertCircle, { className: "w-5 h-5 text-amber-500 shrink-0 mt-0.5" }),
            element("div", { className: "text-xs text-amber-900/90 leading-relaxed" },
                element("span", { className: "font-bold uppercase tracking-wider text-[11px] block mb-0.5 text-amber-700" }, "Financial Simulation Notice"),
                "Milestone values, approved payments, and settled amounts are simulated workflow records for governance simulation. No actual banking transfers or statutory disbursements are executed.")),
        element("div", { className: "grid grid-cols-2 sm:grid-cols-4 gap-4 mb-6" },
            element("div", { className: "bg-white rounded-xl p-4 border border-surface-border shadow-card" },
                element("span", { className: "text-xs font-semibold text-slate-500 uppercase tracking-wider block mb-1" }, "Total Initiatives"),
                element("div", { className: "text-2xl font-bold text-slate-900" }, projects.length),
                element("div", { className: "text-[11px] text-slate-400 mt-1" }, "Managed corridors")),
            element("div", { className: "bg-white rounded-xl p-4 border border-surface-border shadow-card" },
                element("span", { className: "text-xs font-semibold text-slate-500 uppercase tracking-wider block mb-1" }, "Total Work Orders"),
                element("div", { className: "text-2xl font-bold text-blue-700" }, totalOrders),
                element("div", { className: "text-[11px] text-slate-400 mt-1" }, "Across all zones")),
            element("div", { className: "bg-white rounded-xl p-4 border border-surface-border shadow-card" },
                element("span", { className: "text-xs font-semibold text-slate-500 uppercase tracking-wider block mb-1" }, "Aggregate Budget"),
                element("div", { className: "text-2xl font-bold text-slate-900 font-mono" },
                    "\u20B9",
                    (totalBudget / 100000).toFixed(2),
                    " L"),
                element("div", { className: "text-[11px] text-slate-400 mt-1" }, "Allocated project funds")),
            element("div", { className: "bg-white rounded-xl p-4 border border-surface-border shadow-card" },
                element("span", { className: "text-xs font-semibold text-slate-500 uppercase tracking-wider block mb-1" }, "Simulated Settled"),
                element("div", { className: "text-2xl font-bold text-emerald-700 font-mono" },
                    "\u20B9",
                    (totalSettled / 100000).toFixed(2),
                    " L"),
                element("div", { className: "text-[11px] text-amber-600 font-medium mt-1" }, "Simulated disbursements"))),
        element("div", { className: "bg-white rounded-xl p-4 border border-surface-border shadow-card mb-6 flex items-center justify-between" },
            element("div", { className: "relative w-full md:w-80" },
                element(Search, { className: "w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" }),
                element("input", { type: "text", placeholder: "Search project name, code, client...", value: search, onChange: (e) => setSearch(e.target.value), className: "w-full pl-9 pr-3 py-2 text-xs border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500/20" }))),
        element("div", { className: "bg-white rounded-xl border border-surface-border shadow-card overflow-hidden mb-6" },
            element("div", { className: "overflow-x-auto" },
                element("table", { className: "w-full text-left border-collapse text-xs" },
                    element("thead", null,
                        element("tr", { className: "bg-slate-50 border-b border-slate-200 font-semibold text-slate-600" },
                            element("th", { className: "py-3 px-4" }, "Project & Code"),
                            element("th", { className: "py-3 px-4" }, "Status"),
                            element("th", { className: "py-3 px-4 text-right" }, "Work Orders"),
                            element("th", { className: "py-3 px-4 text-right" }, "Completion %"),
                            element("th", { className: "py-3 px-4 text-right" }, "On-Time %"),
                            element("th", { className: "py-3 px-4 text-right" }, "QA Pass %"),
                            element("th", { className: "py-3 px-4 text-right" }, "Rework %"),
                            element("th", { className: "py-3 px-4 text-right" }, "Milestones"),
                            element("th", { className: "py-3 px-4 text-right" }, "Simulated Settled"),
                            element("th", { className: "py-3 px-4 text-center" }, "Audit Feed"))),
                    element("tbody", { className: "divide-y divide-slate-100" },
                        loading && (element("tr", null,
                            element("td", { colSpan: 10, className: "py-12 text-center text-slate-400" },
                                element(RefreshCw, { className: "w-5 h-5 animate-spin mx-auto text-blue-600 mb-2" }),
                                "Aggregating project performance data..."))),
                        !loading && filteredProjects.length === 0 && (element("tr", null,
                            element("td", { colSpan: 10, className: "py-12 text-center text-slate-400" }, "No projects found matching criteria."))),
                        !loading &&
                            filteredProjects.map((p) => {
                                return (element("tr", { key: p.projectId, className: "hover:bg-slate-50/80 transition-colors" },
                                    element("td", { className: "py-3 px-4 font-medium text-slate-900" },
                                        element(Link, { to: `/projects/${p.projectId}`, className: "font-bold hover:text-blue-600 hover:underline block" }, p.projectName),
                                        element("span", { className: "font-mono text-[11px] text-slate-400" }, p.projectCode)),
                                    element("td", { className: "py-3 px-4" },
                                        element("span", { className: "px-2 py-0.5 rounded text-[11px] font-semibold bg-blue-50 text-blue-700 border border-blue-200" }, p.projectStatus)),
                                    element("td", { className: "py-3 px-4 text-right" },
                                        element("div", { className: "font-semibold text-slate-800" }, p.totalAssignments),
                                        element("div", { className: "text-[10px] text-slate-400" },
                                            p.completedAssignments,
                                            " done / ",
                                            p.overdueCount,
                                            " overdue")),
                                    element("td", { className: "py-3 px-4 text-right font-semibold text-slate-800" },
                                        p.completionRate?.toFixed(1) ?? '0.0',
                                        "%"),
                                    element("td", { className: "py-3 px-4 text-right font-semibold text-slate-800" },
                                        p.onTimeRate?.toFixed(1) ?? '0.0',
                                        "%"),
                                    element("td", { className: "py-3 px-4 text-right font-semibold text-blue-700" },
                                        p.qualityPassRate?.toFixed(1) ?? '0.0',
                                        "%"),
                                    element("td", { className: "py-3 px-4 text-right font-semibold text-rose-700" },
                                        p.reworkRate?.toFixed(1) ?? '0.0',
                                        "%"),
                                    element("td", { className: "py-3 px-4 text-right" },
                                        element("div", { className: "font-semibold text-slate-800" },
                                            p.completedMilestones,
                                            " / ",
                                            p.totalMilestones),
                                        element("div", { className: "text-[10px] text-slate-400" },
                                            "Val: \u20B9",
                                            ((p.totalMilestoneValue || 0) / 100000).toFixed(1),
                                            "L")),
                                    element("td", { className: "py-3 px-4 text-right font-mono font-bold text-emerald-700" },
                                        "\u20B9",
                                        ((p.simulatedSettledTotal || 0) / 100000).toFixed(2),
                                        " L"),
                                    element("td", { className: "py-3 px-4 text-center" },
                                        element(Link, { to: `/projects/${p.projectId}/activity`, className: "inline-flex items-center gap-1 px-2.5 py-1 text-xs font-semibold text-blue-700 bg-blue-50 border border-blue-200 rounded-lg hover:bg-blue-100", title: "Cryptographic Project Audit Trail" },
                                            element(Activity, { className: "w-3.5 h-3.5 text-blue-600" }),
                                            "Activity"))));
                            })))))));
};
export default ProjectAnalyticsPage;
