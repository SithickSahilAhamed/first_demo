import {element,Fragment,localSignal,derive,observe,stable,reference,authState,themeState} from "../view";

import { Link, routeNavigate } from '../navigation';
import { HardHat, Search, Filter, ArrowUpDown, CheckCircle2, AlertTriangle, RefreshCw, Download, Eye, Activity } from "../icons";
import { PageContainer } from '../components/layout/PageContainer';
import { PageHeader } from '../components/common/PageHeader';
import { analyticsService } from '../services/analyticsService';
export const VendorAnalyticsDirectoryPage = () => {
    const navigate = routeNavigate();
    const [loading, setLoading] = localSignal(true);
    const [vendors, setVendors] = localSignal([]);
    const [search, setSearch] = localSignal('');
    const [tierFilter, setTierFilter] = localSignal('ALL');
    const [sufficiencyFilter, setSufficiencyFilter] = localSignal('ALL');
    const [sortBy, setSortBy] = localSignal('score');
    const [selectedVendorIds, setSelectedVendorIds] = localSignal([]);
    const [exporting, setExporting] = localSignal(false);
    const fetchVendors = stable(async () => {
        setLoading(true);
        try {
            const data = await analyticsService.getAllVendorsPerformance();
            setVendors(data);
        }
        catch (err) {
            console.error('Failed to load vendor performance metrics:', err);
        }
        finally {
            setLoading(false);
        }
    }, []);
    observe(() => {
        fetchVendors();
    }, [fetchVendors]);
    const toggleSelectVendor = (id) => {
        setSelectedVendorIds((prev) => prev.includes(id) ? prev.filter((vId) => vId !== id) : [...prev, id]);
    };
    const handleExportCsv = async () => {
        setExporting(true);
        try {
            const job = await analyticsService.exportReport({
                reportType: 'VENDOR_PERFORMANCE',
                format: 'CSV',
            });
            // Download directly
            const blob = await analyticsService.downloadReportContent(job.id);
            const url = window.URL.createObjectURL(blob);
            const a = document.createElement('a');
            a.href = url;
            a.download = `vendor_performance_report_${Date.now()}.csv`;
            a.click();
            window.URL.revokeObjectURL(url);
        }
        catch (err) {
            console.error('Failed to export vendor performance report:', err);
            alert('Failed to generate vendor performance report');
        }
        finally {
            setExporting(false);
        }
    };
    const getTierBadge = (tier) => {
        switch (tier) {
            case 'PLATINUM':
                return (element("span", { className: "px-2 py-0.5 rounded text-[11px] font-bold bg-purple-50 text-purple-700 border border-purple-200" }, "PLATINUM"));
            case 'GOLD':
                return (element("span", { className: "px-2 py-0.5 rounded text-[11px] font-bold bg-amber-50 text-amber-700 border border-amber-200" }, "GOLD"));
            case 'SILVER':
                return (element("span", { className: "px-2 py-0.5 rounded text-[11px] font-bold bg-slate-100 text-slate-700 border border-slate-300" }, "SILVER"));
            case 'BRONZE':
                return (element("span", { className: "px-2 py-0.5 rounded text-[11px] font-bold bg-orange-50 text-orange-800 border border-orange-200" }, "BRONZE"));
            case 'PROBATION':
                return (element("span", { className: "px-2 py-0.5 rounded text-[11px] font-bold bg-rose-50 text-rose-700 border border-rose-200" }, "PROBATION"));
            default:
                return (element("span", { className: "px-2 py-0.5 rounded text-[11px] font-semibold bg-slate-100 text-slate-600" }, tier || 'STANDARD'));
        }
    };
    const filteredVendors = vendors
        .filter((v) => {
        if (tierFilter !== 'ALL' && v.rankingTier !== tierFilter)
            return false;
        if (sufficiencyFilter !== 'ALL' && v.dataSufficiencyStatus !== sufficiencyFilter)
            return false;
        if (search.trim()) {
            const q = search.toLowerCase();
            return (v.companyName.toLowerCase().includes(q) ||
                v.vendorCode.toLowerCase().includes(q));
        }
        return true;
    })
        .sort((a, b) => {
        if (sortBy === 'score')
            return (b.overallScore ?? 0) - (a.overallScore ?? 0);
        if (sortBy === 'quality')
            return (b.qualityPassRate ?? 0) - (a.qualityPassRate ?? 0);
        if (sortBy === 'onTime')
            return (b.onTimeRate ?? 0) - (a.onTimeRate ?? 0);
        if (sortBy === 'rework')
            return (a.reworkRate ?? 0) - (b.reworkRate ?? 0); // lower is better
        if (sortBy === 'completion')
            return (b.completionRate ?? 0) - (a.completionRate ?? 0);
        return 0;
    });
    const avgScore = vendors.length
        ? (vendors.reduce((acc, curr) => acc + (curr.overallScore ?? 0), 0) / vendors.length).toFixed(1)
        : '0';
    const sufficientCount = vendors.filter((v) => v.dataSufficiencyStatus === 'SUFFICIENT_DATA').length;
    return (element(PageContainer, null,
        element(PageHeader, { title: "Contractor performance", subtitle: "Compare contractor rankings and see how each score is calculated.", badge: element("span", { className: "px-2.5 py-1 text-xs font-semibold bg-blue-50 text-blue-700 rounded-full border border-blue-200 flex items-center gap-1.5" },
                element(HardHat, { className: "w-3.5 h-3.5 text-blue-600" }),
                vendors.length,
                " Contractors Evaluated"), actions: element("div", { className: "flex items-center gap-2" },
                element("button", { onClick: handleExportCsv, disabled: exporting || vendors.length === 0, className: "px-3 py-1.5 text-xs font-semibold text-slate-700 bg-white border border-slate-200 rounded-lg hover:bg-slate-50 flex items-center gap-1.5 disabled:opacity-50" },
                    element(Download, { className: `w-3.5 h-3.5 ${exporting ? 'animate-bounce' : ''}` }),
                    "Export Directory CSV"),
                element("button", { onClick: fetchVendors, disabled: loading, className: "p-1.5 text-slate-600 bg-white border border-slate-200 rounded-lg hover:bg-slate-50 disabled:opacity-50", title: "Refresh" },
                    element(RefreshCw, { className: `w-4 h-4 ${loading ? 'animate-spin' : ''}` }))) }),
        element("div", { className: "grid grid-cols-2 sm:grid-cols-4 gap-4 mb-6" },
            element("div", { className: "bg-white rounded-xl p-4 border border-surface-border shadow-card" },
                element("span", { className: "text-xs font-semibold text-slate-500 uppercase tracking-wider block mb-1" }, "Total Evaluated"),
                element("div", { className: "text-2xl font-bold text-slate-900" }, vendors.length),
                element("div", { className: "text-[11px] text-slate-400 mt-1" }, "Empanelled contractors")),
            element("div", { className: "bg-white rounded-xl p-4 border border-surface-border shadow-card" },
                element("span", { className: "text-xs font-semibold text-slate-500 uppercase tracking-wider block mb-1" }, "Mean Performance Score"),
                element("div", { className: "text-2xl font-bold text-blue-700" },
                    avgScore,
                    " / 100"),
                element("div", { className: "text-[11px] text-slate-400 mt-1" }, "Weighted governance index")),
            element("div", { className: "bg-white rounded-xl p-4 border border-surface-border shadow-card" },
                element("span", { className: "text-xs font-semibold text-slate-500 uppercase tracking-wider block mb-1" }, "Data Sufficiency"),
                element("div", { className: "text-2xl font-bold text-emerald-700" },
                    sufficientCount,
                    " / ",
                    vendors.length),
                element("div", { className: "text-[11px] text-slate-400 mt-1" }, "Meets sample threshold (3+ jobs)")),
            element("div", { className: "bg-white rounded-xl p-4 border border-surface-border shadow-card" },
                element("span", { className: "text-xs font-semibold text-slate-500 uppercase tracking-wider block mb-1" }, "Scoring Framework"),
                element("div", { className: "text-2xl font-bold text-blue-700" },
                    "v",
                    vendors[0]?.scoringConfigurationVersion ?? 1),
                element("div", { className: "text-[11px] text-slate-400 mt-1" }, "Active enterprise matrix"))),
        element("div", { className: "bg-white rounded-xl p-4 border border-surface-border shadow-card mb-6 space-y-3" },
            element("div", { className: "flex flex-col md:flex-row items-center justify-between gap-4" },
                element("div", { className: "relative w-full md:w-80" },
                    element(Search, { className: "w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" }),
                    element("input", { type: "text", placeholder: "Filter contractor name or code...", value: search, onChange: (e) => setSearch(e.target.value), className: "w-full pl-9 pr-3 py-2 text-xs border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500/20" })),
                element("div", { className: "flex flex-wrap items-center gap-3 w-full md:w-auto" },
                    element("div", { className: "flex items-center gap-1.5 text-xs text-slate-500" },
                        element(Filter, { className: "w-3.5 h-3.5" }),
                        element("span", null, "Tier:"),
                        element("select", { value: tierFilter, onChange: (e) => setTierFilter(e.target.value), className: "px-2 py-1.5 border border-slate-200 rounded-lg bg-white text-xs font-medium" },
                            element("option", { value: "ALL" }, "All Tiers"),
                            element("option", { value: "PLATINUM" }, "Platinum"),
                            element("option", { value: "GOLD" }, "Gold"),
                            element("option", { value: "SILVER" }, "Silver"),
                            element("option", { value: "BRONZE" }, "Bronze"),
                            element("option", { value: "PROBATION" }, "Probation"))),
                    element("div", { className: "flex items-center gap-1.5 text-xs text-slate-500" },
                        element("span", null, "Sufficiency:"),
                        element("select", { value: sufficiencyFilter, onChange: (e) => setSufficiencyFilter(e.target.value), className: "px-2 py-1.5 border border-slate-200 rounded-lg bg-white text-xs font-medium" },
                            element("option", { value: "ALL" }, "All"),
                            element("option", { value: "SUFFICIENT_DATA" }, "Sufficient Data (3+)"),
                            element("option", { value: "INSUFFICIENT_DATA" }, "Insufficient Data"))),
                    element("div", { className: "flex items-center gap-1.5 text-xs text-slate-500" },
                        element(ArrowUpDown, { className: "w-3.5 h-3.5" }),
                        element("span", null, "Sort:"),
                        element("select", { value: sortBy, onChange: (e) => setSortBy(e.target.value), className: "px-2 py-1.5 border border-slate-200 rounded-lg bg-white text-xs font-medium" },
                            element("option", { value: "score" }, "Overall Score"),
                            element("option", { value: "quality" }, "Quality Pass %"),
                            element("option", { value: "onTime" }, "On-Time %"),
                            element("option", { value: "rework" }, "Lowest Rework %"),
                            element("option", { value: "completion" }, "Completion %"))))),
            selectedVendorIds.length > 0 && (element("div", { className: "flex items-center justify-between p-2.5 bg-blue-50 border border-blue-200 rounded-lg text-xs" },
                element("span", { className: "font-semibold text-blue-800" },
                    selectedVendorIds.length,
                    " vendor(s) selected for side-by-side comparison"),
                element("div", { className: "flex items-center gap-2" },
                    element("button", { onClick: () => setSelectedVendorIds([]), className: "text-slate-500 hover:text-slate-700 underline text-xs" }, "Deselect All"),
                    element("button", { disabled: selectedVendorIds.length < 2, onClick: () => navigate(`/analytics/vendor-comparison?vendors=${selectedVendorIds.join(',')}`), className: "px-3 py-1.5 bg-blue-600 text-white rounded font-bold hover:bg-blue-700 disabled:opacity-50" },
                        "Launch Side-by-Side Comparison (",
                        selectedVendorIds.length,
                        ")"))))),
        element("div", { className: "bg-white rounded-xl border border-surface-border shadow-card overflow-hidden mb-6" },
            element("div", { className: "overflow-x-auto" },
                element("table", { className: "w-full text-left border-collapse text-xs" },
                    element("thead", null,
                        element("tr", { className: "bg-slate-50 border-b border-slate-200 font-semibold text-slate-600" },
                            element("th", { className: "py-3 px-3 w-10 text-center" },
                                element("input", { type: "checkbox", checked: filteredVendors.length > 0 &&
                                        selectedVendorIds.length === filteredVendors.length, onChange: (e) => {
                                        if (e.target.checked) {
                                            setSelectedVendorIds(filteredVendors.map((v) => v.vendorId));
                                        }
                                        else {
                                            setSelectedVendorIds([]);
                                        }
                                    }, className: "rounded text-blue-600 focus:ring-blue-500" })),
                            element("th", { className: "py-3 px-3" }, "Contractor & Code"),
                            element("th", { className: "py-3 px-3" }, "Tier"),
                            element("th", { className: "py-3 px-3" }, "Data Status"),
                            element("th", { className: "py-3 px-3 text-right" }, "Overall Score"),
                            element("th", { className: "py-3 px-3 text-right" }, "Quality %"),
                            element("th", { className: "py-3 px-3 text-right" }, "On-Time %"),
                            element("th", { className: "py-3 px-3 text-right" }, "Rework %"),
                            element("th", { className: "py-3 px-3 text-right" }, "Turnaround"),
                            element("th", { className: "py-3 px-3 text-right" }, "Simulated Settled"),
                            element("th", { className: "py-3 px-3 text-center" }, "Actions"))),
                    element("tbody", { className: "divide-y divide-slate-100" },
                        loading && (element("tr", null,
                            element("td", { colSpan: 11, className: "py-12 text-center text-slate-400" },
                                element(RefreshCw, { className: "w-5 h-5 animate-spin mx-auto text-blue-600 mb-2" }),
                                "Calculating real database analytics metrics..."))),
                        !loading && filteredVendors.length === 0 && (element("tr", null,
                            element("td", { colSpan: 11, className: "py-12 text-center text-slate-400" }, "No contractors match filter criteria."))),
                        !loading &&
                            filteredVendors.map((v) => {
                                const isSelected = selectedVendorIds.includes(v.vendorId);
                                const score = v.overallScore ?? 0;
                                return (element("tr", { key: v.vendorId, className: `hover:bg-slate-50/80 transition-colors ${isSelected ? 'bg-blue-50/30' : ''}` },
                                    element("td", { className: "py-3 px-3 text-center" },
                                        element("input", { type: "checkbox", checked: isSelected, onChange: () => toggleSelectVendor(v.vendorId), className: "rounded text-blue-600 focus:ring-blue-500" })),
                                    element("td", { className: "py-3 px-3 font-medium text-slate-900" },
                                        element(Link, { to: `/analytics/vendors/${v.vendorId}`, className: "hover:text-blue-600 hover:underline font-bold block" }, v.companyName),
                                        element("span", { className: "font-mono text-[11px] text-slate-400" }, v.vendorCode)),
                                    element("td", { className: "py-3 px-3" }, getTierBadge(v.rankingTier)),
                                    element("td", { className: "py-3 px-3" }, v.dataSufficiencyStatus === 'SUFFICIENT_DATA' ? (element("span", { className: "inline-flex items-center gap-1 text-[11px] font-semibold text-emerald-700 bg-emerald-50 px-2 py-0.5 rounded border border-emerald-200" },
                                        element(CheckCircle2, { className: "w-3 h-3 text-emerald-600" }),
                                        "Sufficient (",
                                        v.sampleCounts?.completedAssignments ?? 0,
                                        ")")) : (element("span", { className: "inline-flex items-center gap-1 text-[11px] font-semibold text-amber-700 bg-amber-50 px-2 py-0.5 rounded border border-amber-200", title: "Sample size under 3 completed assignments" },
                                        element(AlertTriangle, { className: "w-3 h-3 text-amber-600" }),
                                        "Provisional"))),
                                    element("td", { className: "py-3 px-3 text-right" },
                                        element("div", { className: "font-bold text-slate-900 text-sm" }, score.toFixed(1)),
                                        element("div", { className: "w-20 bg-slate-100 rounded-full h-1.5 ml-auto mt-1 overflow-hidden" },
                                            element("div", { className: `h-full rounded-full ${score >= 85
                                                    ? 'bg-emerald-500'
                                                    : score >= 70
                                                        ? 'bg-blue-500'
                                                        : score >= 50
                                                            ? 'bg-amber-500'
                                                            : 'bg-rose-500'}`, style: { width: `${Math.min(100, Math.max(0, score))}%` } }))),
                                    element("td", { className: "py-3 px-3 text-right font-semibold text-slate-700" },
                                        v.qualityPassRate?.toFixed(1) ?? '0.0',
                                        "%"),
                                    element("td", { className: "py-3 px-3 text-right font-semibold text-slate-700" },
                                        v.onTimeRate?.toFixed(1) ?? '0.0',
                                        "%"),
                                    element("td", { className: "py-3 px-3 text-right text-slate-700" },
                                        v.reworkRate?.toFixed(1) ?? '0.0',
                                        "%"),
                                    element("td", { className: "py-3 px-3 text-right text-slate-600" },
                                        v.avgInspectionTurnaroundHours?.toFixed(1) ?? '0.0',
                                        "h"),
                                    element("td", { className: "py-3 px-3 text-right text-slate-700 font-mono" },
                                        "\u20B9",
                                        ((v.totalSimulatedSettled || 0) / 100000).toFixed(2),
                                        " L"),
                                    element("td", { className: "py-3 px-3 text-center" },
                                        element("div", { className: "flex items-center justify-center gap-1.5" },
                                            element(Link, { to: `/analytics/vendors/${v.vendorId}`, className: "p-1 text-blue-600 hover:text-blue-700 hover:bg-blue-50 rounded", title: "Detailed 10-KPI Dashboard" },
                                                element(Eye, { className: "w-4 h-4" })),
                                            element(Link, { to: `/vendors/${v.vendorId}/activity`, className: "p-1 text-slate-500 hover:text-slate-700 hover:bg-slate-100 rounded", title: "Contractor Audit Activity" },
                                                element(Activity, { className: "w-4 h-4" }))))));
                            }))))),
        element("div", { className: "text-[11px] text-amber-700 bg-amber-50/60 border border-amber-200/60 p-3 rounded-lg" },
            element("span", { className: "font-bold" }, "Operational Note:"),
            " Financial settlement figures (Simulated Settled) shown above are simulated workflow metrics. They represent verified milestone completion values recorded in the database, with no actual banking transactions.")));
};
export default VendorAnalyticsDirectoryPage;
