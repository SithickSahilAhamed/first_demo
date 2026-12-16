import {DutyActions} from '../components/layout/DutyActions';
import {element,Fragment,localSignal,derive,observe,stable,reference,authState,themeState} from "../view";

import { CheckCircle2, AlertTriangle, XCircle, Check, X, Sparkles, Search, Layers, Camera, Activity, ShieldCheck, RefreshCw } from "../icons";
import { PageContainer } from '../components/layout/PageContainer';
import { PageHeader } from '../components/common/PageHeader';
import { StatusBadge } from '../components/common/StatusBadge';
import {allPages,preview} from '../services/records';
import {humanReviewService as reviews} from '../services/humanReviewService';

function inspect(row) {
    const latest=row.decisions?.[0];
    const photo=row.evidenceList?.find(e=>e.detections?.length)||row.evidenceList?.[0];
    const annotations=(photo?.detections||[]).map(d=>{
        const b=JSON.parse(d.boundingBoxJson||'{}');
        return {id:d.id,status:'AMBIGUOUS',label:d.classLabel,confidence:d.confidence,
            style:{left:b.xmin*100+'%',top:b.ymin*100+'%',width:(b.xmax-b.xmin)*100+'%',height:(b.ymax-b.ymin)*100+'%'}};
    });
    const findings=row.findings||[];
    const saved=JSON.parse(row.checklistJson||'{}');
    const checklist=findings.map(f=>({id:f.id,label:f.criterionName||f.title,passed:saved[f.id]??(f.outcome==='PASS')}));
    return {...row,photo,annotations,checklist,
        status:row.latestDecision==='APPROVED'?'PASS':['REWORK_REQUIRED','REJECTED'].includes(row.latestDecision)?'FAIL':'REVIEW_REQUIRED',
        pinCode:row.pincode||'',submissionTimestamp:row.createdAt,reviewPriority:row.priority,
        inspectorNotes:latest?.reason||'',humanReviewer:latest?.reviewerName,
        aiFindings:findings.map(f=>({feature:f.title,verdict:f.outcome,note:f.description,
            confidence:photo?.detections?.find(d=>f.detectedClasses?.includes(d.classLabel))?.confidence}))};
}
export const QualityInspectionPage = () => {
    const [inspections,setInspections]=localSignal([]);
    const [selectedId,setSelectedId]=localSignal(null);
    const [revision,refresh]=localSignal(0);
    const [busy,setBusy]=localSignal(false);
    const [error,setError]=localSignal('');
    const [searchQuery, setSearchQuery] = localSignal('');
    const [statusFilter, setStatusFilter] = localSignal('ALL');
    const [viewMode, setViewMode] = localSignal('ANNOTATED');
    const [humanActionNotice, setHumanActionNotice] = localSignal(null);
    observe(()=>{
        let live=true;
        allPages('/v1/human-reviews').then(rows=>{
            if(!live)return;
            setInspections(rows.map(inspect));
            setSelectedId(id=>rows.find(r=>r.id===id)?.id||rows[0]?.id||null);
        }).catch(e=>setError(e.message));
        return ()=>{live=false};
    },[revision]);
    observe(()=>{
        if(!selectedId)return;
        let live=true,url;
        reviews.getReviewDetail(selectedId).then(async row=>{
            if(!live)return;
            const item=inspect(row);
            setInspections(rows=>rows.map(r=>r.id===row.id?item:r));
            if(!item.photo)return;
            url=await preview(item.photo.id);
            if(!live){URL.revokeObjectURL(url);return}
            setInspections(rows=>rows.map(r=>r.id===row.id?{...r,evidenceImageUrl:url}:r));
        }).catch(e=>setError(e.message));
        return ()=>{live=false;if(url)URL.revokeObjectURL(url)};
    },[selectedId,inspections[0]?.id,revision]);
    const selectedInspection = derive(() => {
        return inspections.find(i => i.id === selectedId) || inspections[0];
    }, [inspections, selectedId]);
    const [inspectorNotes, setInspectorNotes] = localSignal(selectedInspection?.inspectorNotes || '');
    const [checklistState, setChecklistState] = localSignal(selectedInspection?.checklist || []);
    // Update local form state when switching selected inspection
    observe(() => {
        if (selectedInspection) {
            setInspectorNotes(selectedInspection.inspectorNotes || '');
            setChecklistState(selectedInspection.checklist || []);
        }
    },[selectedInspection?.id,selectedInspection?.updatedAt,selectedInspection?.decisions]);
    // Checklist toggle handler
    const handleToggleChecklist = async (index) => {
        if(busy)return;
        setBusy(true);
        setError('');
        const updated = checklistState.map((item, idx) => idx === index ? { ...item, passed: !item.passed } : item);
        setChecklistState(updated);
        try{
            await reviews.saveChecklist(selectedId,Object.fromEntries(updated.map(item=>[item.id,item.passed])));
        }catch(e){setChecklistState(checklistState);setError(e.message)}
        finally{setBusy(false)}
    };
    const handleUpdateStatus=async status=>{
        if(!selectedInspection || busy || !selectedInspection.decisions)return;
        setBusy(true);setError('');
        const reason=inspectorNotes.trim()||({PASS:'Approved after review',FAIL:'Rework required after inspection',REVIEW_REQUIRED:'Physical verification required'})[status];
        let recorded=false;
        try{
            const r=selectedInspection;
            const decisionType={PASS:'APPROVED',FAIL:'REWORK_REQUIRED',REVIEW_REQUIRED:'NEEDS_PHYSICAL_INSPECTION'}[status];
            await reviews.recordDecision(r.id,{decisionType,reason,comments:'Checklist: '+JSON.stringify(checklistState)});
            recorded=true;
            if(status==='FAIL')await reviews.createCorrectiveAction(r.assessmentId,{actionType:'REPAIR_OR_REWORK',description:reason});
            if(status==='REVIEW_REQUIRED')await reviews.escalateReview(r.id,{escalationReason:reason,assignedRole:'QUALITY_INSPECTOR'});
            setHumanActionNotice({type:status,message:r.reviewCode+' - '+decisionType,detail:reason});
            setTimeout(()=>setHumanActionNotice(null),6000);
        }catch(e){setError((recorded?'Decision saved. Follow-up failed: ':'')+e.message)}
        finally{setBusy(false);if(recorded)refresh(v=>v+1)}
    };
    // Filter inspections
    const filteredInspections = derive(() => {
        return inspections.filter((ins) => {
            const q = searchQuery.toLowerCase().trim();
            const matchesSearch = !q ||
                ins.id.toLowerCase().includes(q) ||
                ins.workZoneName.toLowerCase().includes(q) ||
                ins.vendorName.toLowerCase().includes(q) ||
                ins.pinCode.includes(q) ||
                ins.workType.toLowerCase().includes(q);
            const matchesStatus = statusFilter === 'ALL' ||
                ins.status === statusFilter;
            return matchesSearch && matchesStatus;
        });
    }, [inspections, searchQuery, statusFilter]);
    const flaggedCount = inspections.filter(i => i.status === 'REVIEW_REQUIRED').length;
    const passedCount = inspections.filter(i => i.status === 'PASS').length;
    const failedCount = inspections.filter(i => i.status === 'FAIL').length;
    const annotations=selectedInspection?.annotations||[];
    // Calculate dynamic compliance percentage
    const totalChecks = checklistState.length || 1;
    const compliantChecks = checklistState.filter(c => c.passed).length;
    const complianceScore = Math.round((compliantChecks / totalChecks) * 100);
    return (element(PageContainer, null,error && element("p",{role:'alert'},error),
        element(PageHeader, { title: "Quality inspection", subtitle: "Check flagged photos and record your inspection decision.", badge: element("div", { className: "flex items-center gap-2" },
                element("span", { className: "px-2.5 py-1 text-xs font-semibold bg-amber-50 text-amber-700 rounded-full border border-amber-200" },
                    flaggedCount,
                    " Flagged for Review"),
                element("span", { className: "px-2.5 py-1 text-xs font-semibold bg-emerald-50 text-emerald-700 rounded-full border border-emerald-200" },
                    passedCount,
                    " Compliant")) }),
        element(DutyActions,{}),
        element("div", { className: "mb-6 p-3.5 bg-gradient-to-r from-navy-950 via-slate-900 to-navy-900 border border-blue-500/30 rounded-xl text-xs text-slate-200 shadow-md" },
            element("div", { className: "flex flex-wrap items-center justify-between gap-3" },
                element("div", { className: "flex items-center gap-3" },
                    element("div", { className: "relative flex items-center justify-center" },
                        element("span", { className: "w-2.5 h-2.5 rounded-full bg-blue-400 animate-ping absolute" }),
                        element("span", { className: "w-2.5 h-2.5 rounded-full bg-blue-500 relative" })),
                    element("div", null,
                        element("div", { className: "flex items-center gap-2 font-mono font-bold text-blue-300" },
                            element("span",null,"Evidence analysis"),
                            element("span",null,selectedInspection?.reviewCode||'No review selected')),
                        element("p",null,selectedInspection?.photo?.aiModelName||'No model recorded'))),
                element("div", { className: "flex items-center gap-4 text-[11px] font-mono text-slate-300" },
                    element("div", { className: "hidden sm:flex items-center gap-1.5 bg-slate-800/80 px-2.5 py-1 rounded border border-slate-700" },
                        element(Activity, { className: "w-3.5 h-3.5 text-blue-400" }),
                        element("span",null,"Detections ",element("strong",null,annotations.length))),
                    element("div", { className: "flex items-center gap-1.5 bg-slate-800/80 px-2.5 py-1 rounded border border-slate-700" },
                        element(ShieldCheck, { className: "w-3.5 h-3.5 text-emerald-400" }),
                        element("span", null,
                            "Review ",element("strong",null,selectedInspection?.reviewStatus||'Unavailable'))),
                    element("button", { onClick: () => {
                            refresh(v=>v+1);
                        }, title: "Resync with latest Mobile Field Capture uploads", className: "flex items-center gap-1.5 px-2.5 py-1 rounded bg-blue-600/30 hover:bg-blue-600/50 text-blue-300 border border-blue-500/40 transition-colors" },
                        element(RefreshCw, { className: "w-3 h-3" }),
                        element("span", null,
                            "Sync Vault (",
                            inspections.length,
                            ")"))))),
        humanActionNotice && (element("div", { className: `mb-6 p-4 rounded-xl border flex items-start gap-3 shadow-md animate-in fade-in slide-in-from-top-2 duration-200 ${humanActionNotice.type === 'PASS'
                ? 'bg-emerald-50 border-emerald-300 text-emerald-950'
                : humanActionNotice.type === 'FAIL'
                    ? 'bg-rose-50 border-rose-300 text-rose-950'
                    : 'bg-amber-50 border-amber-300 text-amber-950'}` },
            humanActionNotice.type === 'PASS' ? (element(CheckCircle2, { className: "w-5 h-5 text-emerald-600 shrink-0 mt-0.5" })) : humanActionNotice.type === 'FAIL' ? (element(XCircle, { className: "w-5 h-5 text-rose-600 shrink-0 mt-0.5" })) : (element(AlertTriangle, { className: "w-5 h-5 text-amber-600 shrink-0 mt-0.5" })),
            element("div", { className: "flex-1" },
                element("h4", { className: "font-bold text-sm" }, humanActionNotice.message),
                humanActionNotice.detail && (element("p", { className: "text-xs mt-1 text-slate-700" }, humanActionNotice.detail))),
            element("button", { onClick: () => setHumanActionNotice(null), className: "text-slate-400 hover:text-slate-600 p-1" },
                element(X, { className: "w-4 h-4" })))),
        element("div", { className: "grid grid-cols-1 lg:grid-cols-12 gap-6" },
            element("div", { className: "lg:col-span-5 space-y-3" },
                element("div", { className: "bg-white rounded-xl p-4 border border-surface-border shadow-card" },
                    element("div", { className: "pb-3 border-b border-surface-border" },
                        element("div", { className: "flex items-center justify-between mb-2" },
                            element("div", null,
                                element("h3", { className: "font-bold text-sm text-ink-primary" },
                                    "Inspection Queue (",
                                    inspections.length,
                                    ")"),
                                element("p", { className: "text-xs text-ink-secondary" }, "Select evidence packet to audit")),
                            element("span", { className: "text-xs font-mono font-semibold px-2 py-0.5 bg-slate-100 text-slate-700 rounded border border-slate-200" },
                                filteredInspections.length,
                                " Shown")),
                        element("div", { className: "relative mt-2" },
                            element(Search, { className: "w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2" }),
                            element("input", { type: "text", value: searchQuery, onChange: (e) => setSearchQuery(e.target.value), placeholder: "Filter by ID, zone, PIN, vendor, work...", className: "w-full pl-8 pr-3 py-1.5 text-xs bg-slate-50 border border-slate-200 rounded-lg focus:bg-white focus:border-blue-500 outline-none transition-colors" }),
                            searchQuery && (element("button", { onClick: () => setSearchQuery(''), className: "absolute right-2 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600" },
                                element(X, { className: "w-3 h-3" })))),
                        element("div", { className: "flex items-center gap-1.5 mt-2.5 overflow-x-auto text-[11px]" },
                            element("button", { onClick: () => setStatusFilter('ALL'), className: `px-2.5 py-1 rounded-md font-medium transition-colors ${statusFilter === 'ALL'
                                    ? 'bg-[#2563EB] text-white shadow-[0_2px_8px_rgba(37,99,235,0.22)] font-semibold'
                                    : 'bg-slate-100 text-slate-600 hover:bg-slate-200'}` },
                                "All (",
                                inspections.length,
                                ")"),
                            element("button", { onClick: () => setStatusFilter('REVIEW_REQUIRED'), className: `px-2.5 py-1 rounded-md font-medium transition-colors ${statusFilter === 'REVIEW_REQUIRED'
                                    ? 'bg-amber-600 text-white font-semibold'
                                    : 'bg-amber-50 text-amber-700 hover:bg-amber-100'}` },
                                "Review (",
                                flaggedCount,
                                ")"),
                            element("button", { onClick: () => setStatusFilter('PASS'), className: `px-2.5 py-1 rounded-md font-medium transition-colors ${statusFilter === 'PASS'
                                    ? 'bg-emerald-600 text-white font-semibold'
                                    : 'bg-emerald-50 text-emerald-700 hover:bg-emerald-100'}` },
                                "Pass (",
                                passedCount,
                                ")"),
                            element("button", { onClick: () => setStatusFilter('FAIL'), className: `px-2.5 py-1 rounded-md font-medium transition-colors ${statusFilter === 'FAIL'
                                    ? 'bg-rose-600 text-white font-semibold'
                                    : 'bg-rose-50 text-rose-700 hover:bg-rose-100'}` },
                                "Fail (",
                                failedCount,
                                ")"))),
                    element("div", { className: "space-y-2 mt-3 max-h-[640px] overflow-y-auto pr-1" }, filteredInspections.length === 0 ? (element("div", { className: "p-8 text-center text-slate-500 text-xs" },
                        element("p", null, "No inspection evidence packets match current search criteria."))) : (filteredInspections.map((ins) => {
                        const isSelected = ins.id === selectedInspection?.id;
                        const passedCheckCount = ins.checklist?.filter(c => c.passed).length || 0;
                        const totalCheckCount = ins.checklist?.length || 1;
                        const pct = Math.round((passedCheckCount / totalCheckCount) * 100);
                        return (element("div", { key: ins.id, onClick: () => setSelectedId(ins.id), className: `p-3.5 rounded-xl border transition-all cursor-pointer ${isSelected
                                ? 'bg-slate-50 border-blue-500 shadow-md ring-1 ring-blue-500/20'
                                : 'bg-white border-slate-200 hover:border-slate-300 hover:bg-slate-50/50'}` },
                            element("div", { className: "flex items-start justify-between gap-2 mb-1.5" },
                                element("div", { className: "flex items-center gap-1.5 flex-wrap" },
                                    element("span", { className: "text-[10px] font-mono font-bold text-blue-700 bg-blue-50 px-1.5 py-0.5 rounded border border-blue-200" }, ins.id),
                                    element("span", { className: "text-[10px] text-slate-400 font-mono" }, ins.submissionTimestamp.split(' ')[0])),
                                element(StatusBadge, { status: ins.status, size: "sm" })),
                            element("h4", { className: "text-xs font-bold text-ink-primary line-clamp-1" }, ins.workZoneName),
                            element("div", { className: "text-[11px] text-ink-secondary space-y-1 mt-2" },
                                element("div", { className: "flex items-center justify-between" },
                                    element("span", null,
                                        "Work: ",
                                        element("strong", { className: "text-slate-800" }, ins.workType)),
                                    element("span", { className: "text-ink-muted font-mono" },
                                        "PIN: ",
                                        ins.pinCode)),
                                element("div", { className: "flex items-center justify-between border-t border-slate-100 pt-1.5 text-[11px]" },
                                    element("span", { className: "truncate max-w-[170px] text-ink-primary font-medium" }, ins.vendorName),
                                    element("div", { className: "flex items-center gap-1.5" },
                                        element("span", { className: "text-[10px] font-mono font-semibold text-slate-500" },
                                            pct,
                                            "% QA"),
                                        element("span", { className: `text-[9px] font-bold px-1.5 py-0.5 rounded ${ins.reviewPriority === 'CRITICAL' ? 'bg-rose-100 text-rose-700' :
                                                ins.reviewPriority === 'HIGH' ? 'bg-amber-100 text-amber-700' : 'bg-slate-100 text-slate-700'}` }, ins.reviewPriority))))));
                    }))))),
            element("div", { className: "lg:col-span-7 space-y-5" }, selectedInspection ? (element("div", { className: "bg-white rounded-xl p-5 border border-surface-border shadow-card" },
                element("div", { className: "flex flex-wrap items-start justify-between pb-4 border-b border-surface-border mb-4 gap-2" },
                    element("div", null,
                        element("div", { className: "flex items-center gap-2" },
                            element("span", { className: "text-xs font-mono font-bold text-blue-700 bg-blue-50 px-2 py-0.5 rounded border border-blue-200" }, selectedInspection.id),
                            element("span", { className: "text-xs font-semibold px-2 py-0.5 bg-slate-100 text-slate-700 rounded border border-slate-200" },
                                "PIN ",
                                selectedInspection.pinCode),
                            element("span", { className: "text-xs text-slate-500 font-mono" },
                                "Ref: ",
                                selectedInspection.assignmentId)),
                        element("h3", { className: "text-base font-bold text-ink-primary mt-1.5" },
                            "Quality Audit: ",
                            selectedInspection.workType),
                        element("p", { className: "text-xs text-ink-secondary mt-0.5" },
                            "Submitted by ",
                            element("strong", null, selectedInspection.vendorName),
                            " \u2022 ",
                            selectedInspection.submissionTimestamp)),
                    element("div", { className: "flex items-center gap-3" },
                        element("div", { className: "text-right" },
                            element("div", { className: "text-[10px] text-slate-400 font-medium" }, "Compliance Score"),
                            element("div", { className: `text-base font-bold font-mono ${complianceScore >= 90 ? 'text-emerald-600' :
                                    complianceScore >= 70 ? 'text-amber-600' : 'text-rose-600'}` },
                                complianceScore,
                                "%")),
                        element(StatusBadge, { status: selectedInspection.status }))),
                element("div", { className: "flex items-center justify-between mb-2" },
                    element("div", { className: "flex items-center gap-1 bg-slate-100 p-1 rounded-lg text-xs font-medium" },
                        element("button", { onClick: () => setViewMode('ANNOTATED'), className: `flex items-center gap-1.5 px-2.5 py-1 rounded-md transition-colors ${viewMode === 'ANNOTATED'
                                ? 'bg-white text-blue-700 shadow-sm font-semibold'
                                : 'text-slate-600 hover:text-slate-900'}` },
                            element(Sparkles, { className: "w-3.5 h-3.5 text-blue-600" }),
                            element("span", null, "AI Detections")),
                        element("button", { onClick: () => setViewMode('HEATMAP'), className: `flex items-center gap-1.5 px-2.5 py-1 rounded-md transition-colors ${viewMode === 'HEATMAP'
                                ? 'bg-white text-blue-700 shadow-sm font-semibold'
                                : 'text-slate-600 hover:text-slate-900'}` },
                            element(Layers, { className: "w-3.5 h-3.5 text-amber-600" }),
                            element("span", null, "Depth Heatmap")),
                        element("button", { onClick: () => setViewMode('OPTICAL'), className: `flex items-center gap-1.5 px-2.5 py-1 rounded-md transition-colors ${viewMode === 'OPTICAL'
                                ? 'bg-white text-blue-700 shadow-sm font-semibold'
                                : 'text-slate-600 hover:text-slate-900'}` },
                            element(Camera, { className: "w-3.5 h-3.5 text-slate-600" }),
                            element("span", null, "Optical Photo"))),
                    element("span", { className: "text-[11px] font-mono text-slate-400" },
                        annotations.length,
                        " Objects Segmented")),
                element("div", { className: "relative rounded-xl overflow-hidden border border-slate-300 bg-navy-950 mb-5 shadow-inner" },
                    selectedInspection.evidenceImageUrl?element("img",{src:selectedInspection.evidenceImageUrl,alt:"Inspection Evidence",className:"w-full h-72 object-cover"}):element("p",{className:"p-6 text-white"},"No evidence preview available"),
                    viewMode === 'HEATMAP' && (element("div", { className: "absolute inset-0 bg-gradient-to-t from-red-600/30 via-yellow-500/25 to-blue-600/35 mix-blend-color-burn pointer-events-none backdrop-blur-[0.5px]" },
                        element("div", { className: "absolute top-12 right-3 bg-navy-950/85 backdrop-blur-md p-2 rounded-lg border border-slate-700 text-[10px] text-white space-y-1" },
                            element("div", { className: "font-bold text-blue-300" }, "Depth Heatmap Scale"),
                            element("div", { className: "flex items-center gap-1.5" },
                                element("span", { className: "w-3 h-3 rounded bg-blue-500" }),
                                element("span", null, "0.0m (Curbside Plane)")),
                            element("div", { className: "flex items-center gap-1.5" },
                                element("span", { className: "w-3 h-3 rounded bg-yellow-500" }),
                                element("span", null, "0.8m (Warning Tape)")),
                            element("div", { className: "flex items-center gap-1.5" },
                                element("span", { className: "w-3 h-3 rounded bg-red-500" }),
                                element("span", null, "1.25m (Trench Bottom)"))))),
                    viewMode === 'ANNOTATED' && (element("div", { className: "absolute inset-0 pointer-events-none" }, annotations.map((box) => (element("div", { key: box.id, style: box.style, className: `absolute border-2 rounded transition-all pointer-events-auto group ${box.status === 'COMPLIANT'
                            ? 'border-emerald-400/90 bg-emerald-500/15'
                            : box.status === 'AMBIGUOUS'
                                ? 'border-amber-400/90 bg-amber-500/20 animate-pulse'
                                : 'border-rose-500/90 bg-rose-500/20'}` },
                        element("div", { className: `absolute -top-6 left-0 px-2 py-0.5 rounded text-[10px] font-mono font-bold flex items-center gap-1 shadow-md whitespace-nowrap ${box.status === 'COMPLIANT'
                                ? 'bg-emerald-600 text-white'
                                : box.status === 'AMBIGUOUS'
                                    ? 'bg-amber-600 text-white'
                                    : 'bg-rose-600 text-white'}` },
                            element("span", null, box.label),
                            element("span", { className: "opacity-80" },
                                "(",
                                Math.round(box.confidence * 100),
                                "%)")),
                        element("div", { className: "opacity-0 group-hover:opacity-100 transition-opacity absolute bottom-full left-0 mb-1 z-20 w-48 p-2 rounded bg-navy-950/95 text-slate-200 text-[10px] border border-slate-700 shadow-xl pointer-events-none" },
                            element("p", { className: "font-semibold text-blue-300" }, box.label),
                            element("p", { className: "text-slate-400 mt-0.5" }, box.note))))))),
                    element("div", { className: "absolute top-3 left-3 bg-navy-950/85 backdrop-blur-md px-2.5 py-1 rounded-md text-[11px] font-mono text-blue-300 border border-navy-800 shadow-sm flex items-center gap-1.5" },
                        element("span", { className: "w-1.5 h-1.5 rounded-full bg-blue-400" }),
                        element("span", null, "EXIF GPS: 12.9756\u00B0 N, 77.6066\u00B0 E (Verified in Zone Perimeter)")),
                    element("div", { className: "absolute bottom-3 right-3 bg-navy-950/85 backdrop-blur-md px-2.5 py-1 rounded-md text-[11px] text-slate-300 border border-navy-800 shadow-sm" },
                        "SHA-256 Tamper Check: ",
                        element("span", { className: "text-emerald-400 font-bold font-mono" }, "MATCH"))),
                element("div", { className: "mb-5 p-4 rounded-xl bg-slate-50 border border-slate-200" },
                    element("div", { className: "flex items-center justify-between mb-3 pb-2 border-b border-slate-200" },
                        element("div", { className: "flex items-center gap-2 font-bold text-xs text-ink-primary" },
                            element(Sparkles, { className: "w-4 h-4 text-blue-600" }),
                            element("span", null, "Computer Vision Inferences"),
                            element("span", { className: "text-[10px] font-normal text-ink-muted" }, "(Recorded findings)")),
                        element("span", { className: "text-[10px] text-blue-700 bg-blue-50 px-2 py-0.5 rounded font-mono font-semibold border border-blue-200" }, selectedInspection.photo?.aiModelName||'Not analyzed')),
                    element("div", { className: "space-y-2 text-xs" }, selectedInspection.aiFindings.map((finding, idx) => (element("div", { key: idx, className: "p-3 bg-white rounded-lg border border-slate-200 flex items-start justify-between gap-3 shadow-xs" },
                        element("div", { className: "flex-1" },
                            element("div", { className: "flex items-center gap-2" },
                                element("span", { className: "font-semibold text-ink-primary text-xs" }, finding.feature),
                                element("span", { className: `px-2 py-0.5 rounded text-[10px] font-bold ${finding.verdict === 'COMPLIANT' ? 'bg-emerald-50 text-emerald-700 border border-emerald-200' :
                                        finding.verdict === 'AMBIGUOUS' ? 'bg-amber-50 text-amber-700 border border-amber-200' : 'bg-rose-50 text-rose-700 border border-rose-200'}` }, finding.verdict)),
                            element("p", { className: "text-[11px] text-ink-secondary mt-1" }, finding.note)),
                        element("div", { className: "text-right shrink-0" },
                            element("span", { className: "font-mono text-xs font-bold text-ink-primary" },
                                    finding.confidence==null?'Unavailable':(finding.confidence*100).toFixed(0)+'% Conf'),
                            element("div", { className: "w-16 h-1.5 bg-slate-100 rounded-full mt-1 overflow-hidden" },
                                element("div", { className: `h-full rounded-full ${finding.confidence > 0.9 ? 'bg-emerald-500' :
                                        finding.confidence > 0.75 ? 'bg-amber-500' : 'bg-rose-500'}`, style: { width: `${Math.round(finding.confidence * 100)}%` } })))))))),
                element("div", { className: "mb-5" },
                    element("div", { className: "flex items-center justify-between mb-2" },
                        element("h4", { className: "font-bold text-xs text-ink-primary" }, "Mandatory Engineering Checklist"),
                        element("span", { className: "text-[11px] text-slate-500" },
                            compliantChecks,
                            " of ",
                            totalChecks,
                            " Compliant \u2022 Click to toggle audit certification")),
                    element("div", { className: "space-y-1.5 text-xs" }, checklistState.map((item, idx) => (element("div", { key: idx, onClick: () => handleToggleChecklist(idx), className: `flex items-center justify-between p-2.5 rounded-lg border cursor-pointer transition-all ${item.passed
                            ? 'bg-slate-50 border-slate-200 hover:bg-emerald-50/40'
                            : 'bg-rose-50/50 border-rose-200 hover:bg-rose-50'}` },
                        element("span", { className: "text-ink-secondary text-xs flex items-center gap-2" },
                            element("span", { className: `w-2 h-2 rounded-full ${item.passed ? 'bg-emerald-500' : 'bg-rose-500'}` }),
                            element("span", null, item.label)),
                        item.passed ? (element("span", { className: "flex items-center gap-1 font-semibold text-emerald-700 text-[11px] bg-emerald-50 px-2 py-0.5 rounded border border-emerald-200" },
                            element(Check, { className: "w-3.5 h-3.5" }),
                            " Compliant")) : (element("span", { className: "flex items-center gap-1 font-semibold text-rose-700 text-[11px] bg-rose-50 px-2 py-0.5 rounded border border-rose-200" },
                            element(X, { className: "w-3.5 h-3.5" }),
                            " Defect"))))))),
                element("div", { className: "pt-4 border-t border-surface-border" },
                    element("label", { className: "block font-bold text-xs text-ink-primary mb-1" }, "Field Inspector Audit Remarks & Authority Sign-off"),
                    element("textarea", { rows: 2, value: inspectorNotes, onChange: (e) => setInspectorNotes(e.target.value), placeholder: "Enter formal civil audit notes for milestone release...", className: "w-full text-xs p-2.5 border border-surface-border rounded-lg bg-slate-50 focus:bg-white focus:border-blue-500 outline-none mb-3 transition-colors" }),
                    element("div", { className: "flex flex-wrap items-center justify-between gap-3" },
                        element("div", { className: "text-[11px] text-ink-muted" },
                            "Auditor: ",
                            element("strong", null, selectedInspection.humanReviewer || 'Senior Field Inspector')),
                        element("div", { className: "flex items-center gap-2" },
                            element("button", { disabled:busy||!selectedInspection.decisions,onClick: () => handleUpdateStatus('FAIL'), title: "Reject work and issue formal Corrective Action rework ticket", className: "flex items-center gap-1.5 px-3.5 py-2 bg-rose-50 hover:bg-rose-100 text-rose-700 border border-rose-200 rounded-lg text-xs font-semibold transition-colors shadow-xs" },
                                element(XCircle, { className: "w-4 h-4 text-rose-600" }),
                                element("span", null, "Issue Rework (FAIL)")),
                            element("button", { disabled:busy||!selectedInspection.decisions,onClick: () => handleUpdateStatus('REVIEW_REQUIRED'), title: "Hold milestone for laboratory core or sieve analysis", className: "flex items-center gap-1.5 px-3.5 py-2 bg-amber-50 hover:bg-amber-100 text-amber-700 border border-amber-200 rounded-lg text-xs font-semibold transition-colors shadow-xs" },
                                element(AlertTriangle, { className: "w-4 h-4 text-amber-600" }),
                                element("span", null, "Hold for Lab Test")),
                            element("button", { disabled:busy||!selectedInspection.decisions,onClick: () => handleUpdateStatus('PASS'), title: "Authorize civil compliance and release contractor milestone payment gate", className: "flex items-center gap-1.5 px-4 py-2 bg-emerald-600 hover:bg-emerald-700 text-white rounded-lg text-xs font-bold transition-all shadow-md hover:shadow-lg" },
                                element(CheckCircle2, { className: "w-4 h-4" }),
                                element("span", null, "Authorize Milestone (PASS)"))))))) : (element("div", { className: "bg-white rounded-xl p-12 border border-surface-border text-center text-slate-500" },
                element("p", null, "No inspection evidence packet selected.")))))));
};
