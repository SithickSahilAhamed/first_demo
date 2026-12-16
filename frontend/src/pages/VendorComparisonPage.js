import {element,Fragment,localSignal,derive,observe,stable,reference,authState,themeState} from "../view";

import { routeSearchParams, Link } from '../navigation';
import { ArrowLeft, TrendingUp, RefreshCw, Plus, X, AlertCircle } from "../icons";
import { BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, Legend, ResponsiveContainer } from '../charts';
import { PageContainer } from '../components/layout/PageContainer';
import { PageHeader } from '../components/common/PageHeader';
import { analyticsService } from '../services/analyticsService';
export const VendorComparisonPage = () => {
    const [searchParams, setSearchParams] = routeSearchParams();
    const [loading, setLoading] = localSignal(true);
    const [allVendors, setAllVendors] = localSignal([]);
    const [comparison, setComparison] = localSignal(null);
    const [selectedIds, setSelectedIds] = localSignal([]);
    const [addVendorId, setAddVendorId] = localSignal('');
    // Read vendorIds from searchParams
    observe(() => {
        const raw = searchParams.get('vendors');
        if (raw) {
            const ids = raw.split(',').filter(Boolean);
            setSelectedIds(ids);
        }
    }, [searchParams]);
    // Load all vendors for the dropdown
    observe(() => {
        analyticsService.getAllVendorsPerformance()
            .then((data) => {
            setAllVendors(data);
            if (selectedIds.length === 0 && data.length >= 2) {
                const initial = [data[0].vendorId, data[1].vendorId];
                setSelectedIds(initial);
                setSearchParams({ vendors: initial.join(',') });
            }
        })
            .catch((err) => console.error('Failed to load vendors list:', err));
    }, []);
    const fetchComparison = stable(async () => {
        if (selectedIds.length === 0) {
            setComparison(null);
            setLoading(false);
            return;
        }
        setLoading(true);
        try {
            const data = await analyticsService.compareVendors(selectedIds);
            setComparison(data);
        }
        catch (err) {
            console.error('Failed to compare vendors:', err);
        }
        finally {
            setLoading(false);
        }
    }, [selectedIds]);
    observe(() => {
        fetchComparison();
    }, [fetchComparison]);
    const handleAddVendor = () => {
        if (!addVendorId || selectedIds.includes(addVendorId))
            return;
        const next = [...selectedIds, addVendorId];
        setSelectedIds(next);
        setSearchParams({ vendors: next.join(',') });
        setAddVendorId('');
    };
    const handleRemoveVendor = (id) => {
        const next = selectedIds.filter((vId) => vId !== id);
        setSelectedIds(next);
        setSearchParams({ vendors: next.join(',') });
    };
    const vendors = comparison?.vendors || [];
    // Chart data: compare scores and key rates
    const chartData = vendors.map((v) => ({
        name: v.companyName.split(' ')[0],
        OverallScore: Number((v.overallScore ?? 0).toFixed(1)),
        QualityPass: Number((v.qualityPassRate ?? 0).toFixed(1)),
        OnTime: Number((v.onTimeRate ?? 0).toFixed(1)),
        Completion: Number((v.completionRate ?? 0).toFixed(1)),
        Rework: Number((v.reworkRate ?? 0).toFixed(1)),
    }));
    // Best performer detectors
    const bestScore = Math.max(...vendors.map((v) => v.overallScore ?? 0), 0);
    const bestQuality = Math.max(...vendors.map((v) => v.qualityPassRate ?? 0), 0);
    const bestOnTime = Math.max(...vendors.map((v) => v.onTimeRate ?? 0), 0);
    const lowestRework = Math.min(...vendors.map((v) => v.reworkRate ?? 100), 100);
    return (element(PageContainer, null,
        element("div", { className: "mb-4" },
            element(Link, { to: "/analytics/vendors", className: "inline-flex items-center gap-1.5 text-xs font-medium text-slate-500 hover:text-blue-600 transition-colors" },
                element(ArrowLeft, { className: "w-3.5 h-3.5" }),
                element("span", null, "Back to Contractor Directory"))),
        element(PageHeader, { title: "Compare contractors", subtitle: "Compare performance across ten measures.", badge: element("span", { className: "px-2.5 py-1 text-xs font-semibold bg-blue-50 text-blue-700 rounded-full border border-blue-200 flex items-center gap-1.5" },
                element(TrendingUp, { className: "w-3.5 h-3.5 text-blue-600" }),
                vendors.length,
                " Contractors Compared"), actions: element("button", { onClick: fetchComparison, disabled: loading, className: "p-1.5 text-slate-600 bg-white border border-slate-200 rounded-lg hover:bg-slate-50 disabled:opacity-50", title: "Refresh" },
                element(RefreshCw, { className: `w-4 h-4 ${loading ? 'animate-spin' : ''}` })) }),
        element("div", { className: "bg-white rounded-xl p-4 border border-surface-border shadow-card mb-6 flex flex-col md:flex-row items-center justify-between gap-4" },
            element("div", { className: "flex flex-wrap items-center gap-2" },
                element("span", { className: "text-xs font-bold text-slate-700" }, "Add to Comparison:"),
                element("select", { value: addVendorId, onChange: (e) => setAddVendorId(e.target.value), className: "px-3 py-1.5 text-xs border border-slate-200 rounded-lg bg-white" },
                    element("option", { value: "" }, "Select a contractor..."),
                    allVendors
                        .filter((v) => !selectedIds.includes(v.vendorId))
                        .map((v) => (element("option", { key: v.vendorId, value: v.vendorId },
                        v.companyName,
                        " (",
                        v.vendorCode,
                        ") - Score: ",
                        v.overallScore?.toFixed(1) ?? 'N/A')))),
                element("button", { onClick: handleAddVendor, disabled: !addVendorId, className: "px-3 py-1.5 text-xs font-semibold text-white bg-blue-600 hover:bg-blue-700 rounded-lg disabled:opacity-50 flex items-center gap-1" },
                    element(Plus, { className: "w-3.5 h-3.5" }),
                    "Add")),
            element("div", { className: "flex flex-wrap items-center gap-2" }, vendors.map((v) => (element("span", { key: v.vendorId, className: "inline-flex items-center gap-1.5 px-2.5 py-1 bg-slate-100 text-slate-800 rounded-full text-xs font-medium border border-slate-200" },
                v.companyName,
                element("button", { onClick: () => handleRemoveVendor(v.vendorId), className: "hover:text-rose-600", title: "Remove" },
                    element(X, { className: "w-3 h-3" }))))))),
        element("div", { className: "bg-amber-500/10 border border-amber-500/20 rounded-xl p-3 mb-6 flex items-start gap-2.5 text-xs text-amber-900" },
            element(AlertCircle, { className: "w-4 h-4 text-amber-600 shrink-0 mt-0.5" }),
            element("div", null,
                element("span", { className: "font-bold" }, "Simulated Figures:"),
                " Financial settlement figures shown in this comparison represent testbed records for governance workflow demonstration.")),
        chartData.length > 0 && (element("div", { className: "bg-white rounded-xl p-5 border border-surface-border shadow-card mb-6" },
            element("h3", { className: "font-bold text-sm text-slate-800 mb-4 flex items-center gap-2" },
                element(TrendingUp, { className: "w-4 h-4 text-blue-600" }),
                element("span", null, "Score & Rate Benchmark Overview (%)")),
            element("div", { className: "h-72 w-full" },
                element(ResponsiveContainer, { width: "100%", height: "100%" },
                    element(BarChart, { data: chartData, margin: { top: 10, right: 10, left: -20, bottom: 0 } },
                        element(CartesianGrid, { strokeDasharray: "3 3", stroke: "#F1F5F9" }),
                        element(XAxis, { dataKey: "name", tick: { fontSize: 11, fill: '#64748B' } }),
                        element(YAxis, { domain: [0, 100], tick: { fontSize: 11, fill: '#64748B' } }),
                        element(Tooltip, { contentStyle: {
                                backgroundColor: '#1E293B',
                                borderRadius: '8px',
                                border: 'none',
                                color: '#FFF',
                                fontSize: '12px',
                            } }),
                        element(Legend, { wrapperStyle: { fontSize: '11px', paddingTop: '10px' } }),
                        element(Bar, { dataKey: "OverallScore", fill: "#0D9488", name: "Overall Score", radius: [4, 4, 0, 0] }),
                        element(Bar, { dataKey: "QualityPass", fill: "#3B82F6", name: "Quality Pass %", radius: [4, 4, 0, 0] }),
                        element(Bar, { dataKey: "OnTime", fill: "#F59E0B", name: "On-Time Delivery %", radius: [4, 4, 0, 0] }),
                        element(Bar, { dataKey: "Completion", fill: "#10B981", name: "Completion Rate %", radius: [4, 4, 0, 0] }),
                        element(Bar, { dataKey: "Rework", fill: "#EF4444", name: "Rework %", radius: [4, 4, 0, 0] })))))),
        element("div", { className: "bg-white rounded-xl border border-surface-border shadow-card overflow-hidden mb-6" },
            element("div", { className: "overflow-x-auto" },
                element("table", { className: "w-full text-left border-collapse text-xs" },
                    element("thead", null,
                        element("tr", { className: "bg-slate-50 border-b border-slate-200" },
                            element("th", { className: "py-3.5 px-4 font-bold text-slate-700 w-56" }, "Metric / KPI"),
                            vendors.map((v) => (element("th", { key: v.vendorId, className: "py-3.5 px-4 font-bold text-slate-800 text-right" },
                                element("div", null, v.companyName),
                                element("span", { className: "font-mono text-[10px] text-slate-400 font-normal" }, v.vendorCode)))))),
                    element("tbody", { className: "divide-y divide-slate-100" },
                        element("tr", { className: "bg-blue-50/20 font-bold" },
                            element("td", { className: "py-3 px-4 text-blue-900" }, "Overall Weighted Score"),
                            vendors.map((v) => {
                                const isWinner = (v.overallScore ?? 0) === bestScore && bestScore > 0;
                                return (element("td", { key: v.vendorId, className: "py-3 px-4 text-right" },
                                    element("span", { className: `text-sm ${isWinner ? 'text-blue-700 font-black' : 'text-slate-800'}` }, v.overallScore?.toFixed(1) ?? '0.0'),
                                    isWinner && (element("span", { className: "ml-1 text-[10px] text-blue-600 uppercase font-bold" }, "\u2022 Best"))));
                            })),
                        element("tr", null,
                            element("td", { className: "py-3 px-4 text-slate-600 font-semibold" }, "Ranking Tier"),
                            vendors.map((v) => (element("td", { key: v.vendorId, className: "py-3 px-4 text-right" },
                                element("span", { className: "font-bold text-slate-800" }, v.rankingTier))))),
                        element("tr", null,
                            element("td", { className: "py-3 px-4 text-slate-600 font-semibold" }, "Data Sufficiency"),
                            vendors.map((v) => (element("td", { key: v.vendorId, className: "py-3 px-4 text-right" }, v.dataSufficiencyStatus === 'SUFFICIENT_DATA' ? (element("span", { className: "text-emerald-700 font-semibold" }, "Sufficient (3+)")) : (element("span", { className: "text-amber-700 font-semibold" }, "Provisional (<3)")))))),
                        element("tr", null,
                            element("td", { className: "py-3 px-4 text-slate-600" }, "KPI 1: Completion Rate"),
                            vendors.map((v) => (element("td", { key: v.vendorId, className: "py-3 px-4 text-right font-medium" },
                                v.completionRate?.toFixed(1) ?? '0.0',
                                "%")))),
                        element("tr", null,
                            element("td", { className: "py-3 px-4 text-slate-600" }, "KPI 2: On-Time Delivery Rate"),
                            vendors.map((v) => {
                                const isWinner = (v.onTimeRate ?? 0) === bestOnTime && bestOnTime > 0;
                                return (element("td", { key: v.vendorId, className: `py-3 px-4 text-right font-medium ${isWinner ? 'text-blue-700 font-bold' : ''}` },
                                    v.onTimeRate?.toFixed(1) ?? '0.0',
                                    "%"));
                            })),
                        element("tr", null,
                            element("td", { className: "py-3 px-4 text-slate-600" }, "KPI 3: Quality Pass Rate"),
                            vendors.map((v) => {
                                const isWinner = (v.qualityPassRate ?? 0) === bestQuality && bestQuality > 0;
                                return (element("td", { key: v.vendorId, className: `py-3 px-4 text-right font-medium ${isWinner ? 'text-blue-700 font-bold' : ''}` },
                                    v.qualityPassRate?.toFixed(1) ?? '0.0',
                                    "%"));
                            })),
                        element("tr", null,
                            element("td", { className: "py-3 px-4 text-slate-600" }, "KPI 4: Rework Rate (Lower is better)"),
                            vendors.map((v) => {
                                const isWinner = (v.reworkRate ?? 100) === lowestRework;
                                return (element("td", { key: v.vendorId, className: `py-3 px-4 text-right font-medium ${isWinner ? 'text-emerald-700 font-bold' : 'text-rose-700'}` },
                                    v.reworkRate?.toFixed(1) ?? '0.0',
                                    "%"));
                            })),
                        element("tr", null,
                            element("td", { className: "py-3 px-4 text-slate-600" }, "KPI 5: Evidence Compliance Rate"),
                            vendors.map((v) => (element("td", { key: v.vendorId, className: "py-3 px-4 text-right font-medium" },
                                v.evidenceComplianceRate?.toFixed(1) ?? '0.0',
                                "%")))),
                        element("tr", null,
                            element("td", { className: "py-3 px-4 text-slate-600" }, "KPI 6: Turnaround Time (hours)"),
                            vendors.map((v) => (element("td", { key: v.vendorId, className: "py-3 px-4 text-right font-medium" },
                                v.avgInspectionTurnaroundHours?.toFixed(1) ?? '0.0',
                                "h")))),
                        element("tr", null,
                            element("td", { className: "py-3 px-4 text-slate-600" }, "KPI 7: CA Resolution Time (hours)"),
                            vendors.map((v) => (element("td", { key: v.vendorId, className: "py-3 px-4 text-right font-medium" },
                                v.avgCorrectiveActionResolutionHours?.toFixed(1) ?? '0.0',
                                "h")))),
                        element("tr", null,
                            element("td", { className: "py-3 px-4 text-slate-600" }, "KPI 8: Overdue Work Assignments"),
                            vendors.map((v) => (element("td", { key: v.vendorId, className: "py-3 px-4 text-right font-medium" }, v.overdueAssignmentsCount ?? 0)))),
                        element("tr", null,
                            element("td", { className: "py-3 px-4 text-slate-600" }, "KPI 9: Delay Magnitude (days)"),
                            vendors.map((v) => (element("td", { key: v.vendorId, className: "py-3 px-4 text-right font-medium" },
                                v.avgDelayDays?.toFixed(1) ?? '0.0',
                                "d")))),
                        element("tr", null,
                            element("td", { className: "py-3 px-4 text-slate-600" }, "KPI 10: Simulated Settlement"),
                            vendors.map((v) => (element("td", { key: v.vendorId, className: "py-3 px-4 text-right font-mono font-medium text-emerald-700" },
                                "\u20B9",
                                ((v.totalSimulatedSettled || 0) / 100000).toFixed(2),
                                " L"))))))))));
};
export default VendorComparisonPage;
