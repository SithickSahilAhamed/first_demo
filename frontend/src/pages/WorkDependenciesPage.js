import {SiteSummary} from './SiteAccess';
import {element,Fragment,localSignal,derive,observe,stable,reference,authState,themeState} from "../view";

import { GitFork, Plus, CheckCircle2, ShieldAlert, ArrowRight, Filter, RefreshCw, Sliders } from "../icons";
import { PageContainer } from '../components/layout/PageContainer';
import { PageHeader } from '../components/common/PageHeader';
import { Modal } from '../components/common/Modal';
import { workDependencyService } from '../services/workDependencyService';
import { projectService } from '../services/projectService';

const WORK_TYPES = [
    { code: 'TRENCHING', label: 'Trenching' },
    { code: 'UNDERGROUND_CABLE_INSTALLATION', label: 'Underground Cable Installation' },
    { code: 'BACKFILLING', label: 'Backfilling' },
    { code: 'ROAD_RESURFACING', label: 'Road Resurfacing' },
    { code: 'FINAL_INSPECTION', label: 'Final Inspection' },
];
export const WorkDependenciesPage = () => {
    const { user } = authState();
    const isAdmin = user?.role === 'PLATFORM_ADMIN';
    const [rules, setRules] = localSignal([]);
    const [loading, setLoading] = localSignal(false);
    const [error, setError] = localSignal(null);
    const [successToast, setSuccessToast] = localSignal(null);
    // Projects for scope filtering & creation
    const [projects, setProjects] = localSignal([]);
    const [selectedProjectFilter, setSelectedProjectFilter] = localSignal('ALL');
    const [statusFilter, setStatusFilter] = localSignal('ALL');
    // Modal State
    const [showCreateModal, setShowCreateModal] = localSignal(false);
    const [createPredecessor, setCreatePredecessor] = localSignal('TRENCHING');
    const [createSuccessor, setCreateSuccessor] = localSignal('UNDERGROUND_CABLE_INSTALLATION');
    const [createProjectId, setCreateProjectId] = localSignal('');
    const [createPriority, setCreatePriority] = localSignal(1);
    const [createReleaseRequired, setCreateReleaseRequired] = localSignal(true);
    const [createDescription, setCreateDescription] = localSignal('');
    const [creating, setCreating] = localSignal(false);
    const [createError, setCreateError] = localSignal(null);
    // 1. Fetch accessible projects
    observe(() => {
        const fetchProjects = async () => {
            try {
                const res = await projectService.getProjects({ size: 100 });
                setProjects(res.content || []);
            }
            catch (err) {
                console.error('Failed to load projects', err);
            }
        };
        fetchProjects();
    }, []);
    // 2. Fetch dependency rules from backend
    const fetchRules = stable(async () => {
        try {
            setLoading(true);
            setError(null);
            const params = {};
            if (selectedProjectFilter !== 'ALL') {
                params.projectId = selectedProjectFilter;
            }
            if (statusFilter === 'ACTIVE') {
                params.isActive = true;
            }
            else if (statusFilter === 'INACTIVE') {
                params.isActive = false;
            }
            const res = await workDependencyService.getAllRules({ ...params, size: 50 });
            setRules(res.content || []);
        }
        catch (err) {
            setError(err.response?.data?.message || 'Failed to load dependency rules from backend');
        }
        finally {
            setLoading(false);
        }
    }, [selectedProjectFilter, statusFilter]);
    observe(() => {
        fetchRules();
    }, [fetchRules]);
    // Handle status toggle (Activate / Deactivate rule)
    const handleToggleStatus = async (rule) => {
        if (!isAdmin)
            return;
        try {
            await workDependencyService.toggleStatus(rule.id, !rule.isActive);
            setSuccessToast(`Rule "${rule.predecessorDisplayName} → ${rule.successorDisplayName}" ${rule.isActive ? 'deactivated' : 'activated'} successfully.`);
            fetchRules();
            setTimeout(() => setSuccessToast(null), 4000);
        }
        catch (err) {
            setError(err.response?.data?.message || 'Failed to update rule status');
        }
    };
    // Handle Rule Creation
    const handleCreateRule = async (e) => {
        e.preventDefault();
        if (!isAdmin)
            return;
        if (createPredecessor === createSuccessor) {
            setCreateError('Predecessor and successor work types must be distinct activities.');
            return;
        }
        try {
            setCreating(true);
            setCreateError(null);
            const payload = {
                projectId: createProjectId ? createProjectId : null,
                predecessorWorkType: createPredecessor,
                successorWorkType: createSuccessor,
                requiredPredecessorStatus: 'COMPLETED',
                requiresReleaseApproval: createReleaseRequired,
                isActive: true,
                priority: Number(createPriority) || 1,
                description: createDescription.trim() || undefined,
            };
            await workDependencyService.createRule(payload);
            setShowCreateModal(false);
            setSuccessToast(`Dependency rule created successfully: ${createPredecessor} → ${createSuccessor}`);
            // Reset modal inputs
            setCreateDescription('');
            setCreateProjectId('');
            setCreatePriority(1);
            fetchRules();
            setTimeout(() => setSuccessToast(null), 5000);
        }
        catch (err) {
            setCreateError(err.response?.data?.message || 'Failed to create dependency rule.');
        }
        finally {
            setCreating(false);
        }
    };
    const activeCount = rules.filter(r => r.isActive).length;
    const globalCount = rules.filter(r => !r.projectId).length;
    return (element(PageContainer, null,
        element(PageHeader, { title: "Work dependencies", subtitle: "Check which tasks must finish before the next assignment can start.", badge: element("span", { className: "px-2.5 py-1 text-xs font-semibold bg-indigo-50 text-indigo-700 rounded-full border border-indigo-200 flex items-center gap-1.5" },
                element(GitFork, { className: "w-3.5 h-3.5 text-indigo-600" }),
                "Stage 06 Engine"), actions: isAdmin && (element("button", { onClick: () => {
                    setCreateError(null);
                    setShowCreateModal(true);
                }, className: "px-4 py-2 bg-[#2563EB] text-white shadow-[0_2px_8px_rgba(37,99,235,0.22)] rounded-lg text-xs font-semibold hover:bg-[#1D4ED8] transition-all flex items-center gap-2 shadow-sm" },
                element(Plus, { className: "w-4 h-4 text-blue-400" }),
                element("span", null, "New Dependency Rule"))) }),
        element(SiteSummary, {}),
        successToast && (element("div", { className: "mb-6 p-4 bg-emerald-50 border border-emerald-300 rounded-xl shadow-sm text-emerald-900 flex items-start justify-between gap-3 animate-in fade-in" },
            element("div", { className: "flex items-center gap-3" },
                element(CheckCircle2, { className: "w-5 h-5 text-emerald-600 shrink-0" }),
                element("p", { className: "font-semibold text-xs" }, successToast)),
            element("button", { onClick: () => setSuccessToast(null), className: "text-emerald-700 hover:text-emerald-900 text-xs font-semibold" }, "Dismiss"))),
        error && (element("div", { className: "mb-6 p-4 bg-rose-50 border border-rose-300 rounded-xl shadow-sm text-rose-900 flex items-start justify-between gap-3" },
            element("div", { className: "flex items-center gap-3" },
                element(ShieldAlert, { className: "w-5 h-5 text-rose-600 shrink-0" }),
                element("p", { className: "font-semibold text-xs" }, error)),
            element("button", { onClick: () => setError(null), className: "text-rose-700 text-xs font-semibold" }, "Dismiss"))),
        element("div", { className: "grid grid-cols-1 sm:grid-cols-4 gap-4 mb-6" },
            element("div", { className: "p-4 bg-white border border-surface-border rounded-xl shadow-sm" },
                element("span", { className: "text-[11px] font-semibold text-ink-muted uppercase tracking-wider" }, "Total Defined Rules"),
                element("p", { className: "text-2xl font-bold text-ink-primary mt-1" }, rules.length),
                element("span", { className: "text-[11px] text-blue-600 font-medium" }, "Configured in SQL Server")),
            element("div", { className: "p-4 bg-white border border-surface-border rounded-xl shadow-sm" },
                element("span", { className: "text-[11px] font-semibold text-ink-muted uppercase tracking-wider" }, "Active Rules Enforced"),
                element("p", { className: "text-2xl font-bold text-emerald-600 mt-1" }, activeCount),
                element("span", { className: "text-[11px] text-ink-muted font-medium" }, "Blocking dependent work")),
            element("div", { className: "p-4 bg-white border border-surface-border rounded-xl shadow-sm" },
                element("span", { className: "text-[11px] font-semibold text-ink-muted uppercase tracking-wider" }, "Global Baseline Pipeline"),
                element("p", { className: "text-2xl font-bold text-indigo-600 mt-1" }, globalCount),
                element("span", { className: "text-[11px] text-ink-muted font-medium" }, "Applied to all projects")),
            element("div", { className: "p-4 bg-white border border-surface-border rounded-xl shadow-sm" },
                element("span", { className: "text-[11px] font-semibold text-ink-muted uppercase tracking-wider" }, "Prerequisite Release"),
                element("p", { className: "text-2xl font-bold text-amber-600 mt-1" }, "100%"),
                element("span", { className: "text-[11px] text-ink-muted font-medium" }, "Mandatory clearance check"))),
        element("div", { className: "p-4 bg-white border border-surface-border rounded-xl shadow-sm mb-6 flex flex-wrap items-center justify-between gap-4" },
            element("div", { className: "flex flex-wrap items-center gap-3" },
                element("div", { className: "flex items-center gap-2" },
                    element(Filter, { className: "w-4 h-4 text-ink-muted" }),
                    element("span", { className: "text-xs font-semibold text-ink-primary" }, "Filter Scope:")),
                element("select", { "aria-label":"Project scope",value: selectedProjectFilter, onChange: (e) => setSelectedProjectFilter(e.target.value), className: "px-3 py-1.5 bg-slate-50 border border-surface-border rounded-lg text-xs text-ink-primary outline-none focus:bg-white" },
                    element("option", { value: "ALL" }, "All Project Scopes"),
                    projects.map((p) => (element("option", { key: p.id, value: p.id },
                        p.projectCode,
                        " \u2014 ",
                        p.projectName)))),
                element("select", { "aria-label":"Dependency status",value: statusFilter, onChange: (e) => setStatusFilter(e.target.value), className: "px-3 py-1.5 bg-slate-50 border border-surface-border rounded-lg text-xs text-ink-primary outline-none focus:bg-white" },
                    element("option", { value: "ALL" }, "All Statuses"),
                    element("option", { value: "ACTIVE" }, "Active Only"),
                    element("option", { value: "INACTIVE" }, "Inactive Only"))),
            element("button", { onClick: fetchRules, disabled: loading, className: "px-3 py-1.5 text-xs text-ink-secondary hover:text-ink-primary bg-slate-100 hover:bg-slate-200 rounded-lg font-medium flex items-center gap-1.5 transition-all" },
                element(RefreshCw, { className: `w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}` }),
                element("span", null, "Refresh Rules"))),
        element("div", { className: "bg-white border border-surface-border rounded-xl shadow-sm overflow-hidden" },
            element("div", { className: "p-4 border-b border-surface-border flex items-center justify-between" },
                element("div", { className: "flex items-center gap-2" },
                    element(Sliders, { className: "w-4 h-4 text-blue-600" }),
                    element("h2", { className: "font-bold text-sm text-ink-primary" }, "Configured Dependency Rules")),
                element("span", { className: "text-xs text-ink-muted" }, "Rules execute in ascending priority order (1 = highest)")),
            element("div", { className: "overflow-x-auto" },
                element("table", { className: "w-full text-left text-xs" },
                    element("thead", { className: "bg-slate-50 text-ink-muted uppercase tracking-wider text-[10px] font-semibold border-b border-surface-border" },
                        element("tr", null,
                            element("th", { className: "py-3 px-4" }, "Priority"),
                            element("th", { className: "py-3 px-4" }, "Predecessor (Prerequisite)"),
                            element("th", { className: "py-3 px-4 text-center" }, "Flow"),
                            element("th", { className: "py-3 px-4" }, "Successor (Dependent Activity)"),
                            element("th", { className: "py-3 px-4" }, "Required Completion"),
                            element("th", { className: "py-3 px-4" }, "Release Clearance"),
                            element("th", { className: "py-3 px-4" }, "Project Scope"),
                            element("th", { className: "py-3 px-4" }, "Rule Status"),
                            isAdmin && element("th", { className: "py-3 px-4 text-right" }, "Actions"))),
                    element("tbody", { className: "divide-y divide-surface-border" }, loading && rules.length === 0 ? (element("tr", null,
                        element("td", { colSpan: 9, className: "py-8 text-center text-ink-muted" },
                            element(RefreshCw, { className: "w-5 h-5 text-blue-600 animate-spin mx-auto mb-2" }),
                            element("span", null, "Loading active dependency rules...")))) : rules.length === 0 ? (element("tr", null,
                        element("td", { colSpan: 9, className: "py-8 text-center text-ink-muted" }, "No dependency rules found matching the selected filters."))) : (rules.map((rule) => (element("tr", { key: rule.id, className: "hover:bg-slate-50/60 transition-colors" },
                        element("td", { className: "py-3 px-4 font-mono font-bold text-ink-primary" },
                            "#",
                            rule.priority),
                        element("td", { className: "py-3 px-4" },
                            element("div", { className: "flex items-center gap-1.5" },
                                element("span", { className: "px-2 py-1 rounded bg-amber-50 text-amber-900 border border-amber-200 font-semibold text-[11px]" }, rule.predecessorDisplayName)),
                            element("span", { className: "text-[10px] text-ink-muted font-mono" }, rule.predecessorWorkType)),
                        element("td", { className: "py-3 px-4 text-center text-ink-muted" },
                            element(ArrowRight, { className: "w-4 h-4 mx-auto text-blue-600" })),
                        element("td", { className: "py-3 px-4" },
                            element("div", { className: "flex items-center gap-1.5" },
                                element("span", { className: "px-2 py-1 rounded bg-blue-50 text-blue-900 border border-blue-200 font-semibold text-[11px]" }, rule.successorDisplayName)),
                            element("span", { className: "text-[10px] text-ink-muted font-mono" }, rule.successorWorkType)),
                        element("td", { className: "py-3 px-4" },
                            element("span", { className: "px-2 py-0.5 rounded text-[11px] font-semibold bg-emerald-50 text-emerald-700 border border-emerald-200" }, rule.requiredPredecessorStatus)),
                        element("td", { className: "py-3 px-4" }, rule.requiresReleaseApproval ? (element("span", { className: "px-2 py-0.5 rounded text-[11px] font-semibold bg-blue-50 text-blue-800 border border-blue-200 flex items-center gap-1 w-fit" },
                            element(CheckCircle2, { className: "w-3 h-3 text-blue-600" }),
                            element("span", null, "MANDATORY"))) : (element("span", { className: "px-2 py-0.5 rounded text-[11px] font-semibold bg-slate-100 text-ink-muted" }, "Auto"))),
                        element("td", { className: "py-3 px-4" }, rule.projectId ? (element("span", { className: "font-medium text-ink-primary" }, rule.projectName || rule.projectId)) : (element("span", { className: "px-2 py-0.5 rounded text-[10px] font-bold bg-indigo-50 text-indigo-700 border border-indigo-200" }, "GLOBAL BASELINE"))),
                        element("td", { className: "py-3 px-4" }, rule.isActive ? (element("span", { className: "inline-flex items-center gap-1 px-2 py-0.5 rounded text-[11px] font-semibold bg-emerald-50 text-emerald-700" },
                            element("span", { className: "w-1.5 h-1.5 rounded-full bg-emerald-500 animate-pulse" }),
                            "Active")) : (element("span", { className: "inline-flex items-center gap-1 px-2 py-0.5 rounded text-[11px] font-semibold bg-slate-100 text-ink-muted" },
                            element("span", { className: "w-1.5 h-1.5 rounded-full bg-slate-400" }),
                            "Inactive"))),
                        isAdmin && (element("td", { className: "py-3 px-4 text-right" },
                            element("button", { onClick: () => handleToggleStatus(rule), className: `px-2.5 py-1 rounded text-[11px] font-semibold transition-all ${rule.isActive
                                    ? 'bg-rose-50 text-rose-700 hover:bg-rose-100 border border-rose-200'
                                    : 'bg-emerald-50 text-emerald-700 hover:bg-emerald-100 border border-emerald-200'}` }, rule.isActive ? 'Deactivate' : 'Activate'))))))))))),
        element(Modal, { isOpen: showCreateModal, onClose: () => setShowCreateModal(false), title: "Create Infrastructure Dependency Rule" },
            element("form", { onSubmit: handleCreateRule, className: "space-y-4 text-xs" },
                element("p", { className: "text-slate-500 text-xs" }, "Establish sequential dependencies between infrastructure activities. The work allocation engine verifies that predecessor activities are completed and released before dependent work is allowed."),
                createError && (element("div", { className: "p-3 bg-rose-50 border border-rose-200 rounded-lg text-rose-800 text-xs flex items-center gap-2" },
                    element(ShieldAlert, { className: "w-4 h-4 text-rose-600 shrink-0" }),
                    element("span", null, createError))),
                element("div", null,
                    element("label", { className: "block font-semibold text-ink-primary mb-1" }, "Project Scope (Optional)"),
                    element("select", { value: createProjectId, onChange: (e) => setCreateProjectId(e.target.value), className: "w-full px-3 py-2 bg-slate-50 border border-surface-border rounded-lg text-ink-primary outline-none focus:bg-white" },
                        element("option", { value: "" }, "Global Baseline (Applies across all projects)"),
                        projects.map((p) => (element("option", { key: p.id, value: p.id },
                            p.projectCode,
                            " \u2014 ",
                            p.projectName)))),
                    element("span", { className: "text-[10px] text-ink-muted" }, "Leave blank to enforce as platform-wide infrastructure rule.")),
                element("div", { className: "grid grid-cols-1 sm:grid-cols-2 gap-4" },
                    element("div", null,
                        element("label", { className: "block font-semibold text-ink-primary mb-1" },
                            "Required Predecessor Activity ",
                            element("span", { className: "text-rose-500" }, "*")),
                        element("select", { value: createPredecessor, onChange: (e) => setCreatePredecessor(e.target.value), className: "w-full px-3 py-2 bg-slate-50 border border-surface-border rounded-lg text-ink-primary outline-none focus:bg-white" }, WORK_TYPES.map((w) => (element("option", { key: w.code, value: w.code }, w.label))))),
                    element("div", null,
                        element("label", { className: "block font-semibold text-ink-primary mb-1" },
                            "Dependent Successor Activity ",
                            element("span", { className: "text-rose-500" }, "*")),
                        element("select", { value: createSuccessor, onChange: (e) => setCreateSuccessor(e.target.value), className: "w-full px-3 py-2 bg-slate-50 border border-surface-border rounded-lg text-ink-primary outline-none focus:bg-white" }, WORK_TYPES.map((w) => (element("option", { key: w.code, value: w.code }, w.label)))))),
                element("div", { className: "grid grid-cols-1 sm:grid-cols-2 gap-4" },
                    element("div", null,
                        element("label", { className: "block font-semibold text-ink-primary mb-1" }, "Rule Priority (Execution Order)"),
                        element("input", { type: "number", min: 1, max: 100, value: createPriority, onChange: (e) => setCreatePriority(Number(e.target.value)), className: "w-full px-3 py-2 bg-slate-50 border border-surface-border rounded-lg text-ink-primary outline-none focus:bg-white" })),
                    element("div", { className: "flex items-center gap-2 pt-6" },
                        element("input", { type: "checkbox", id: "requiresReleaseApproval", checked: createReleaseRequired, onChange: (e) => setCreateReleaseRequired(e.target.checked), className: "w-4 h-4 text-blue-600 rounded border-slate-300" }),
                        element("label", { htmlFor: "requiresReleaseApproval", className: "font-semibold text-ink-primary cursor-pointer" }, "Requires Authorized Clearance (RELEASED status)"))),
                element("div", null,
                    element("label", { className: "block font-semibold text-ink-primary mb-1" }, "Rule Rationale / Description"),
                    element("textarea", { rows: 2, value: createDescription, onChange: (e) => setCreateDescription(e.target.value), placeholder: "e.g. Municipal engineering guidelines require backfilling compaction before road surfacing", className: "w-full px-3 py-2 bg-slate-50 border border-surface-border rounded-lg text-ink-primary outline-none focus:bg-white" })),
                element("div", { className: "pt-3 border-t border-surface-border flex items-center justify-end gap-2" },
                    element("button", { type: "button", onClick: () => setShowCreateModal(false), className: "px-4 py-2 border border-surface-border rounded-lg font-semibold text-ink-secondary hover:bg-slate-50" }, "Cancel"),
                    element("button", { type: "submit", disabled: creating, className: "px-4 py-2 bg-[#2563EB] text-white shadow-[0_2px_8px_rgba(37,99,235,0.22)] rounded-lg font-semibold hover:bg-[#1D4ED8] disabled:opacity-50" }, creating ? 'Saving Rule...' : 'Save Dependency Rule'))))));
};
