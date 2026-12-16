import {element,Fragment,localSignal,derive,observe,stable,reference,authState,themeState} from "../view";

import { Link } from '../navigation';
import { BarChart, Bar, PieChart, Pie, Cell, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer } from '../charts';
import { TrendingUp, HardHat, PieChart as PieIcon, RefreshCw, FolderKanban, ClipboardCheck, Wrench, IndianRupee, AlertCircle, Sliders, History, FileSpreadsheet, CheckCircle2, Lock, ArrowRight } from "../icons";
import { PageContainer } from '../components/layout/PageContainer';
import { PageHeader } from '../components/common/PageHeader';
import { analyticsService } from '../services/analyticsService';
const STATUS_COLORS = {
    ASSIGNED: '#3B82F6',
    IN_PROGRESS: '#0D9488',
    SUBMITTED: '#F59E0B',
    APPROVED: '#10B981',
    REJECTED: '#EF4444',
    BLOCKED: '#6B7280',
};
export const AnalyticsPage = () => {
    const [loading, setLoading] = localSignal(true);
    const [dashboard, setDashboard] = localSignal(null);
    const [, setScoringConfigs] = localSignal([]);
    const [activeConfig, setActiveConfig] = localSignal(null);
    const [showConfigModal, setShowConfigModal] = localSignal(false);
    const [newConfigName, setNewConfigName] = localSignal('');
    const [newQualityWeight, setNewQualityWeight] = localSignal(30);
    const [newOnTimeWeight, setNewOnTimeWeight] = localSignal(25);
    const [newEvidenceWeight, setNewEvidenceWeight] = localSignal(15);
    const [newReworkWeight, setNewReworkWeight] = localSignal(15);
    const [newCompletionWeight, setNewCompletionWeight] = localSignal(15);
    const [configSaving, setConfigSaving] = localSignal(false);
    const loadDashboard = stable(async () => {
        setLoading(true);
        try {
            const [dashData, configs, activeConf] = await Promise.all([
                analyticsService.getOperationalDashboard(),
                analyticsService.getScoringConfigurations(),
                analyticsService.getActiveScoringConfiguration().catch(() => null),
            ]);
            setDashboard(dashData);
            setScoringConfigs(configs);
            setActiveConfig(activeConf);
        }
        catch (err) {
            console.error('Failed to load operational analytics dashboard:', err);
        }
        finally {
            setLoading(false);
        }
    }, []);
    observe(() => {
        loadDashboard();
    }, [loadDashboard]);
    const handleCreateScoringConfig = async (e) => {
        e.preventDefault();
        const sum = newQualityWeight + newOnTimeWeight + newEvidenceWeight + newReworkWeight + newCompletionWeight;
        if (sum !== 100) {
            alert(`Weights must sum to 100%. Current sum: ${sum}%`);
            return;
        }
        setConfigSaving(true);
        try {
            const created = await analyticsService.createScoringConfiguration({
                configurationName: newConfigName || 'Custom Scoring Matrix',
                qualityWeight: newQualityWeight,
                onTimeWeight: newOnTimeWeight,
                evidenceWeight: newEvidenceWeight,
                reworkWeight: newReworkWeight,
                completionWeight: newCompletionWeight,
                isActive: true,
            });
            await analyticsService.activateScoringConfiguration(created.id);
            setShowConfigModal(false);
            await loadDashboard();
        }
        catch (err) {
            console.error('Failed to save scoring configuration:', err);
            alert('Failed to save scoring configuration');
        }
        finally {
            setConfigSaving(false);
        }
    };
    const workStatusData = dashboard?.workStatusDistribution
        ? Object.entries(dashboard.workStatusDistribution).map(([status, count]) => ({
            name: status.replace('_', ' '),
            rawStatus: status,
            count,
        }))
        : [];
    const financialFlowData = [
        { stage: 'Requested', amount: (dashboard?.totalRequestedSimulatedAmount || 0) / 100000, fill: '#3B82F6' },
        { stage: 'Authorized', amount: (dashboard?.totalAuthorizedSimulatedAmount || 0) / 100000, fill: '#F59E0B' },
        { stage: 'Settled', amount: (dashboard?.totalSettledSimulatedAmount || 0) / 100000, fill: '#10B981' },
    ];
    return (element(PageContainer, null,
        element(PageHeader, { title: "Operations analytics", subtitle: "Compare project progress and contractor performance.", badge: element("span", { className: "px-2.5 py-1 text-xs font-semibold bg-blue-50 text-blue-700 rounded-full border border-blue-200 flex items-center gap-1.5" },
                element("span", { className: "w-2 h-2 rounded-full bg-emerald-500 animate-pulse" }),
                "Live DB Telemetry"), actions: element("div", { className: "flex items-center gap-2" },
                element("button", { onClick: () => setShowConfigModal(true), className: "px-3 py-1.5 text-xs font-medium text-slate-700 bg-white border border-slate-200 rounded-lg hover:bg-slate-50 flex items-center gap-1.5" },
                    element(Sliders, { className: "w-3.5 h-3.5 text-blue-600" }),
                    "Scoring Weights (v",
                    activeConfig?.version ?? 1,
                    ")"),
                element("button", { onClick: loadDashboard, disabled: loading, className: "p-1.5 text-slate-600 bg-white border border-slate-200 rounded-lg hover:bg-slate-50 disabled:opacity-50", title: "Refresh Telemetry" },
                    element(RefreshCw, { className: `w-4 h-4 ${loading ? 'animate-spin' : ''}` }))) }),
        element("div", { className: "bg-amber-500/10 border border-amber-500/30 rounded-xl p-3.5 mb-6 flex items-start gap-3" },
            element(AlertCircle, { className: "w-5 h-5 text-amber-500 shrink-0 mt-0.5" }),
            element("div", { className: "text-xs text-amber-900/90 leading-relaxed" },
                element("span", { className: "font-bold uppercase tracking-wider text-[11px] block mb-0.5 text-amber-700" }, "Enterprise Financial Simulation Notice"),
                "Financial amounts, milestones, payment authorizations, and settlements displayed in this analytics dashboard are simulated workflow figures for demonstration and governance testing only. No actual legal disbursement or bank transaction has occurred.")),
        element("div", { className: "grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3 mb-6" },
            element(Link, { to: "/analytics/vendors", className: "p-3 bg-white rounded-xl border border-surface-border shadow-card hover:border-blue-400 hover:shadow-md transition-all group" },
                element("div", { className: "w-7 h-7 rounded-lg bg-blue-50 text-blue-600 flex items-center justify-center mb-2 group-hover:scale-110 transition-transform" },
                    element(HardHat, { className: "w-4 h-4" })),
                element("div", { className: "font-bold text-xs text-slate-800" }, "Vendors"),
                element("div", { className: "text-[10px] text-slate-400" }, "KPI Directory")),
            element(Link, { to: "/analytics/vendor-comparison", className: "p-3 bg-white rounded-xl border border-surface-border shadow-card hover:border-blue-400 hover:shadow-md transition-all group" },
                element("div", { className: "w-7 h-7 rounded-lg bg-blue-50 text-blue-600 flex items-center justify-center mb-2 group-hover:scale-110 transition-transform" },
                    element(TrendingUp, { className: "w-4 h-4" })),
                element("div", { className: "font-bold text-xs text-slate-800" }, "Comparison"),
                element("div", { className: "text-[10px] text-slate-400" }, "Multi-Vendor")),
            element(Link, { to: "/analytics/projects", className: "p-3 bg-white rounded-xl border border-surface-border shadow-card hover:border-blue-400 hover:shadow-md transition-all group" },
                element("div", { className: "w-7 h-7 rounded-lg bg-indigo-50 text-indigo-600 flex items-center justify-center mb-2 group-hover:scale-110 transition-transform" },
                    element(FolderKanban, { className: "w-4 h-4" })),
                element("div", { className: "font-bold text-xs text-slate-800" }, "Projects"),
                element("div", { className: "text-[10px] text-slate-400" }, "Delivery Velocity")),
            element(Link, { to: "/audit-trail", className: "p-3 bg-white rounded-xl border border-surface-border shadow-card hover:border-blue-400 hover:shadow-md transition-all group" },
                element("div", { className: "w-7 h-7 rounded-lg bg-purple-50 text-purple-600 flex items-center justify-center mb-2 group-hover:scale-110 transition-transform" },
                    element(History, { className: "w-4 h-4" })),
                element("div", { className: "font-bold text-xs text-slate-800" }, "Audit Trail"),
                element("div", { className: "text-[10px] text-slate-400" }, "SHA-256 Proofs")),
            element(Link, { to: "/reports", className: "p-3 bg-white rounded-xl border border-surface-border shadow-card hover:border-blue-400 hover:shadow-md transition-all group" },
                element("div", { className: "w-7 h-7 rounded-lg bg-emerald-50 text-emerald-600 flex items-center justify-center mb-2 group-hover:scale-110 transition-transform" },
                    element(FileSpreadsheet, { className: "w-4 h-4" })),
                element("div", { className: "font-bold text-xs text-slate-800" }, "Reports"),
                element("div", { className: "text-[10px] text-slate-400" }, "Export CSV")),
            element("button", { onClick: () => setShowConfigModal(true), className: "p-3 bg-white rounded-xl border border-surface-border shadow-card hover:border-blue-400 hover:shadow-md transition-all group text-left" },
                element("div", { className: "w-7 h-7 rounded-lg bg-amber-50 text-amber-600 flex items-center justify-center mb-2 group-hover:scale-110 transition-transform" },
                    element(Sliders, { className: "w-4 h-4" })),
                element("div", { className: "font-bold text-xs text-slate-800" }, "Scoring"),
                element("div", { className: "text-[10px] text-slate-400" },
                    "Active v",
                    activeConfig?.version ?? 1))),
        element("div", { className: "grid grid-cols-2 sm:grid-cols-2 lg:grid-cols-4 gap-4 mb-6" },
            element("div", { className: "bg-white rounded-xl p-4 border border-surface-border shadow-card" },
                element("div", { className: "flex items-center justify-between text-slate-500 mb-2" },
                    element("span", { className: "text-xs font-semibold uppercase tracking-wider" }, "Active Projects"),
                    element(FolderKanban, { className: "w-4 h-4 text-blue-600" })),
                element("div", { className: "text-2xl font-bold text-slate-900" }, loading ? '...' : dashboard?.activeProjectsCount ?? 0),
                element("div", { className: "text-[11px] text-slate-400 mt-1" }, "Infrastructure initiatives")),
            element("div", { className: "bg-white rounded-xl p-4 border border-surface-border shadow-card" },
                element("div", { className: "flex items-center justify-between text-slate-500 mb-2" },
                    element("span", { className: "text-xs font-semibold uppercase tracking-wider" }, "Work Allocations"),
                    element(HardHat, { className: "w-4 h-4 text-blue-600" })),
                element("div", { className: "text-2xl font-bold text-slate-900" }, loading ? '...' : dashboard?.totalWorkAssignmentsCount ?? 0),
                element("div", { className: "text-[11px] text-slate-400 mt-1" }, "Across all zones")),
            element("div", { className: "bg-white rounded-xl p-4 border border-surface-border shadow-card" },
                element("div", { className: "flex items-center justify-between text-slate-500 mb-2" },
                    element("span", { className: "text-xs font-semibold uppercase tracking-wider" }, "Pending Quality QA"),
                    element(ClipboardCheck, { className: "w-4 h-4 text-amber-600" })),
                element("div", { className: "text-2xl font-bold text-amber-700" }, loading ? '...' : dashboard?.pendingQualityReviewsCount ?? 0),
                element("div", { className: "text-[11px] text-slate-400 mt-1" }, "Requiring human sign-off")),
            element("div", { className: "bg-white rounded-xl p-4 border border-surface-border shadow-card" },
                element("div", { className: "flex items-center justify-between text-slate-500 mb-2" },
                    element("span", { className: "text-xs font-semibold uppercase tracking-wider" }, "Open Corrective"),
                    element(Wrench, { className: "w-4 h-4 text-rose-600" })),
                element("div", { className: "text-2xl font-bold text-rose-700" }, loading ? '...' : dashboard?.openCorrectiveActionsCount ?? 0),
                element("div", { className: "text-[11px] text-slate-400 mt-1" }, "Active rework tickets"))),
        element("div", { className: "grid grid-cols-1 md:grid-cols-3 gap-4 mb-6" },
            element("div", { className: "bg-white rounded-xl p-4 border border-surface-border shadow-card" },
                element("div", { className: "flex items-center justify-between text-slate-500 mb-1" },
                    element("span", { className: "text-xs font-semibold uppercase tracking-wider" }, "Requested Payments"),
                    element(IndianRupee, { className: "w-4 h-4 text-blue-600" })),
                element("div", { className: "text-xl font-bold text-slate-900" },
                    "\u20B9",
                    ((dashboard?.totalRequestedSimulatedAmount || 0) / 100000).toFixed(2),
                    " L"),
                element("div", { className: "text-[10px] text-amber-600 font-medium mt-1" }, "Simulated claim records")),
            element("div", { className: "bg-white rounded-xl p-4 border border-surface-border shadow-card" },
                element("div", { className: "flex items-center justify-between text-slate-500 mb-1" },
                    element("span", { className: "text-xs font-semibold uppercase tracking-wider" }, "Authorized Payments"),
                    element(CheckCircle2, { className: "w-4 h-4 text-amber-600" })),
                element("div", { className: "text-xl font-bold text-slate-900" },
                    "\u20B9",
                    ((dashboard?.totalAuthorizedSimulatedAmount || 0) / 100000).toFixed(2),
                    " L"),
                element("div", { className: "text-[10px] text-amber-600 font-medium mt-1" }, "Simulated finance clearances")),
            element("div", { className: "bg-white rounded-xl p-4 border border-surface-border shadow-card" },
                element("div", { className: "flex items-center justify-between text-slate-500 mb-1" },
                    element("span", { className: "text-xs font-semibold uppercase tracking-wider" }, "Settled Payments"),
                    element(Lock, { className: "w-4 h-4 text-emerald-600" })),
                element("div", { className: "text-xl font-bold text-emerald-700" },
                    "\u20B9",
                    ((dashboard?.totalSettledSimulatedAmount || 0) / 100000).toFixed(2),
                    " L"),
                element("div", { className: "text-[10px] text-amber-600 font-medium mt-1" }, "Simulated ledger settlements"))),
        element("div", { className: "grid grid-cols-1 lg:grid-cols-2 gap-6 mb-6" },
            element("div", { className: "bg-white rounded-xl p-5 border border-surface-border shadow-card" },
                element("div", { className: "flex items-center justify-between mb-4 pb-2 border-b border-surface-border" },
                    element("div", null,
                        element("h3", { className: "font-bold text-sm text-ink-primary flex items-center gap-2" },
                            element(PieIcon, { className: "w-4 h-4 text-blue-600" }),
                            element("span", null, "Work Allocation Status Distribution")),
                        element("p", { className: "text-xs text-ink-secondary" }, "Real database tally of work order states")),
                    element("span", { className: "text-xs text-ink-muted" },
                        dashboard?.totalWorkAssignmentsCount ?? 0,
                        " Orders")),
                element("div", { className: "h-64 w-full flex items-center justify-center" }, workStatusData.length > 0 ? (element(ResponsiveContainer, { width: "100%", height: "100%" },
                    element(PieChart, null,
                        element(Pie, { data: workStatusData, cx: "50%", cy: "50%", innerRadius: 55, outerRadius: 85, paddingAngle: 3, dataKey: "count", label: ({ name, count }) => `${name}: ${count}` }, workStatusData.map((entry, idx) => (element(Cell, { key: `cell-${idx}`, fill: STATUS_COLORS[entry.rawStatus] || '#94A3B8' })))),
                        element(Tooltip, { contentStyle: {
                                backgroundColor: '#1E293B',
                                borderRadius: '8px',
                                border: 'none',
                                color: '#FFF',
                                fontSize: '12px'
                            } })))) : (element("div", { className: "text-xs text-slate-400" }, "No work orders recorded")))),
            element("div", { className: "bg-white rounded-xl p-5 border border-surface-border shadow-card" },
                element("div", { className: "flex items-center justify-between mb-4 pb-2 border-b border-surface-border" },
                    element("div", null,
                        element("h3", { className: "font-bold text-sm text-ink-primary flex items-center gap-2" },
                            element(TrendingUp, { className: "w-4 h-4 text-blue-600" }),
                            element("span", null, "Simulated Financial Velocity (\u20B9 Lakhs)")),
                        element("p", { className: "text-xs text-ink-secondary" }, "Requested vs Authorized vs Settled stages")),
                    element("span", { className: "text-xs text-amber-600 font-semibold" }, "Simulated Figures")),
                element("div", { className: "h-64 w-full" },
                    element(ResponsiveContainer, { width: "100%", height: "100%" },
                        element(BarChart, { data: financialFlowData, margin: { top: 10, right: 10, left: -20, bottom: 0 } },
                            element(CartesianGrid, { strokeDasharray: "3 3", stroke: "#F1F5F9" }),
                            element(XAxis, { dataKey: "stage", tick: { fontSize: 11, fill: '#64748B' } }),
                            element(YAxis, { tick: { fontSize: 11, fill: '#64748B' } }),
                            element(Tooltip, { formatter: (val) => [`₹${val.toFixed(2)} Lakhs`, 'Amount'], contentStyle: {
                                    backgroundColor: '#1E293B',
                                    borderRadius: '8px',
                                    border: 'none',
                                    color: '#FFF',
                                    fontSize: '12px'
                                } }),
                            element(Bar, { dataKey: "amount", radius: [4, 4, 0, 0], fill: "#0D9488" })))))),
        element("div", { className: "bg-white rounded-xl p-5 border border-surface-border shadow-card mb-6" },
            element("div", { className: "flex items-center justify-between mb-3" },
                element("div", { className: "flex items-center gap-2" },
                    element(Sliders, { className: "w-4 h-4 text-blue-600" }),
                    element("h3", { className: "font-bold text-sm text-slate-800" },
                        "Active Vendor Scoring Weights (Configuration v",
                        activeConfig?.version ?? 1,
                        ")")),
                element(Link, { to: "/analytics/vendors", className: "text-xs font-semibold text-blue-600 hover:text-blue-700 flex items-center gap-1" },
                    "Inspect Vendor Scores ",
                    element(ArrowRight, { className: "w-3.5 h-3.5" }))),
            element("div", { className: "grid grid-cols-2 sm:grid-cols-5 gap-3" },
                element("div", { className: "p-3 rounded-lg bg-blue-50 border border-blue-200" },
                    element("div", { className: "text-[10px] uppercase font-bold text-blue-800" }, "Quality Weight"),
                    element("div", { className: "text-lg font-bold text-blue-900" },
                        activeConfig?.qualityWeight ?? 30,
                        "%"),
                    element("div", { className: "text-[10px] text-blue-700" }, "QA first-pass score")),
                element("div", { className: "p-3 rounded-lg bg-blue-50 border border-blue-200" },
                    element("div", { className: "text-[10px] uppercase font-bold text-blue-800" }, "On-Time Weight"),
                    element("div", { className: "text-lg font-bold text-blue-900" },
                        activeConfig?.onTimeWeight ?? 25,
                        "%"),
                    element("div", { className: "text-[10px] text-blue-700" }, "Delivery schedule")),
                element("div", { className: "p-3 rounded-lg bg-indigo-50 border border-indigo-200" },
                    element("div", { className: "text-[10px] uppercase font-bold text-indigo-800" }, "Evidence Weight"),
                    element("div", { className: "text-lg font-bold text-indigo-900" },
                        activeConfig?.evidenceWeight ?? 15,
                        "%"),
                    element("div", { className: "text-[10px] text-indigo-700" }, "Photo / Geo audit")),
                element("div", { className: "p-3 rounded-lg bg-amber-50 border border-amber-200" },
                    element("div", { className: "text-[10px] uppercase font-bold text-amber-800" }, "Rework Weight"),
                    element("div", { className: "text-lg font-bold text-amber-900" },
                        activeConfig?.reworkWeight ?? 15,
                        "%"),
                    element("div", { className: "text-[10px] text-amber-700" }, "(100 - rework rate)")),
                element("div", { className: "p-3 rounded-lg bg-purple-50 border border-purple-200" },
                    element("div", { className: "text-[10px] uppercase font-bold text-purple-800" }, "Completion Weight"),
                    element("div", { className: "text-lg font-bold text-purple-900" },
                        activeConfig?.completionWeight ?? 15,
                        "%"),
                    element("div", { className: "text-[10px] text-purple-700" }, "Assigned vs finished")))),
        showConfigModal && (element("div", { className: "fixed inset-0 z-50 flex items-center justify-center bg-navy-950/60 backdrop-blur-sm p-4" },
            element("div", { className: "bg-white rounded-xl shadow-2xl border border-slate-200 max-w-lg w-full p-6" },
                element("div", { className: "flex items-center justify-between pb-3 border-b border-slate-200 mb-4" },
                    element("div", { className: "flex items-center gap-2" },
                        element(Sliders, { className: "w-5 h-5 text-blue-600" }),
                        element("h3", { className: "font-bold text-base text-slate-800" }, "Configure Vendor Scoring Framework")),
                    element("button", { onClick: () => setShowConfigModal(false), className: "text-slate-400 hover:text-slate-600 text-lg font-bold" }, "\u00D7")),
                element("form", { onSubmit: handleCreateScoringConfig, className: "space-y-4" },
                    element("div", null,
                        element("label", { className: "block text-xs font-semibold text-slate-700 mb-1" }, "Configuration Name / Version Label"),
                        element("input", { type: "text", required: true, value: newConfigName, onChange: (e) => setNewConfigName(e.target.value), placeholder: "e.g. Q4 2026 Strict Quality Weighting", className: "w-full px-3 py-2 text-xs border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500/20" })),
                    element("div", { className: "space-y-3" },
                        element("div", { className: "flex items-center justify-between text-xs" },
                            element("span", { className: "font-semibold text-slate-700" }, "Quality Pass Weight:"),
                            element("input", { type: "number", min: 0, max: 100, value: newQualityWeight, onChange: (e) => setNewQualityWeight(Number(e.target.value)), className: "w-20 px-2 py-1 text-right border border-slate-200 rounded text-xs" })),
                        element("div", { className: "flex items-center justify-between text-xs" },
                            element("span", { className: "font-semibold text-slate-700" }, "On-Time Completion Weight:"),
                            element("input", { type: "number", min: 0, max: 100, value: newOnTimeWeight, onChange: (e) => setNewOnTimeWeight(Number(e.target.value)), className: "w-20 px-2 py-1 text-right border border-slate-200 rounded text-xs" })),
                        element("div", { className: "flex items-center justify-between text-xs" },
                            element("span", { className: "font-semibold text-slate-700" }, "Evidence Compliance Weight:"),
                            element("input", { type: "number", min: 0, max: 100, value: newEvidenceWeight, onChange: (e) => setNewEvidenceWeight(Number(e.target.value)), className: "w-20 px-2 py-1 text-right border border-slate-200 rounded text-xs" })),
                        element("div", { className: "flex items-center justify-between text-xs" },
                            element("span", { className: "font-semibold text-slate-700" }, "Rework Rate Inverse Weight:"),
                            element("input", { type: "number", min: 0, max: 100, value: newReworkWeight, onChange: (e) => setNewReworkWeight(Number(e.target.value)), className: "w-20 px-2 py-1 text-right border border-slate-200 rounded text-xs" })),
                        element("div", { className: "flex items-center justify-between text-xs" },
                            element("span", { className: "font-semibold text-slate-700" }, "Completion Rate Weight:"),
                            element("input", { type: "number", min: 0, max: 100, value: newCompletionWeight, onChange: (e) => setNewCompletionWeight(Number(e.target.value)), className: "w-20 px-2 py-1 text-right border border-slate-200 rounded text-xs" }))),
                    element("div", { className: "p-3 bg-slate-50 rounded-lg flex items-center justify-between text-xs font-bold" },
                        element("span", null, "Total Weights Sum:"),
                        element("span", { className: newQualityWeight + newOnTimeWeight + newEvidenceWeight + newReworkWeight + newCompletionWeight === 100
                                ? 'text-emerald-700 font-mono'
                                : 'text-rose-600 font-mono' },
                            newQualityWeight + newOnTimeWeight + newEvidenceWeight + newReworkWeight + newCompletionWeight,
                            "% / 100%")),
                    element("div", { className: "pt-3 border-t border-slate-200 flex items-center justify-end gap-2" },
                        element("button", { type: "button", onClick: () => setShowConfigModal(false), className: "px-4 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 rounded-lg" }, "Cancel"),
                        element("button", { type: "submit", disabled: configSaving, className: "px-4 py-2 text-xs font-semibold text-white bg-blue-600 hover:bg-blue-700 rounded-lg disabled:opacity-50" }, configSaving ? 'Activating...' : 'Activate New Weights'))))))));
};
export default AnalyticsPage;
