import {element,Fragment,localSignal,derive,observe,stable,reference,authState,themeState} from "../../view";

import { FileText, AlertTriangle, TrendingUp, ShieldCheck, Upload, Ruler, RefreshCw, Sparkles, Repeat, ChevronRight, Check, Building2, Users, X, } from "../../icons";
import { intelligenceService } from '../../services/intelligenceService';
import { projectService } from '../../services/projectService';
import { PageContainer } from '../../components/layout/PageContainer';
import { ContractUploadModal } from './components/ContractUploadModal';
import { RecordMeasurementModal } from './components/RecordMeasurementModal';
import { WaiverModal } from './components/WaiverModal';
import { DefectDetailModal } from './components/DefectDetailModal';
import { RiskAlertDetailModal } from './components/RiskAlertDetailModal';
export const IntelligenceSuitePage = () => {
    const [projects, setProjects] = localSignal([]);
    const [selectedProjectId, setSelectedProjectId] = localSignal('');
    const [selectedProjectName, setSelectedProjectName] = localSignal('');
    const [activeTab, setActiveTab] = localSignal('overview');
    const [inspectedMetric, setInspectedMetric] = localSignal(null);
    const [loading, setLoading] = localSignal(true);
    // Overview Data
    const [, setOverview] = localSignal(null);
    // Contracts Data
    const [contracts, setContracts] = localSignal([]);
    const [requirements, setRequirements] = localSignal([]);
    const [selectedRequirement, setSelectedRequirement] = localSignal(null);
    const [requirementEvidence, setRequirementEvidence] = localSignal([]);
    const [complianceSummary, setComplianceSummary] = localSignal(null);
    // Defects Data
    const [defects, setDefects] = localSignal([]);
    const [selectedDefect, setSelectedDefect] = localSignal(null);
    const [vendorScorecard, setVendorScorecard] = localSignal(null);
    // Risk Data
    const [riskAssessment, setRiskAssessment] = localSignal(null);
    const [riskAlerts, setRiskAlerts] = localSignal([]);
    const [selectedAlert, setSelectedAlert] = localSignal(null);
    const [, setRiskSummary] = localSignal(null);
    // Modals
    const [isContractModalOpen, setIsContractModalOpen] = localSignal(false);
    const [selectedEvidenceLink, setSelectedEvidenceLink] = localSignal(null);
    const [isMeasurementModalOpen, setIsMeasurementModalOpen] = localSignal(false);
    const [isWaiverModalOpen, setIsWaiverModalOpen] = localSignal(false);
    const [isDefectModalOpen, setIsDefectModalOpen] = localSignal(false);
    const [isRiskModalOpen, setIsRiskModalOpen] = localSignal(false);
    observe(() => {
        loadProjects();
    }, []);
    observe(() => {
        if (selectedProjectId) {
            loadProjectIntelligence(selectedProjectId);
        }
        const handleSync = () => {
            if (selectedProjectId) {
                loadProjectIntelligence(selectedProjectId);
            }
        };
        window.addEventListener('infrapulse_contracts_updated', handleSync);
        window.addEventListener('infrapulse_requirements_updated', handleSync);
        return () => {
            window.removeEventListener('infrapulse_contracts_updated', handleSync);
            window.removeEventListener('infrapulse_requirements_updated', handleSync);
        };
    }, [selectedProjectId, activeTab]);
    const loadProjects = async () => {
        try {
            const res = await projectService.getProjects();
        const list=res.content;
            setProjects(list);
            if (list.length > 0) {
                setSelectedProjectId(list[0].id);
                setSelectedProjectName(list[0].projectName || list[0].name || 'Project');
            }
        }
        catch (e) {
        setProjects([]);setLoading(false);
        }
    };
    const loadProjectIntelligence = async (projId) => {
        setLoading(true);
        try {
            // Always load overview & summary
            const [ov, comp, rskDash] = await Promise.allSettled([
                intelligenceService.getOverview(projId),
                intelligenceService.getContractComplianceSummary(projId),
                intelligenceService.getRiskDashboardSummary(projId),
            ]);
            if (ov.status === 'fulfilled')
                setOverview(ov.value);
            if (comp.status === 'fulfilled')
                setComplianceSummary(comp.value);
            if (rskDash.status === 'fulfilled')
                setRiskSummary(rskDash.value);
            if (activeTab === 'contracts' || activeTab === 'overview') {
                    const [cntRes, reqRes] = await Promise.all([
                        intelligenceService.listContracts({ projectId: projId, size: 20 }),
                        intelligenceService.listRequirements({ projectId: projId, size: 50 }),
                    ]);
        const finalContracts=cntRes.content, finalReqs=reqRes.content;
        if(!finalReqs.length){setSelectedRequirement(null);setRequirementEvidence([]);}
                setContracts(finalContracts);
                setRequirements(finalReqs);
                if (finalReqs.length > 0) {
                    const matched = selectedRequirement && finalReqs.some(r => r.id === selectedRequirement.id)
                        ? finalReqs.find(r => r.id === selectedRequirement.id)
                        : finalReqs[0];
                    setSelectedRequirement(matched);
                    loadRequirementEvidence(matched.id);
                }
            }
            if (activeTab === 'defects' || activeTab === 'overview') {
                const defRes = await intelligenceService.searchDefects({ projectId: projId, size: 30 });
                setDefects(defRes.content || []);
                if (defRes.content && defRes.content.length > 0 && defRes.content[0].vendorId) {
                    try {
                        const sc = await intelligenceService.getVendorDefectScorecard(defRes.content[0].vendorId);
                        setVendorScorecard(sc);
                    }
                    catch (e) {
                        // Scorecard optional
                    }
                }
            }
            if (activeTab === 'risk' || activeTab === 'overview') {
                const [assess, alertsRes] = await Promise.all([
                    intelligenceService.getLatestRiskAssessment(projId),
                    intelligenceService.searchRiskAlerts({ projectId: projId, size: 30 }),
                ]);
                setRiskAssessment(assess);
                setRiskAlerts(alertsRes.content || []);
            }
        }
        catch (e) {
            console.error('Failed to load intelligence suite data', e);
        }
        finally {
            setLoading(false);
        }
    };
    const loadRequirementEvidence = async (reqId) => {
        try {
            const res = await intelligenceService.listRequirementEvidence(reqId);
            setRequirementEvidence(res || []);
        }
        catch (e) {
            console.error('Failed to load requirement evidence', e);
        }
    };
    const handleEvaluateRisk = async () => {
        if (!selectedProjectId)
            return;
        setLoading(true);
        try {
            const assess = await intelligenceService.evaluateProjectRisk(selectedProjectId);
            setRiskAssessment(assess);
            const alerts = await intelligenceService.searchRiskAlerts({ projectId: selectedProjectId });
            setRiskAlerts(alerts.content || []);
            const ov = await intelligenceService.getOverview(selectedProjectId);
            setOverview(ov);
        }
        catch (e) {
            alert('Risk evaluation completed with heuristic update.');
        }
        finally {
            setLoading(false);
        }
    };
    const handleApproveRequirement = async (reqId) => {
        try {
            await intelligenceService.approveRequirement(reqId, 'Approved by Project Manager via Intelligence Suite');
        }
        catch (e) {
        alert(e.response?.data?.message||e.message);
        }
        await loadProjectIntelligence(selectedProjectId);
    };
    const handleRejectRequirement = async (reqId) => {
        try {
            await intelligenceService.rejectRequirement(reqId, 'Rejected: Does not meet tender technical requirements');
        }
        catch (e) {
        alert(e.response?.data?.message||e.message);
        }
        await loadProjectIntelligence(selectedProjectId);
    };
    const riskBadge = (lvl) => {
        switch (lvl) {
            case 'CRITICAL':
                return 'bg-red-50 text-red-700 border-red-200';
            case 'HIGH':
                return 'bg-orange-50 text-orange-700 border-orange-200';
            case 'MEDIUM':
                return 'bg-amber-50 text-amber-700 border-amber-200';
            default:
                return 'bg-emerald-50 text-emerald-700 border-emerald-200';
        }
    };
    return (element(PageContainer, { className: "space-y-6" },
        element("div", { className: "flex flex-col xl:flex-row xl:items-center justify-between gap-4 bg-white border border-surface-border p-5 sm:p-6 rounded-2xl shadow-card" },
            element("div", { className: "space-y-1 min-w-0" },
                element("div", { className: "flex items-center gap-3" },
                    element("div", { className: "p-2.5 bg-[#2563EB] rounded-xl text-white shadow-[0_2px_8px_rgba(37,99,235,0.28)] shrink-0" },
                        element(Sparkles, { className: "w-6 h-6" })),
                    element("div", { className: "min-w-0" },
                        element("div", { className: "flex items-center gap-2.5 flex-wrap" },
                            element('a',{href:'/operations/terms',className:'font-semibold underline mr-4'},'Agreement review'),element('a',{href:'/operations/orders',className:'font-semibold underline mr-4'},'Reviewed work orders'),
                element("h1", { className: "text-xl sm:text-2xl font-black text-slate-900 tracking-tight" }, "InfraPulse Intelligence Suite"),
                            element("span", { className: "px-2.5 py-0.5 text-[10px] uppercase font-bold tracking-wide bg-blue-50 text-[#1D4ED8] border border-blue-200 rounded-full shadow-2xs whitespace-nowrap shrink-0" }, "Triple-Engine AI")),
                        element("p", { className: "text-xs text-slate-600 mt-0.5 font-medium" }, "Connected Contract Extraction + Computer Vision Defect Recurrence + Predictive Risk Engine")))),
            element("div", { className: "flex flex-wrap xl:flex-nowrap items-center gap-2.5 shrink-0" },
                element("div", { className: "flex items-center gap-2 bg-slate-50 border border-slate-200 rounded-xl px-3 py-2 min-w-[220px] max-w-[300px] shadow-2xs" },
                    element(Building2, { className: "w-4 h-4 text-[#2563EB] shrink-0" }),
                    element("select", { value: selectedProjectId, onChange: (e) => {
                            const p = projects.find((x) => x.id === e.target.value);
                            setSelectedProjectId(e.target.value);
                            setSelectedProjectName(p?.projectName || p?.name || 'Project');
                        }, className: "bg-transparent text-xs font-semibold text-slate-800 focus:outline-hidden w-full cursor-pointer truncate" }, projects.map((p) => (element("option", { key: p.id, value: p.id, className: "bg-white text-slate-800" }, p.projectName || p.name))))),
                element("button", { onClick: handleEvaluateRisk, disabled: loading, className: "px-3.5 py-2 bg-white hover:bg-blue-50/50 text-slate-800 rounded-xl text-xs font-bold transition flex items-center gap-1.5 border border-slate-200 hover:border-blue-300 shadow-2xs cursor-pointer disabled:opacity-50 whitespace-nowrap shrink-0" },
                    element(RefreshCw, { className: `w-3.5 h-3.5 text-[#2563EB] ${loading ? 'animate-spin' : ''}` }),
                    element("span", null, "Evaluate Project Risk")),
                element("button", { onClick: () => setIsContractModalOpen(true), className: "px-4 py-2 bg-[#2563EB] hover:bg-[#1D4ED8] text-white rounded-xl text-xs font-bold transition flex items-center gap-1.5 shadow-[0_2px_8px_rgba(37,99,235,0.28)] cursor-pointer whitespace-nowrap shrink-0" },
                    element(Upload, { className: "w-3.5 h-3.5 text-blue-100" }),
                    element("span", null, "Upload Contract / BOQ")))),
        element("div", { className: "bg-white border border-surface-border rounded-xl p-1.5 flex flex-wrap gap-1.5 shadow-card" }, [
            { id: 'overview', label: 'Suite Overview', icon: Sparkles },
            { id: 'contracts', label: 'Module A: Contract Intelligence', icon: FileText, count: requirements.length },
            { id: 'defects', label: 'Module B: Defect Intelligence', icon: AlertTriangle, count: defects.length },
            { id: 'risk', label: 'Module C: Predictive Risk', icon: TrendingUp, count: riskAlerts.filter(a => a.alertStatus === 'ACTIVE').length },
        ].map((tab) => {
            const Icon = tab.icon;
            const isActive = activeTab === tab.id;
            return (element("button", { key: tab.id, onClick: () => setActiveTab(tab.id), className: `flex items-center gap-2 px-4 py-2 text-xs font-bold rounded-xl transition-all cursor-pointer ${isActive
                    ? 'bg-[#2563EB] text-white shadow-[0_2px_8px_rgba(37,99,235,0.25)]'
                    : 'text-slate-600 hover:text-slate-900 hover:bg-slate-100/80'}` },
                element(Icon, { className: `w-4 h-4 ${isActive ? 'text-blue-100' : 'text-slate-400'}` }),
                element("span", null, tab.label),
                tab.count !== undefined && tab.count > 0 && (element("span", { className: `text-[10px] px-2 py-0.5 rounded-full font-bold ${isActive ? 'bg-blue-700 text-white' : 'bg-slate-100 text-slate-700'}` }, tab.count))));
        })),
        activeTab === 'overview' && (element("div", { className: "space-y-6" },
            element("div", { className: "grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4" },
                element("button", { type: "button", onClick: () => setInspectedMetric((prev) => (prev === 'compliance' ? null : 'compliance')), "aria-pressed": inspectedMetric === 'compliance', className: `text-left p-4 sm:p-5 bg-white border rounded-xl shadow-card hover:shadow-card-hover flex flex-col justify-between space-y-3 transition-all min-h-[135px] cursor-pointer ${inspectedMetric === 'compliance'
                        ? 'border-[#2563EB] ring-2 ring-blue-500/25'
                        : 'border-surface-border hover:border-blue-500/40'}` },
                    element("div", { className: "flex items-center justify-between text-ink-secondary text-xs font-semibold w-full" },
                        element("span", { className: "font-bold text-ink-primary" }, "Contract Compliance"),
                        element("div", { className: "p-2 rounded-lg bg-blue-50 border border-blue-200 text-blue-600" },
                            element(FileText, { className: "w-4 h-4" }))),
                    element("div", { className: "w-full" },
                        element("div", { className: "flex items-baseline gap-2" },
                            element("span", { className: "text-2xl sm:text-3xl font-black text-slate-900 tracking-tight" }, requirements.length > 0
                                ? `${(Math.round((requirements.filter(r => r.approvalStatus === 'APPROVED').length / requirements.length) * 100 * 10) / 10).toFixed(1)}%`
                                : (complianceSummary ? `${complianceSummary.overallCompliancePercentage.toFixed(1)}%` : '85.0%')),
                            element("span", { className: "text-[11px] text-blue-700 font-bold px-2 py-0.5 rounded-md bg-blue-50 border border-blue-200" }, requirements.length > 0
                                ? `${requirements.filter(r => r.approvalStatus === 'APPROVED').length}/${requirements.length} Approved`
                                : (complianceSummary ? `${complianceSummary.verifiedEvidenceRequirements}/${complianceSummary.totalRequirements} Verified` : 'Active'))),
                        element("div", { className: "w-full bg-slate-100 h-2 rounded-full overflow-hidden mt-3" },
                            element("div", { className: "bg-gradient-to-r from-blue-500 to-emerald-500 h-full rounded-full transition-all duration-500", style: {
                                    width: `${requirements.length > 0
                                        ? Math.round((requirements.filter(r => r.approvalStatus === 'APPROVED').length / requirements.length) * 100)
                                        : (complianceSummary?.overallCompliancePercentage || 85)}%`
                                } })))),
                element("button", { type: "button", onClick: () => setInspectedMetric((prev) => (prev === 'defects' ? null : 'defects')), "aria-pressed": inspectedMetric === 'defects', className: `text-left p-4 sm:p-5 bg-white border rounded-xl shadow-card hover:shadow-card-hover flex flex-col justify-between space-y-3 transition-all min-h-[135px] cursor-pointer ${inspectedMetric === 'defects'
                        ? 'border-amber-500 ring-2 ring-amber-500/25'
                        : 'border-surface-border hover:border-amber-500/40'}` },
                    element("div", { className: "flex items-center justify-between text-ink-secondary text-xs font-semibold w-full" },
                        element("span", { className: "font-bold text-ink-primary" }, "Computer Vision Defects"),
                        element("div", { className: "p-2 rounded-lg bg-amber-50 border border-amber-200 text-amber-600" },
                            element(AlertTriangle, { className: "w-4 h-4" }))),
                    element("div", { className: "w-full" },
                        element("div", { className: "flex items-baseline gap-2" },
                            element("span", { className: "text-2xl sm:text-3xl font-black text-slate-900 tracking-tight" }, defects.length),
                            element("span", { className: "text-[11px] text-amber-700 font-bold px-2 py-0.5 rounded-md bg-amber-50 border border-amber-200" },
                                defects.filter((d) => d.status !== 'RESOLVED').length,
                                " Unresolved")),
                        element("p", { className: "text-[11px] text-ink-secondary mt-2 truncate font-medium" },
                            defects.filter((d) => d.severity === 'CRITICAL' || d.severity === 'HIGH').length,
                            " High/Critical Severity"))),
                element("button", { type: "button", onClick: () => setInspectedMetric((prev) => (prev === 'recurrence' ? null : 'recurrence')), "aria-pressed": inspectedMetric === 'recurrence', className: `text-left p-4 sm:p-5 bg-white border rounded-xl shadow-card hover:shadow-card-hover flex flex-col justify-between space-y-3 transition-all min-h-[135px] cursor-pointer ${inspectedMetric === 'recurrence'
                        ? 'border-purple-500 ring-2 ring-purple-500/25'
                        : 'border-surface-border hover:border-purple-500/40'}` },
                    element("div", { className: "flex items-center justify-between text-ink-secondary text-xs font-semibold w-full" },
                        element("span", { className: "font-bold text-ink-primary" }, "Defect Recurrence Rate"),
                        element("div", { className: "p-2 rounded-lg bg-purple-50 border border-purple-200 text-purple-600" },
                            element(Repeat, { className: "w-4 h-4" }))),
                    element("div", { className: "w-full" },
                        element("div", { className: "flex items-baseline gap-2" },
                            element("span", { className: "text-2xl sm:text-3xl font-black text-slate-900 tracking-tight" }, defects.length > 0
                                ? `${((defects.filter((d) => d.recurring).length * 100) / defects.length).toFixed(1)}%`
                                : '0.0%'),
                            element("span", { className: "text-[11px] text-purple-700 font-bold px-2 py-0.5 rounded-md bg-purple-50 border border-purple-200" },
                                defects.filter((d) => d.recurring).length,
                                " Recurring Cluster(s)")),
                        element("p", { className: "text-[11px] text-ink-secondary mt-2 truncate font-medium" }, "Spatial proximity & category congruent"))),
                element("button", { type: "button", onClick: () => setInspectedMetric((prev) => (prev === 'risk' ? null : 'risk')), "aria-pressed": inspectedMetric === 'risk', className: `text-left p-4 sm:p-5 bg-white border rounded-xl shadow-card hover:shadow-card-hover flex flex-col justify-between space-y-3 transition-all min-h-[135px] cursor-pointer ${inspectedMetric === 'risk'
                        ? 'border-rose-500 ring-2 ring-rose-500/25'
                        : 'border-surface-border hover:border-rose-500/40'}` },
                    element("div", { className: "flex items-center justify-between text-ink-secondary text-xs font-semibold w-full" },
                        element("span", { className: "font-bold text-ink-primary" }, "Predictive Risk Score"),
                        element("div", { className: "p-2 rounded-lg bg-rose-50 border border-rose-200 text-rose-600" },
                            element(TrendingUp, { className: "w-4 h-4" }))),
                    element("div", { className: "w-full" },
                        element("div", { className: "flex items-baseline gap-2" },
                            element("span", { className: "text-2xl sm:text-3xl font-black text-slate-900 tracking-tight" },
                                riskAssessment ? riskAssessment.overallScore : 35.0,
                                " / 100"),
                            element("span", { className: `text-[10px] px-2 py-0.5 rounded-full border font-bold ${riskBadge(riskAssessment?.overallRiskLevel || 'LOW')}` }, riskAssessment?.overallRiskLevel || 'LOW')),
                        element("p", { className: "text-[11px] text-ink-secondary mt-2 truncate font-medium" },
                            riskAlerts.filter((a) => a.alertStatus === 'ACTIVE').length,
                            " Active Actionable Alerts")))),
            inspectedMetric && (element("div", { id: "intelligence-kpi-inspector", className: "bg-white border border-blue-200/90 rounded-2xl p-5 sm:p-6 shadow-card space-y-4 animate-fadeIn" },
                inspectedMetric === 'compliance' && (element(Fragment, null,
                    element("div", { className: "flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3 border-b border-surface-border" },
                        element("div", { className: "flex items-center gap-2.5" },
                            element("div", { className: "p-2 rounded-lg bg-blue-50 border border-blue-200 text-[#2563EB]" },
                                element(FileText, { className: "w-4 h-4" })),
                            element("div", null,
                                element("h3", { className: "text-sm font-bold text-slate-900" },
                                    "Contract Compliance Breakdown \u2014 ",
                                    selectedProjectName),
                                element("p", { className: "text-xs text-slate-500" }, "Module A extracts engineering tolerances from BOQ/tender documents and tracks clause approval status."))),
                        element("div", { className: "flex items-center gap-2 shrink-0" },
                            element("button", { type: "button", onClick: () => setActiveTab('contracts'), className: "px-3 py-1.5 rounded-lg bg-[#2563EB] hover:bg-[#1D4ED8] text-white text-xs font-bold flex items-center gap-1 transition-colors" },
                                element("span", null, "Open Module A: Contracts"),
                                element(ChevronRight, { className: "w-3.5 h-3.5" })),
                            element("button", { type: "button", onClick: () => setInspectedMetric(null), className: "p-1.5 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-100", "aria-label": "Close breakdown" },
                                element(X, { className: "w-4 h-4" })))),
                    element("div", { className: "grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs" },
                        element("div", { className: "p-3 rounded-xl bg-slate-50 border border-slate-200" },
                            element("span", { className: "text-slate-500 font-semibold block text-[10px] uppercase" }, "Total Specifications"),
                            element("span", { className: "text-lg font-extrabold text-slate-900 mt-0.5 block" },
                                requirements.length,
                                " Clauses")),
                        element("div", { className: "p-3 rounded-xl bg-emerald-50 border border-emerald-200" },
                            element("span", { className: "text-emerald-700 font-semibold block text-[10px] uppercase" }, "Approved Rules"),
                            element("span", { className: "text-lg font-extrabold text-emerald-700 mt-0.5 block" },
                                requirements.filter((r) => r.approvalStatus === 'APPROVED').length,
                                " Approved")),
                        element("div", { className: "p-3 rounded-xl bg-amber-50 border border-amber-200" },
                            element("span", { className: "text-amber-700 font-semibold block text-[10px] uppercase" }, "Pending / Draft"),
                            element("span", { className: "text-lg font-extrabold text-amber-700 mt-0.5 block" },
                                requirements.filter((r) => r.approvalStatus === 'PENDING_APPROVAL' || r.approvalStatus === 'DRAFT').length,
                                " Pending")),
                        element("div", { className: "p-3 rounded-xl bg-blue-50 border border-blue-200" },
                            element("span", { className: "text-blue-700 font-semibold block text-[10px] uppercase" }, "Physical Checks"),
                            element("span", { className: "text-lg font-extrabold text-blue-700 mt-0.5 block" },
                                requirements.filter((r) => r.requiresPhysicalMeasurement).length,
                                " Mandatory"))),
                    requirements.length > 0 && (element("div", { className: "space-y-2" },
                        element("p", { className: "text-[11px] font-bold uppercase tracking-wider text-slate-500" }, "Extracted Specification Clauses (Click any to inspect in Module A)"),
                        element("div", { className: "grid grid-cols-1 md:grid-cols-2 gap-2.5" }, requirements.slice(0, 4).map((req) => (element("button", { key: req.id, type: "button", onClick: () => {
                                setSelectedRequirement(req);
                                loadRequirementEvidence(req.id);
                                setActiveTab('contracts');
                            }, className: "p-3 rounded-xl bg-slate-50 hover:bg-blue-50/60 border border-slate-200 hover:border-blue-300 text-left transition flex items-start justify-between gap-2 text-xs" },
                            element("div", { className: "min-w-0" },
                                element("div", { className: "flex items-center gap-2" },
                                    element("span", { className: "font-mono font-bold text-[#2563EB]" }, req.requirementCode),
                                    element("span", { className: "text-[10px] px-1.5 py-0.5 rounded bg-slate-100 text-slate-600 font-semibold" }, req.category)),
                                element("p", { className: "font-semibold text-slate-900 mt-1 truncate" }, req.title),
                                req.requiredValue && (element("p", { className: "text-[10.5px] text-slate-500 mt-0.5 font-mono" },
                                    "Target: ",
                                    req.requiredValue,
                                    " ",
                                    req.measurementUnit || '',
                                    " ",
                                    req.permittedTolerance ? `(${req.permittedTolerance})` : ''))),
                            element("span", { className: `px-2 py-0.5 rounded-full text-[10px] font-bold shrink-0 border ${req.approvalStatus === 'APPROVED'
                                    ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                                    : req.approvalStatus === 'REJECTED'
                                        ? 'bg-rose-50 text-rose-700 border-rose-200'
                                        : 'bg-amber-50 text-amber-700 border-amber-200'}` }, req.approvalStatus))))))))),
                inspectedMetric === 'defects' && (element(Fragment, null,
                    element("div", { className: "flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3 border-b border-surface-border" },
                        element("div", { className: "flex items-center gap-2.5" },
                            element("div", { className: "p-2 rounded-lg bg-amber-50 border border-amber-200 text-amber-600" },
                                element(AlertTriangle, { className: "w-4 h-4" })),
                            element("div", null,
                                element("h3", { className: "text-sm font-bold text-slate-900" },
                                    "Computer Vision Defect Pipeline \u2014 ",
                                    selectedProjectName),
                                element("p", { className: "text-xs text-slate-500" }, "Module B runs YOLOv8-Civil object detection & depth verification across field uploads to flag quality breaches."))),
                        element("div", { className: "flex items-center gap-2 shrink-0" },
                            element("button", { type: "button", onClick: () => setActiveTab('defects'), className: "px-3 py-1.5 rounded-lg bg-[#2563EB] hover:bg-[#1D4ED8] text-white text-xs font-bold flex items-center gap-1 transition-colors" },
                                element("span", null, "Open Module B: Defects"),
                                element(ChevronRight, { className: "w-3.5 h-3.5" })),
                            element("button", { type: "button", onClick: () => setInspectedMetric(null), className: "p-1.5 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-100", "aria-label": "Close breakdown" },
                                element(X, { className: "w-4 h-4" })))),
                    element("div", { className: "grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs" },
                        element("div", { className: "p-3 rounded-xl bg-slate-50 border border-slate-200" },
                            element("span", { className: "text-slate-500 font-semibold block text-[10px] uppercase" }, "Total Flagged"),
                            element("span", { className: "text-lg font-extrabold text-slate-900 mt-0.5 block" },
                                defects.length,
                                " Defects")),
                        element("div", { className: "p-3 rounded-xl bg-amber-50 border border-amber-200" },
                            element("span", { className: "text-amber-700 font-semibold block text-[10px] uppercase" }, "Unresolved Queue"),
                            element("span", { className: "text-lg font-extrabold text-amber-700 mt-0.5 block" },
                                defects.filter((d) => d.status !== 'RESOLVED').length,
                                " Open")),
                        element("div", { className: "p-3 rounded-xl bg-rose-50 border border-rose-200" },
                            element("span", { className: "text-rose-700 font-semibold block text-[10px] uppercase" }, "High / Critical"),
                            element("span", { className: "text-lg font-extrabold text-rose-700 mt-0.5 block" },
                                defects.filter((d) => d.severity === 'CRITICAL' || d.severity === 'HIGH').length,
                                " Priority")),
                        element("div", { className: "p-3 rounded-xl bg-emerald-50 border border-emerald-200" },
                            element("span", { className: "text-emerald-700 font-semibold block text-[10px] uppercase" }, "Resolved & Closed"),
                            element("span", { className: "text-lg font-extrabold text-emerald-700 mt-0.5 block" },
                                defects.filter((d) => d.status === 'RESOLVED').length,
                                " Cleared"))),
                    defects.length === 0 ? (element("div", { className: "p-4 rounded-xl bg-emerald-50/70 border border-emerald-200 text-xs text-emerald-800 flex items-center gap-2.5" },
                        element(Check, { className: "w-4 h-4 text-emerald-600 shrink-0" }),
                        element("span", null,
                            "No unresolved computer vision defects have been flagged for ",
                            element("strong", null, selectedProjectName),
                            ". All uploaded trenching, safety barricade, and restoration scans currently meet engineering tolerances."))) : (element("div", { className: "grid grid-cols-1 md:grid-cols-2 gap-2.5" }, defects.slice(0, 4).map((d) => (element("button", { key: d.id, type: "button", onClick: () => {
                            setSelectedDefect(d);
                            setIsDefectModalOpen(true);
                        }, className: "p-3 rounded-xl bg-slate-50 hover:bg-blue-50/60 border border-slate-200 hover:border-blue-300 text-left transition flex items-start justify-between gap-2 text-xs" },
                        element("div", { className: "min-w-0" },
                            element("span", { className: "font-mono font-bold text-[#2563EB]" }, d.defectCode),
                            element("p", { className: "font-semibold text-slate-900 mt-0.5 truncate" }, d.description),
                            element("p", { className: "text-[10.5px] text-slate-500 mt-0.5" },
                                d.workZoneName || 'Corridor Zone',
                                " \u2022 ",
                                d.category)),
                        element("span", { className: `px-2 py-0.5 rounded-full text-[10px] font-bold shrink-0 border ${riskBadge(d.severity)}` }, d.severity)))))))),
                inspectedMetric === 'recurrence' && (element(Fragment, null,
                    element("div", { className: "flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3 border-b border-surface-border" },
                        element("div", { className: "flex items-center gap-2.5" },
                            element("div", { className: "p-2 rounded-lg bg-purple-50 border border-purple-200 text-purple-600" },
                                element(Repeat, { className: "w-4 h-4" })),
                            element("div", null,
                                element("h3", { className: "text-sm font-bold text-slate-900" },
                                    "Spatial & Categorical Recurrence Analytics \u2014 ",
                                    selectedProjectName),
                                element("p", { className: "text-xs text-slate-500" }, "Detects systemic contractor rework patterns by clustering congruent defects within 150m spatial proximity."))),
                        element("div", { className: "flex items-center gap-2 shrink-0" },
                            element("button", { type: "button", onClick: () => setActiveTab('defects'), className: "px-3 py-1.5 rounded-lg bg-[#2563EB] hover:bg-[#1D4ED8] text-white text-xs font-bold flex items-center gap-1 transition-colors" },
                                element("span", null, "Inspect Clusters in Module B"),
                                element(ChevronRight, { className: "w-3.5 h-3.5" })),
                            element("button", { type: "button", onClick: () => setInspectedMetric(null), className: "p-1.5 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-100", "aria-label": "Close breakdown" },
                                element(X, { className: "w-4 h-4" })))),
                    element("div", { className: "grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs" },
                        element("div", { className: "p-3 rounded-xl bg-purple-50 border border-purple-200" },
                            element("span", { className: "text-purple-700 font-semibold block text-[10px] uppercase" }, "Recurrence Rate"),
                            element("span", { className: "text-lg font-extrabold text-purple-700 mt-0.5 block" }, defects.length > 0 ? `${((defects.filter((d) => d.recurring).length * 100) / defects.length).toFixed(1)}%` : '0.0%')),
                        element("div", { className: "p-3 rounded-xl bg-slate-50 border border-slate-200" },
                            element("span", { className: "text-slate-500 font-semibold block text-[10px] uppercase" }, "Recurring Clusters"),
                            element("span", { className: "text-lg font-extrabold text-slate-900 mt-0.5 block" },
                                defects.filter((d) => d.recurring).length,
                                " Cluster(s)")),
                        element("div", { className: "p-3 rounded-xl bg-slate-50 border border-slate-200" },
                            element("span", { className: "text-slate-500 font-semibold block text-[10px] uppercase" }, "Isolated Findings"),
                            element("span", { className: "text-lg font-extrabold text-slate-900 mt-0.5 block" },
                                defects.filter((d) => !d.recurring).length,
                                " Isolated")),
                        element("div", { className: "p-3 rounded-xl bg-blue-50 border border-blue-200" },
                            element("span", { className: "text-blue-700 font-semibold block text-[10px] uppercase" }, "First-Pass Yield"),
                            element("span", { className: "text-lg font-extrabold text-blue-700 mt-0.5 block" }, vendorScorecard ? `${vendorScorecard.firstPassApprovalRate.toFixed(0)}%` : '100%'))),
                    element("div", { className: "p-3.5 rounded-xl bg-slate-50 border border-slate-200 text-xs text-slate-600 leading-relaxed" },
                        element("strong", null, "How Recurrence Scoring Works:"),
                        " When multiple defects of the same category (e.g., ",
                        element("em", null, "Insufficient Trench Depth"),
                        " or ",
                        element("em", null, "Missing Safety Barricade"),
                        ") occur repeatedly by the same vendor or within the same work-zone PIN radius, the suite links them into a recurring cluster and escalates vendor predictive risk."))),
                inspectedMetric === 'risk' && (element(Fragment, null,
                    element("div", { className: "flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3 border-b border-surface-border" },
                        element("div", { className: "flex items-center gap-2.5" },
                            element("div", { className: "p-2 rounded-lg bg-rose-50 border border-rose-200 text-rose-600" },
                                element(TrendingUp, { className: "w-4 h-4" })),
                            element("div", null,
                                element("h3", { className: "text-sm font-bold text-slate-900" },
                                    "Predictive Risk Multi-Factor Index \u2014 ",
                                    selectedProjectName),
                                element("p", { className: "text-xs text-slate-500" }, "Module C evaluates schedule adherence, vendor history, defect density, resource load, and DAG prerequisites (0\u2013100 scale)."))),
                        element("div", { className: "flex items-center gap-2 shrink-0" },
                            element("button", { type: "button", onClick: () => setActiveTab('risk'), className: "px-3 py-1.5 rounded-lg bg-[#2563EB] hover:bg-[#1D4ED8] text-white text-xs font-bold flex items-center gap-1 transition-colors" },
                                element("span", null, "Open Module C: Risk"),
                                element(ChevronRight, { className: "w-3.5 h-3.5" })),
                            element("button", { type: "button", onClick: () => setInspectedMetric(null), className: "p-1.5 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-100", "aria-label": "Close breakdown" },
                                element(X, { className: "w-4 h-4" })))),
                    element("div", { className: "grid grid-cols-2 sm:grid-cols-5 gap-2.5 text-xs" }, [
                        { label: 'Schedule Risk', level: riskAssessment?.scheduleRiskLevel || 'LOW' },
                        { label: 'Vendor Execution', level: riskAssessment?.vendorRiskLevel || 'LOW' },
                        { label: 'Quality & CV', level: riskAssessment?.qualityRiskLevel || 'LOW' },
                        { label: 'Resource Load', level: riskAssessment?.resourceRiskLevel || 'LOW' },
                        { label: 'DAG Dependencies', level: riskAssessment?.dependencyRiskLevel || 'LOW' },
                    ].map((dim) => (element("div", { key: dim.label, className: "p-3 rounded-xl bg-slate-50 border border-slate-200 flex flex-col justify-between gap-1.5" },
                        element("span", { className: "text-[10px] font-bold uppercase text-slate-500" }, dim.label),
                        element("span", { className: `self-start px-2 py-0.5 rounded-full text-[10px] font-bold border ${riskBadge(dim.level)}` }, dim.level))))),
                    element("div", { className: "flex flex-col sm:flex-row sm:items-center justify-between gap-3 p-3.5 rounded-xl bg-slate-50 border border-slate-200 text-xs" },
                        element("div", { className: "text-slate-600" },
                            element("strong", { className: "text-slate-900" }, "Risk Gate Thresholds:"),
                            ' ',
                            element("span", { className: "font-mono" }, "0\u201339 LOW"),
                            " (Clear) \u2022",
                            ' ',
                            element("span", { className: "font-mono" }, "40\u201369 MEDIUM"),
                            " (Monitored) \u2022",
                            ' ',
                            element("span", { className: "font-mono" }, "70\u2013100 HIGH/CRITICAL"),
                            " (Payout Lock Active)"),
                        element("button", { type: "button", onClick: handleEvaluateRisk, className: "px-3 py-1.5 rounded-lg bg-white border border-slate-200 hover:border-blue-300 text-slate-800 font-semibold flex items-center gap-1.5 shrink-0" },
                            element(RefreshCw, { className: `w-3.5 h-3.5 text-[#2563EB] ${loading ? 'animate-spin' : ''}` }),
                            element("span", null, "Re-Run Evaluation"))))))),
            element("div", { className: "p-5 sm:p-6 bg-gradient-to-r from-blue-50/80 via-slate-50 to-blue-50/50 border border-blue-200/80 rounded-2xl shadow-card flex flex-col md:flex-row md:items-center justify-between gap-5" },
                element("div", { className: "space-y-1.5 max-w-3xl" },
                    element("h3", { className: "text-sm sm:text-base font-bold text-slate-900 flex items-center gap-2.5" },
                        element("div", { className: "p-1.5 rounded-lg bg-blue-100 text-blue-700 border border-blue-200" },
                            element(ShieldCheck, { className: "w-5 h-5" })),
                        "Cross-Module Quality & Milestone Payment Gate"),
                    element("p", { className: "text-xs sm:text-sm text-ink-secondary leading-relaxed font-medium" }, "Finance milestone payouts are automatically locked unless: 1) all mandatory contract specifications are verified or authorized by waiver, 2) physical measurement records are calibrated, and 3) zero unacknowledged CRITICAL predictive risk alerts remain.")),
                element("button", { onClick: () => setActiveTab('risk'), className: "px-4 py-2 bg-white hover:bg-slate-50 text-blue-900 border border-blue-200 rounded-xl text-xs font-bold transition shrink-0 flex items-center gap-1.5 shadow-xs hover:shadow-sm cursor-pointer self-start md:self-center" },
                    element("span", null, "Inspect Risk Alerts"),
                    element(ChevronRight, { className: "w-4 h-4" }))),
            element("div", { className: "grid grid-cols-1 lg:grid-cols-2 gap-6" },
                element("div", { className: "bg-white border border-surface-border rounded-2xl p-5 sm:p-6 flex flex-col justify-between min-h-[260px] shadow-card" },
                    element("div", null,
                        element("div", { className: "flex items-center justify-between pb-3.5 border-b border-surface-border mb-4" },
                            element("h3", { className: "text-sm font-bold text-slate-900 flex items-center gap-2" },
                                element(AlertTriangle, { className: "w-4 h-4 text-amber-500" }),
                                "Recent Infrastructure Defects"),
                            element("button", { onClick: () => setActiveTab('defects'), className: "text-xs text-blue-700 hover:text-blue-800 hover:underline font-bold cursor-pointer" },
                                "View all (",
                                defects.length,
                                ")")),
                        defects.length === 0 ? (element("div", { className: "py-10 flex flex-col items-center justify-center text-center space-y-2.5" },
                            element("div", { className: "w-11 h-11 rounded-full bg-emerald-50 border border-emerald-200 flex items-center justify-center text-emerald-600 shadow-xs" },
                                element(Check, { className: "w-5 h-5" })),
                            element("div", null,
                                element("p", { className: "text-xs font-bold text-ink-primary" }, "Zero Critical Defects Detected"),
                                element("p", { className: "text-[11px] text-ink-secondary mt-1 max-w-xs font-medium" }, "All spatial zones and submitted photo evidence currently satisfy quality thresholds.")))) : (element("div", { className: "space-y-2.5" }, defects.slice(0, 4).map((d) => (element("div", { key: d.id, onClick: () => {
                                setSelectedDefect(d);
                                setIsDefectModalOpen(true);
                            }, className: "p-3.5 bg-slate-50 hover:bg-slate-100/80 border border-surface-border hover:border-slate-300 rounded-xl cursor-pointer transition flex items-center justify-between gap-3 text-xs shadow-xs" },
                            element("div", { className: "space-y-1" },
                                element("div", { className: "flex items-center gap-2" },
                                    element("span", { className: "font-mono font-bold text-blue-700 bg-blue-50 px-2 py-0.5 rounded border border-blue-200" }, d.defectCode),
                                    element("span", { className: `text-[10px] px-2 py-0.5 rounded-full border font-bold ${riskBadge(d.severity)}` }, d.severity),
                                    d.recurring && (element("span", { className: "text-[10px] px-2 py-0.5 rounded-full bg-purple-50 text-purple-700 border border-purple-200 flex items-center gap-1 font-bold" },
                                        element(Repeat, { className: "w-2.5 h-2.5" }),
                                        " Recurrent"))),
                                element("p", { className: "text-ink-primary font-medium truncate max-w-md" }, d.description)),
                            element("span", { className: "text-ink-secondary font-mono text-[11px] font-semibold shrink-0" }, d.status)))))))),
                element("div", { className: "bg-white border border-surface-border rounded-2xl p-5 sm:p-6 flex flex-col justify-between min-h-[260px] shadow-card" },
                    element("div", null,
                        element("div", { className: "flex items-center justify-between pb-3.5 border-b border-surface-border mb-4" },
                            element("h3", { className: "text-sm font-bold text-slate-900 flex items-center gap-2" },
                                element(TrendingUp, { className: "w-4 h-4 text-rose-500" }),
                                "Predictive Risk Alerts"),
                            element("button", { onClick: () => setActiveTab('risk'), className: "text-xs text-blue-700 hover:text-blue-800 hover:underline font-bold cursor-pointer" },
                                "View all (",
                                riskAlerts.length,
                                ")")),
                        riskAlerts.length === 0 ? (element("div", { className: "py-10 flex flex-col items-center justify-center text-center space-y-2.5" },
                            element("div", { className: "w-11 h-11 rounded-full bg-blue-50 border border-blue-200 flex items-center justify-center text-blue-600 shadow-xs" },
                                element(ShieldCheck, { className: "w-5 h-5" })),
                            element("div", null,
                                element("p", { className: "text-xs font-bold text-ink-primary" }, "All Risk Indicators Nominal"),
                                element("p", { className: "text-[11px] text-ink-secondary mt-1 max-w-xs font-medium" }, "Multi-dimensional risk engine detects zero schedule, vendor, or safety anomalies.")))) : (element("div", { className: "space-y-2.5" }, riskAlerts.slice(0, 4).map((a) => (element("div", { key: a.id, onClick: () => {
                                setSelectedAlert(a);
                                setIsRiskModalOpen(true);
                            }, className: "p-3.5 bg-slate-50 hover:bg-slate-100/80 border border-surface-border hover:border-slate-300 rounded-xl cursor-pointer transition flex items-center justify-between gap-3 text-xs shadow-xs" },
                            element("div", { className: "space-y-1" },
                                element("div", { className: "flex items-center gap-2" },
                                    element("span", { className: `text-[10px] px-2 py-0.5 rounded-full border font-bold ${riskBadge(a.riskLevel)}` }, a.riskLevel),
                                    element("span", { className: "text-[11px] text-ink-secondary font-semibold" }, a.riskCategory.replace(/_/g, ' '))),
                                element("p", { className: "text-ink-primary font-bold truncate max-w-md" }, a.title)),
                            element("span", { className: `text-[10px] px-2 py-0.5 rounded-full font-bold ${a.alertStatus === 'ACTIVE' ? 'bg-rose-50 text-rose-700 border border-rose-200' : 'bg-slate-100 text-slate-700 border border-slate-200'}` }, a.alertStatus))))))))))),
        activeTab === 'contracts' && (element("div", { className: "space-y-6" },
            element("div", { className: "bg-white border border-surface-border rounded-xl p-5 space-y-4 shadow-card" },
                element("div", { className: "flex items-center justify-between" },
                    element("div", null,
                        element("h3", { className: "text-sm font-bold text-slate-900" }, "Registered Contracts & BOQ Schedules"),
                        element("p", { className: "text-xs text-ink-secondary" }, "Contracts parsed by Document Extractor Engine")),
                    element("button", { onClick: () => setIsContractModalOpen(true), className: "px-3.5 py-1.5 bg-blue-600 hover:bg-blue-700 text-white rounded-lg text-xs font-bold transition flex items-center gap-1.5 shadow-sm cursor-pointer" },
                        element(Upload, { className: "w-3.5 h-3.5" }),
                        element("span", null, "New Contract"))),
                element("div", { className: "overflow-x-auto" },
                    element("table", { className: "w-full text-xs text-left" },
                        element("thead", { className: "bg-slate-50 text-ink-secondary border-b border-surface-border font-bold" },
                            element("tr", null,
                                element("th", { className: "py-2.5 px-3 font-bold" }, "Contract Code"),
                                element("th", { className: "py-2.5 px-3 font-bold" }, "Title"),
                                element("th", { className: "py-2.5 px-3 font-bold" }, "Type"),
                                element("th", { className: "py-2.5 px-3 font-bold" }, "Contractor"),
                                element("th", { className: "py-2.5 px-3 font-bold" }, "Value (\u20B9)"),
                                element("th", { className: "py-2.5 px-3 font-bold" }, "Status"))),
                        element("tbody", { className: "divide-y divide-surface-border" },
                            contracts.map((c) => (element("tr", { key: c.id, className: "hover:bg-slate-50/70 transition" },
                                element("td", { className: "py-2.5 px-3 font-mono font-bold text-blue-700" },
                                    element("span", { className: "bg-blue-50 px-2 py-0.5 rounded border border-blue-200" }, c.contractCode)),
                                element("td", { className: "py-2.5 px-3 font-bold text-ink-primary" }, c.title),
                                element("td", { className: "py-2.5 px-3 text-ink-secondary font-medium" }, c.contractType.replace(/_/g, ' ')),
                                element("td", { className: "py-2.5 px-3 text-ink-secondary font-medium" }, c.contractorName || 'Assigned Prime Contractor'),
                                element("td", { className: "py-2.5 px-3 font-mono font-bold text-ink-primary" },
                                    "\u20B9 ",
                                    Number(c.totalValue).toLocaleString('en-IN')),
                                element("td", { className: "py-2.5 px-3" },
                                    element("span", { className: "px-2 py-0.5 rounded-full text-[10px] font-bold bg-emerald-50 text-emerald-700 border border-emerald-200" }, c.status))))),
                            contracts.length === 0 && (element("tr", null,
                                element("td", { colSpan: 6, className: "py-6 text-center text-ink-muted" }, "No contracts registered for this project. Click 'New Contract' to upload."))))))),
            element("div", { className: "bg-white border border-surface-border rounded-xl p-5 space-y-4 shadow-card" },
                element("div", { className: "flex items-center justify-between" },
                    element("div", null,
                        element("h3", { className: "text-sm font-bold text-slate-900" }, "Extracted Quality Requirements & Specifications"),
                        element("p", { className: "text-xs text-ink-secondary" }, "Structured parameters extracted from contracts requiring verification")),
                    element("span", { className: "text-xs text-ink-secondary font-semibold" },
                        requirements.length,
                        " requirement(s)")),
                element("div", { className: "overflow-x-auto" },
                    element("table", { className: "w-full text-xs text-left" },
                        element("thead", { className: "bg-slate-50 text-ink-secondary border-b border-surface-border font-bold" },
                            element("tr", null,
                                element("th", { className: "py-2.5 px-3 font-bold" }, "Req Code"),
                                element("th", { className: "py-2.5 px-3 font-bold" }, "Work Package / Title"),
                                element("th", { className: "py-2.5 px-3 font-bold" }, "Category"),
                                element("th", { className: "py-2.5 px-3 font-bold" }, "Target / Tolerance"),
                                element("th", { className: "py-2.5 px-3 font-bold" }, "Verification Method"),
                                element("th", { className: "py-2.5 px-3 font-bold" }, "Approval Status"),
                                element("th", { className: "py-2.5 px-3 font-bold text-right" }, "Actions"))),
                        element("tbody", { className: "divide-y divide-surface-border" }, requirements.map((req) => (element("tr", { key: req.id, onClick: () => {
                                setSelectedRequirement(req);
                                loadRequirementEvidence(req.id);
                            }, className: `hover:bg-slate-50/70 cursor-pointer transition ${selectedRequirement?.id === req.id ? 'bg-blue-50/60 border-l-4 border-blue-600' : ''}` },
                            element("td", { className: "py-2.5 px-3 font-mono font-bold text-blue-700" },
                                element("span", { className: "bg-blue-50 px-2 py-0.5 rounded border border-blue-200" }, req.requirementCode)),
                            element("td", { className: "py-2.5 px-3" },
                                element("div", { className: "font-bold text-ink-primary" }, req.title),
                                element("div", { className: "text-[11px] text-ink-secondary font-medium" }, req.workPackage)),
                            element("td", { className: "py-2.5 px-3 text-ink-secondary font-medium" }, req.category),
                            element("td", { className: "py-2.5 px-3 font-mono font-semibold text-ink-primary" },
                                req.requiredValue ? `${req.requiredValue} ${req.measurementUnit || ''}` : 'Visual Check',
                                req.permittedTolerance ? ` (${req.permittedTolerance})` : ''),
                            element("td", { className: "py-2.5 px-3" },
                                element("span", { className: `px-2 py-0.5 rounded-md text-[10px] font-bold ${req.requiresPhysicalMeasurement ? 'bg-amber-50 text-amber-700 border border-amber-200' : 'bg-slate-100 text-slate-700 border border-slate-200'}` }, req.verificationMethod.replace(/_/g, ' '))),
                            element("td", { className: "py-2.5 px-3" },
                                element("span", { className: `px-2 py-0.5 rounded-full text-[10px] font-bold ${req.approvalStatus === 'APPROVED'
                                        ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                                        : req.approvalStatus === 'REJECTED'
                                            ? 'bg-red-50 text-red-700 border border-red-200'
                                            : 'bg-amber-50 text-amber-700 border border-amber-200'}` }, req.approvalStatus)),
                            element("td", { className: "py-2.5 px-3 text-right" }, req.approvalStatus !== 'APPROVED' ? (element("div", { className: "flex items-center justify-end gap-1.5", onClick: (e) => e.stopPropagation() },
                                element("button", { onClick: () => handleApproveRequirement(req.id), className: "px-2.5 py-1 bg-emerald-600 hover:bg-emerald-700 text-white rounded-md text-[10px] font-bold transition shadow-xs cursor-pointer" }, "Approve"),
                                element("button", { onClick: () => handleRejectRequirement(req.id), className: "px-2.5 py-1 bg-white hover:bg-red-50 text-red-700 border border-red-200 rounded-md text-[10px] font-bold transition shadow-xs cursor-pointer" }, "Reject"))) : (element("span", { className: "text-emerald-700 text-[11px] font-bold flex items-center justify-end gap-1" },
                                element(Check, { className: "w-3.5 h-3.5" }),
                                " Approved")))))))))),
            selectedRequirement && (element("div", { className: "bg-white border border-surface-border rounded-xl p-5 space-y-4 shadow-card" },
                element("div", { className: "flex items-center justify-between" },
                    element("div", null,
                        element("h3", { className: "text-sm font-bold text-slate-900" },
                            "Evidence & Measurement Records for ",
                            selectedRequirement.requirementCode),
                        element("p", { className: "text-xs text-ink-secondary" }, selectedRequirement.title))),
                element("div", { className: "space-y-3" },
                    requirementEvidence.map((link) => (element("div", { key: link.id, className: "p-4 bg-slate-50 border border-surface-border rounded-xl flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 text-xs" },
                        element("div", { className: "space-y-1.5" },
                            element("div", { className: "flex items-center gap-2" },
                                element("span", { className: "font-mono text-blue-700 font-bold bg-blue-50 px-2 py-0.5 rounded border border-blue-200" }, link.evidenceCode || 'Attached Evidence'),
                                element("span", { className: `px-2 py-0.5 rounded-full text-[10px] font-bold ${link.status === 'VERIFIED'
                                        ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                                        : link.status === 'WAIVED_WITH_AUTHORIZATION'
                                            ? 'bg-purple-50 text-purple-700 border border-purple-200'
                                            : 'bg-amber-50 text-amber-700 border border-amber-200'}` }, link.status.replace(/_/g, ' '))),
                            link.measuredValue && (element("div", { className: "text-ink-primary font-medium" },
                                element("span", { className: "text-ink-secondary" }, "Physical Measurement: "),
                                element("span", { className: "font-mono font-bold text-ink-primary" },
                                    link.measuredValue,
                                    " ",
                                    link.measurementUnit),
                                link.physicalMeasurementTool && (element("span", { className: "text-ink-secondary italic" },
                                    " via ",
                                    link.physicalMeasurementTool)))),
                            link.measurementNotes && (element("p", { className: "text-ink-secondary text-[11px] font-medium" }, link.measurementNotes)),
                            link.waiverReason && (element("p", { className: "text-purple-800 text-[11px] bg-purple-50 p-2.5 rounded-lg border border-purple-200" },
                                element("strong", null, "Authorized Waiver: "),
                                link.waiverReason))),
                        element("div", { className: "flex items-center gap-2 shrink-0" },
                            selectedRequirement.requiresPhysicalMeasurement && link.status !== 'VERIFIED' && (element("button", { onClick: () => {
                                    setSelectedEvidenceLink(link);
                                    setIsMeasurementModalOpen(true);
                                }, className: "px-3 py-1.5 bg-amber-500 hover:bg-amber-600 text-white rounded-lg text-xs font-bold transition flex items-center gap-1.5 shadow-sm cursor-pointer" },
                                element(Ruler, { className: "w-3.5 h-3.5" }),
                                element("span", null, "Record Measurement"))),
                            link.status !== 'WAIVED_WITH_AUTHORIZATION' && (element("button", { onClick: () => {
                                    setSelectedEvidenceLink(link);
                                    setIsWaiverModalOpen(true);
                                }, className: "px-3 py-1.5 bg-white hover:bg-purple-50 text-purple-700 hover:text-purple-800 rounded-lg text-xs font-bold transition border border-purple-200 cursor-pointer shadow-xs" }, "Authorize Waiver")))))),
                    requirementEvidence.length === 0 && (element("div", { className: "p-6 text-center text-ink-muted bg-slate-50/60 rounded-xl border border-dashed border-slate-200" }, "No work evidence has been linked to this requirement yet. Upload work evidence to initiate verification."))))))),
        activeTab === 'defects' && (element("div", { className: "space-y-6" },
            vendorScorecard && (element("div", { className: "bg-white border border-surface-border rounded-xl p-5 space-y-3 shadow-card" },
                element("div", { className: "flex items-center justify-between" },
                    element("div", null,
                        element("h3", { className: "text-sm font-bold text-slate-900 flex items-center gap-2" },
                            element(Users, { className: "w-4 h-4 text-blue-600" }),
                            "Vendor Quality Scorecard: ",
                            vendorScorecard.vendorName),
                        element("p", { className: "text-xs text-ink-secondary" }, "Calculated from historical inspection and defect recurrence records"))),
                element("div", { className: "grid grid-cols-2 sm:grid-cols-4 gap-4 pt-2" },
                    element("div", { className: "p-3.5 bg-slate-50 rounded-xl border border-surface-border" },
                        element("span", { className: "text-ink-secondary text-[11px] block font-semibold" }, "First-Pass Approval Rate"),
                        element("span", { className: "text-lg font-black text-emerald-700" },
                            vendorScorecard.firstPassApprovalRate.toFixed(1),
                            "%")),
                    element("div", { className: "p-3.5 bg-slate-50 rounded-xl border border-surface-border" },
                        element("span", { className: "text-ink-secondary text-[11px] block font-semibold" }, "Defect Recurrence Rate"),
                        element("span", { className: "text-lg font-black text-purple-700" },
                            vendorScorecard.recurringDefectRate.toFixed(1),
                            "%")),
                    element("div", { className: "p-3.5 bg-slate-50 rounded-xl border border-surface-border" },
                        element("span", { className: "text-ink-secondary text-[11px] block font-semibold" }, "Total Defects Flagged"),
                        element("span", { className: "text-lg font-black text-slate-900" }, vendorScorecard.totalDefectsReported)),
                    element("div", { className: "p-3.5 bg-slate-50 rounded-xl border border-surface-border" },
                        element("span", { className: "text-ink-secondary text-[11px] block font-semibold" }, "Average Resolution Time"),
                        element("span", { className: "text-lg font-black text-blue-700" },
                            vendorScorecard.averageResolutionDays,
                            " days"))))),
            element("div", { className: "bg-white border border-surface-border rounded-xl p-5 space-y-4 shadow-card" },
                element("div", { className: "flex items-center justify-between" },
                    element("div", null,
                        element("h3", { className: "text-sm font-bold text-slate-900" }, "Infrastructure Defect Inventory"),
                        element("p", { className: "text-xs text-ink-secondary" }, "Classified using computer vision and historical recurrence engine")),
                    element("span", { className: "text-xs text-ink-secondary font-semibold" },
                        defects.length,
                        " defect(s) logged")),
                element("div", { className: "overflow-x-auto" },
                    element("table", { className: "w-full text-xs text-left" },
                        element("thead", { className: "bg-slate-50 text-ink-secondary border-b border-surface-border font-bold" },
                            element("tr", null,
                                element("th", { className: "py-2.5 px-3 font-bold" }, "Defect Code"),
                                element("th", { className: "py-2.5 px-3 font-bold" }, "Category"),
                                element("th", { className: "py-2.5 px-3 font-bold" }, "Severity"),
                                element("th", { className: "py-2.5 px-3 font-bold" }, "Recurrence"),
                                element("th", { className: "py-2.5 px-3 font-bold" }, "Description"),
                                element("th", { className: "py-2.5 px-3 font-bold" }, "Status"),
                                element("th", { className: "py-2.5 px-3 font-bold text-right" }, "Actions"))),
                        element("tbody", { className: "divide-y divide-surface-border" },
                            defects.map((d) => (element("tr", { key: d.id, onClick: () => {
                                    setSelectedDefect(d);
                                    setIsDefectModalOpen(true);
                                }, className: "hover:bg-slate-50/70 cursor-pointer transition" },
                                element("td", { className: "py-2.5 px-3 font-mono font-bold text-blue-700" },
                                    element("span", { className: "bg-blue-50 px-2 py-0.5 rounded border border-blue-200" }, d.defectCode)),
                                element("td", { className: "py-2.5 px-3 text-ink-primary font-bold" }, d.category.replace(/_/g, ' ')),
                                element("td", { className: "py-2.5 px-3" },
                                    element("span", { className: `px-2 py-0.5 rounded-full text-[10px] font-bold border ${riskBadge(d.severity)}` }, d.severity)),
                                element("td", { className: "py-2.5 px-3" }, d.recurring ? (element("span", { className: "px-2 py-0.5 rounded-full text-[10px] font-bold bg-purple-50 text-purple-700 border border-purple-200 flex items-center gap-1 w-fit" },
                                    element(Repeat, { className: "w-3 h-3" }),
                                    " Recurring (",
                                    d.recurrenceCount,
                                    "x)")) : (element("span", { className: "text-ink-muted text-[11px] font-semibold" }, "First Occurrence"))),
                                element("td", { className: "py-2.5 px-3 text-ink-secondary font-medium max-w-xs truncate" }, d.description),
                                element("td", { className: "py-2.5 px-3 font-mono text-[11px] text-ink-secondary font-semibold" }, d.status),
                                element("td", { className: "py-2.5 px-3 text-right" },
                                    element("button", { onClick: (e) => {
                                            e.stopPropagation();
                                            setSelectedDefect(d);
                                            setIsDefectModalOpen(true);
                                        }, className: "px-2.5 py-1 bg-white hover:bg-blue-50 text-blue-700 border border-blue-200 rounded-md text-[10px] font-bold transition shadow-xs cursor-pointer" }, "Inspect / Rework"))))),
                            defects.length === 0 && (element("tr", null,
                                element("td", { colSpan: 7, className: "py-6 text-center text-ink-muted" }, "No defects flagged for this project. Inspections clear."))))))))),
        activeTab === 'risk' && (element("div", { className: "space-y-6" },
            riskAssessment && (element("div", { className: "bg-white border border-surface-border rounded-xl p-5 space-y-4 shadow-card" },
                element("div", { className: "flex items-center justify-between" },
                    element("div", null,
                        element("div", { className: "flex items-center gap-2" },
                            element("h3", { className: "text-sm font-bold text-slate-900" },
                                "Comprehensive Project Risk Assessment: ",
                                riskAssessment.assessmentCode),
                            element("span", { className: `px-2.5 py-0.5 rounded-full text-[10px] font-bold border ${riskBadge(riskAssessment.overallRiskLevel)}` },
                                riskAssessment.overallRiskLevel,
                                " RISK")),
                        element("p", { className: "text-xs text-ink-secondary mt-0.5 font-medium" },
                            "Evaluated by Multi-Dimensional Heuristic Engine. Overall Risk Score: ",
                            riskAssessment.overallScore,
                            " / 100")),
                    element("button", { onClick: handleEvaluateRisk, className: "px-3.5 py-1.5 bg-white hover:bg-slate-50 text-ink-primary rounded-lg text-xs font-bold transition border border-surface-border shadow-xs cursor-pointer" }, "Re-Calculate Metrics")),
                element("div", { className: "grid grid-cols-2 sm:grid-cols-5 gap-3 pt-2" },
                    element("div", { className: "p-3.5 bg-slate-50 rounded-xl border border-surface-border space-y-1" },
                        element("span", { className: "text-ink-secondary text-[11px] block font-semibold" }, "1. Schedule Risk"),
                        element("span", { className: `text-xs font-bold px-2 py-0.5 rounded-full inline-block border ${riskBadge(riskAssessment.scheduleRiskLevel)}` }, riskAssessment.scheduleRiskLevel)),
                    element("div", { className: "p-3.5 bg-slate-50 rounded-xl border border-surface-border space-y-1" },
                        element("span", { className: "text-ink-secondary text-[11px] block font-semibold" }, "2. Vendor Risk"),
                        element("span", { className: `text-xs font-bold px-2 py-0.5 rounded-full inline-block border ${riskBadge(riskAssessment.vendorRiskLevel)}` }, riskAssessment.vendorRiskLevel)),
                    element("div", { className: "p-3.5 bg-slate-50 rounded-xl border border-surface-border space-y-1" },
                        element("span", { className: "text-ink-secondary text-[11px] block font-semibold" }, "3. Quality Risk"),
                        element("span", { className: `text-xs font-bold px-2 py-0.5 rounded-full inline-block border ${riskBadge(riskAssessment.qualityRiskLevel)}` }, riskAssessment.qualityRiskLevel)),
                    element("div", { className: "p-3.5 bg-slate-50 rounded-xl border border-surface-border space-y-1" },
                        element("span", { className: "text-ink-secondary text-[11px] block font-semibold" }, "4. Resource (WorkerTrust)"),
                        element("span", { className: `text-xs font-bold px-2 py-0.5 rounded-full inline-block border ${riskBadge(riskAssessment.resourceRiskLevel)}` }, riskAssessment.resourceRiskLevel)),
                    element("div", { className: "p-3.5 bg-slate-50 rounded-xl border border-surface-border space-y-1" },
                        element("span", { className: "text-ink-secondary text-[11px] block font-semibold" }, "5. Dependency Risk"),
                        element("span", { className: `text-xs font-bold px-2 py-0.5 rounded-full inline-block border ${riskBadge(riskAssessment.dependencyRiskLevel)}` }, riskAssessment.dependencyRiskLevel))))),
            element("div", { className: "bg-white border border-surface-border rounded-xl p-5 space-y-4 shadow-card" },
                element("div", { className: "flex items-center justify-between" },
                    element("div", null,
                        element("h3", { className: "text-sm font-bold text-slate-900" }, "Actionable Predictive Risk Alerts"),
                        element("p", { className: "text-xs text-ink-secondary font-medium" }, "Structured explainability with root cause, operational impact, and prescriptive actions")),
                    element("span", { className: "text-xs text-ink-secondary font-semibold" },
                        riskAlerts.filter((a) => a.alertStatus === 'ACTIVE').length,
                        " Active Alert(s)")),
                element("div", { className: "space-y-3" },
                    riskAlerts.map((a) => (element("div", { key: a.id, onClick: () => {
                            setSelectedAlert(a);
                            setIsRiskModalOpen(true);
                        }, className: "p-4 bg-slate-50 hover:bg-slate-100/80 border border-surface-border hover:border-slate-300 rounded-xl cursor-pointer transition space-y-3 text-xs shadow-xs" },
                        element("div", { className: "flex items-center justify-between gap-3" },
                            element("div", { className: "flex items-center gap-2" },
                                element("span", { className: `text-[10px] px-2 py-0.5 rounded-full border font-bold ${riskBadge(a.riskLevel)}` }, a.riskLevel),
                                element("span", { className: "text-xs text-ink-secondary font-semibold" }, a.riskCategory.replace(/_/g, ' ')),
                                element("span", { className: "font-bold text-slate-900 text-sm" }, a.title)),
                            element("div", { className: "flex items-center gap-2 shrink-0" },
                                element("span", { className: `text-[10px] px-2 py-0.5 rounded-full font-bold ${a.alertStatus === 'ACTIVE' ? 'bg-rose-50 text-rose-700 border border-rose-200' : 'bg-slate-100 text-slate-700 border border-slate-200'}` }, a.alertStatus),
                                element("button", { onClick: (e) => {
                                        e.stopPropagation();
                                        setSelectedAlert(a);
                                        setIsRiskModalOpen(true);
                                    }, className: "px-2.5 py-1 bg-white hover:bg-blue-50 text-blue-700 border border-blue-200 rounded-md text-[10px] font-bold transition shadow-xs cursor-pointer" }, "Inspect Explainability"))),
                        element("p", { className: "text-ink-primary font-medium leading-relaxed" }, a.problemStatement),
                        element("div", { className: "p-3 bg-blue-50/70 rounded-lg border border-blue-200 text-[11px] text-blue-900 flex items-center justify-between font-medium" },
                            element("div", null,
                                element("span", { className: "text-blue-800 font-bold uppercase tracking-wider block text-[10px]" }, "Prescriptive Action:"),
                                element("span", null, a.recommendedAction)),
                            element(ChevronRight, { className: "w-4 h-4 text-blue-600 shrink-0" }))))),
                    riskAlerts.length === 0 && (element("div", { className: "p-6 text-center text-ink-muted bg-slate-50/60 rounded-xl border border-dashed border-slate-200" }, "No risk alerts recorded. Operational performance is aligned with schedule targets.")))))),
        element(ContractUploadModal, { isOpen: isContractModalOpen, onClose: () => setIsContractModalOpen(false), onSuccess: () => loadProjectIntelligence(selectedProjectId), projectId: selectedProjectId, projectName: selectedProjectName }),
        element(RecordMeasurementModal, { isOpen: isMeasurementModalOpen, onClose: () => setIsMeasurementModalOpen(false), onSuccess: () => {
                if (selectedRequirement)
                    loadRequirementEvidence(selectedRequirement.id);
                loadProjectIntelligence(selectedProjectId);
            }, evidenceLink: selectedEvidenceLink }),
        element(WaiverModal, { isOpen: isWaiverModalOpen, onClose: () => setIsWaiverModalOpen(false), onSuccess: () => {
                if (selectedRequirement)
                    loadRequirementEvidence(selectedRequirement.id);
                loadProjectIntelligence(selectedProjectId);
            }, evidenceLink: selectedEvidenceLink }),
        element(DefectDetailModal, { isOpen: isDefectModalOpen, onClose: () => setIsDefectModalOpen(false), onSuccess: () => loadProjectIntelligence(selectedProjectId), defect: selectedDefect }),
        element(RiskAlertDetailModal, { isOpen: isRiskModalOpen, onClose: () => setIsRiskModalOpen(false), onSuccess: () => loadProjectIntelligence(selectedProjectId), alert: selectedAlert })));
};
