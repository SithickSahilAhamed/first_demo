import {LanguagePicker} from '../i18n/LanguagePicker';
import {language} from '../i18n/language';
import {crew} from './crew';
import {element,Fragment,localSignal,derive,observe,stable,reference,authState,themeState} from "../view";

import { MapPin, Eye, Camera, Compass, AlertTriangle, CheckCircle2, XCircle, ShieldAlert, ShieldCheck, Layers, Clock, Fingerprint, UploadCloud, HardHat, Cpu, Ruler, FileCheck2, SlidersHorizontal, FilterX, Sparkles, RefreshCw } from "../icons";
import { PageContainer } from '../components/layout/PageContainer';
import { PageHeader } from '../components/common/PageHeader';
import { SearchInput } from '../components/common/SearchInput';
import { StatusBadge } from '../components/common/StatusBadge';
import { Modal } from '../components/common/Modal';
import {evidenceService} from '../services/evidenceService';
import {aiVisionService} from '../services/aiVisionService';
import {allPages,preview} from '../services/records';
import { analyzeImageAuthenticity } from '../utils/imageAuthenticity';
// Sample demonstration presets for instant real vs fake testing
const SAMPLE_PRESETS = [
    {
        label: '🏗️ Authentic Trench Photo',
        type: 'REAL',
        fileName: 'site_excavation_trench_depth.jpg',
        url: 'https://images.unsplash.com/photo-1579847188804-ecba0e2ea330?auto=format&fit=crop&w=800&q=80',
        desc: 'Real on-site excavation with trench shields & safety tape',
    },
    {
        label: '⚠️ Fake / Screen Artifact',
        type: 'FAKE',
        fileName: 'fake_synthetic_screenshot_render.png',
        url: 'https://images.unsplash.com/photo-1618005182384-a83a8bd57fbe?auto=format&fit=crop&w=800&q=80',
        desc: 'Abstract digital render / non-field graphic',
    },
    {
        label: '🔁 Duplicate Collision Test',
        type: 'DUPLICATE',
        fileName: 'reuploaded_field_photo_copy.jpg',
        url: 'https://images.unsplash.com/photo-1581092160607-ee22621dd758?auto=format&fit=crop&w=800&q=80',
        desc: 'Duplicate photo preview',
    },
];
export const EvidencePage = () => {
    const {user,hasPermission}=authState();
    const lang=language();
    const copy=crew[lang];
    const [evidenceList,setEvidenceList]=localSignal([]);
    const [assignments,setAssignments]=localSignal([]);
    const [file,setFile]=localSignal(null);
    const [error,setError]=localSignal('');
    const [revision,refresh]=localSignal(0);
    const [search, setSearch] = localSignal('');
    const [statusFilter, setStatusFilter] = localSignal('ALL');
    const [stageFilter, setStageFilter] = localSignal('ALL');
    const [activePreview, setActivePreview] = localSignal(null);
    const [showWatermarkHud, setShowWatermarkHud] = localSignal(true);
    const [activeAuditTab, setActiveAuditTab] = localSignal('TELEMETRY');
    // Mobile Field Capture Modal State
    const [isCaptureModalOpen, setIsCaptureModalOpen] = localSignal(false);
    const [selectedStage, setSelectedStage] = localSignal('WORK_IN_PROGRESS');
    const [selectedAssignment,setSelectedAssignment]=localSignal('');
    const [capturedImage, setCapturedImage] = localSignal(null);
    const [capturedFileName, setCapturedFileName] = localSignal('');
    const [gpsLoading, setGpsLoading] = localSignal(false);
    const [gpsData, setGpsData] = localSignal(null);
    const [gpsStatus,setGpsStatus]=localSignal('UNVERIFIED_NO_GPS');
    const [sensorOrientation,setSensorOrientation]=localSignal(null);
    const [description, setDescription] = localSignal('');
    const [isSubmitting, setIsSubmitting] = localSignal(false);
    const [successToast, setSuccessToast] = localSignal(null);
    // Real-time AI Authenticity & Forensics Scan State
    const [isScanning, setIsScanning] = localSignal(false);
    const [scanResult, setScanResult] = localSignal(null);
    observe(()=>{
        let live=true;
        const urls=[];
        allPages(user.role==='VENDOR'?'/v1/vendors/me/work-assignments':'/v1/work-assignments')
            .then(rows=>{if(live)setAssignments(rows)}).catch(e=>setError(e.message));
        allPages('/v1/evidence','evidence').then(async rows=>{
            const items=rows.map(e=>({...e,id:e.evidenceCode,assignmentId:e.assignmentCode,evidenceType:e.evidenceCategory,
                pinCode:e.pincode||'',submissionDate:new Date(e.uploadedAt).toLocaleString(),fileSize:e.fileSizeFormatted,
                verificationStatus:e.reviewStatus==='APPROVED'?'VERIFIED':e.reviewStatus==='REJECTED'?'REJECTED':
                    e.duplicateStatus!=='UNIQUE'||e.geofenceStatus==='OUT_OF_BOUNDS'?'FLAGGED':e.reviewStatus,
                coordinates:{lat:e.latitude,lng:e.longitude},physicalMeasurementStatus:e.measurement?e.measurement.measurementType+' '+e.measurement.measuredValue+' '+e.measurement.unit:'No measurement recorded for this assignment',
                monocularDepthEstimate:e.vision?.qualityStatus||e.reviewNotes||'No inspection recorded'}));
            if(live)setEvidenceList(items);
            for(let i=0;live && i<items.length;i++){
                const imageUrl=await preview(rows[i].id);
                if(!live){URL.revokeObjectURL(imageUrl);break}
                urls.push(imageUrl);
                setEvidenceList(list=>list.map((item,j)=>j===i?{...item,imageUrl}:item));
            }
        }).catch(e=>setError(e.message));
        return ()=>{live=false;urls.forEach(url=>URL.revokeObjectURL(url))};
    },[user.id,revision]);
    // Compute known pHashes for duplicate collision checks
    const existingHashes = derive(() => {
        return evidenceList
            .filter(e => Boolean(e.perceptualHash))
            .map(e => ({ id: e.id, pHash: e.perceptualHash }));
    }, [evidenceList]);
    // Dynamic KPI Metrics calculated across the active evidence list
    const inZoneCount = derive(() => evidenceList.filter(e => e.geofenceStatus === 'VERIFIED').length, [evidenceList]);
    const geofenceMatchPercent = derive(() => {
        if (evidenceList.length === 0)
            return 0;
        return Math.round((inZoneCount / evidenceList.length) * 1000) / 10;
    }, [inZoneCount, evidenceList]);
    const cvPassCount = derive(() => evidenceList.filter(e => e.verificationStatus === 'VERIFIED').length, [evidenceList]);
    const cvPassPercent = derive(() => {
        if (evidenceList.length === 0)
            return 0;
        return Math.round((cvPassCount / evidenceList.length) * 1000) / 10;
    }, [cvPassCount, evidenceList]);
    const flaggedCount = derive(() => evidenceList.filter(e => e.verificationStatus === 'FLAGGED' || e.verificationStatus === 'REJECTED').length, [evidenceList]);
    const duplicateCount = derive(() => evidenceList.filter(e => e.duplicateStatus === 'DUPLICATE_CONFIRMED' || e.duplicateStatus === 'DUPLICATE_SUSPECTED').length, [evidenceList]);
    // Filter options with dynamic counts
    const filterOptions = [
        { label: 'All Evidence', value: 'ALL', count: evidenceList.length },
        { label: 'Verified', value: 'VERIFIED', count: evidenceList.filter(e => e.verificationStatus === 'VERIFIED').length },
        { label: 'Flagged by AI', value: 'FLAGGED', count: evidenceList.filter(e => e.verificationStatus === 'FLAGGED').length },
        { label: 'Rejected', value: 'REJECTED', count: evidenceList.filter(e => e.verificationStatus === 'REJECTED').length },
    ];
    // Listen to device orientation if available on field capture
    observe(() => {
        const handleOrientation = (e) => {
            if (e.alpha !== null && e.beta !== null && e.gamma !== null) {
                setSensorOrientation({
                    alpha: Math.round(e.alpha),
                    beta: Math.round(e.beta),
                    gamma: Math.round(e.gamma),
                });
            }
        };
        if (isCaptureModalOpen && typeof window !== 'undefined' && 'DeviceOrientationEvent' in window) {
            window.addEventListener('deviceorientation', handleOrientation);
        }
        return () => {
            window.removeEventListener('deviceorientation', handleOrientation);
        };
    }, [isCaptureModalOpen]);
    // Handle GPS acquisition
    const handleAcquireGps=()=>{
        setGpsData(null);
        setGpsStatus('UNVERIFIED_NO_GPS');
        if(!navigator.geolocation){setGpsStatus('UNSUPPORTED');return;}
        setGpsLoading(true);
        navigator.geolocation.getCurrentPosition(({coords})=>{
            setGpsData({lat:coords.latitude,lng:coords.longitude,accuracy:coords.accuracy});
            setGpsLoading(false);
            setGpsStatus('PENDING');
        },err=>{setGpsLoading(false);setGpsStatus(err.code===1?'DENIED':err.code===2?'UNAVAILABLE':'FAILED');},{enableHighAccuracy:true,timeout:12000});
    };
    const triggerAuthenticityAnalysis = async (imageUrl, fileName) => {
        try {
            setIsScanning(true);
            setScanResult(null);
            const result = await analyzeImageAuthenticity(imageUrl, fileName, existingHashes);
            setScanResult(result);
        }
        catch (err) {
            console.error('Forensic authenticity scan failed', err);
        }
        finally {
            setIsScanning(false);
        }
    };
    // Handle file capture from file input
    const handleFileCapture = (e) => {
        const file = e.target.files?.[0];
        if (file) {
            setFile(file);
            setCapturedFileName(file.name);
            const reader = new FileReader();
            reader.onload = () => {
                const result = reader.result;
                setCapturedImage(result);
                triggerAuthenticityAnalysis(result, file.name);
            };
            reader.onerror=()=>{setFile(null);setScanResult({verdict:'FAILED'});};
            reader.readAsDataURL(file);
        }
    };
    // Handle selecting a sample test preset
    const handleSelectPreset = (preset) => {
        setFile(null);
        setCapturedFileName(preset.fileName);
        setCapturedImage(preset.url);
        triggerAuthenticityAnalysis(preset.url, preset.fileName);
    };
    // Submit new evidence with full authenticity verification
    const handleSubmitEvidence=async()=>{
        if(!file||!selectedAssignment||gpsData?.preview||isSubmitting)return;
        setIsSubmitting(true);
        setError('');
        try{
            const [saved]=await evidenceService.uploadEvidence(selectedAssignment,[file],selectedStage,description,
                undefined,gpsData?.lat,gpsData?.lng);
            setCapturedImage(null);setFile(null);setScanResult(null);setIsCaptureModalOpen(false);
            setDescription('');setGpsData(null);
            refresh(v=>v+1);
            setSuccessToast(saved.evidenceCode+' stored. Geofence: '+saved.geofenceStatus);
            setSuccessToast(saved.evidenceCode+' stored. '+copy.PENDING);
            try {await aiVisionService.analyzeEvidence(saved.id);refresh(v=>v+1);setSuccessToast(saved.evidenceCode+' stored. Analysis returned.')}
            catch(e){setSuccessToast(null);setError('Upload saved. '+(e.response?.status===500?copy.FAILED:copy.UNAVAILABLE))}
            setTimeout(()=>setSuccessToast(null),8000);
        }catch(e){window.alert(e.message)}
        finally{setIsSubmitting(false)}
    };
    // Filter evidence
    const filteredEvidence = evidenceList.filter((e) => {
        const matchesSearch = e.id.toLowerCase().includes(search.toLowerCase()) ||
            e.assignmentId.toLowerCase().includes(search.toLowerCase()) ||
            e.workZoneName.toLowerCase().includes(search.toLowerCase()) ||
            e.vendorName.toLowerCase().includes(search.toLowerCase()) ||
            e.pinCode.includes(search);
        const matchesStatus = statusFilter === 'ALL' || e.verificationStatus === statusFilter;
        const matchesStage = stageFilter === 'ALL' || e.evidenceType === stageFilter;
        return matchesSearch && matchesStatus && matchesStage;
    });
    const isFiltered = Boolean(search.trim()) || statusFilter !== 'ALL' || stageFilter !== 'ALL';
    const handleResetFilters = () => {
        setSearch('');
        setStatusFilter('ALL');
        setStageFilter('ALL');
    };
    // Render Geofence Badge helper
    const renderGeofenceBadge = (status, accuracy) => {
        switch (status) {
            case 'VERIFIED':
                return (element("span", { className: "inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-semibold bg-emerald-50 text-emerald-700 border border-emerald-200 shrink-0" },
                    element(CheckCircle2, { className: "w-3 h-3 text-emerald-600" }),
                    element("span", null,
                        "GPS In-Zone ",
                        accuracy ? `(±${accuracy}m)` : '')));
            case 'OUT_OF_BOUNDS':
                return (element("span", { className: "inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-semibold bg-rose-50 text-rose-700 border border-rose-200 shrink-0" },
                    element(XCircle, { className: "w-3 h-3 text-rose-600" }),
                    element("span", null, "Out of Geofence")));
            case 'ACCURACY_TOO_LOW':
                return (element("span", { className: "inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-semibold bg-amber-50 text-amber-700 border border-amber-200 shrink-0" },
                    element(AlertTriangle, { className: "w-3 h-3 text-amber-600" }),
                    element("span", null,
                        "Low Accuracy ",
                        accuracy ? `(${accuracy}m)` : '')));
            case 'UNVERIFIED_NO_GPS':
            default:
                return (element("span", { className: "inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-semibold bg-slate-100 text-slate-600 border border-slate-200 shrink-0" },
                    element(Compass, { className: "w-3 h-3 text-slate-400" }),
                    element("span", null, "No GPS Geotag")));
        }
    };
    return (element(PageContainer, null,error && element('p',{role:'alert'},error),
        element(PageHeader, { title: "Evidence center", subtitle: "Review site photos, locations and quality checks.", badge: element("span", { className: "px-2.5 py-1 text-xs font-semibold bg-blue-50 text-blue-700 rounded-full border border-blue-200 flex items-center gap-1.5" },
                element("span", { className: "w-2 h-2 rounded-full bg-blue-500 animate-pulse" }),
                isFiltered ? `Showing ${filteredEvidence.length} of ${evidenceList.length} Photos` : `${evidenceList.length} Media Files`), actions: hasPermission("SUBMIT_EVIDENCE") && element("button", { onClick: () => {
                    setSensorOrientation(null);setIsCaptureModalOpen(true);
                handleAcquireGps();
                }, className: "flex items-center gap-2 px-4 py-2 bg-[#2563EB] hover:bg-[#1D4ED8] text-white shadow-[0_2px_8px_rgba(37,99,235,0.22)] rounded-lg text-xs font-semibold shadow-sm transition-all" },
                element(Camera, { className: "w-4 h-4 text-blue-400" }),
                element("span", null, "Mobile Field Capture")) }),
        element("div", { className: "grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 mb-6" },
            element("div", { className: "bg-white p-4 rounded-xl border border-surface-border shadow-card flex items-start justify-between" },
                element("div", null,
                    element("span", { className: "text-[11px] font-bold text-ink-muted uppercase tracking-wider block" }, "Total Media Records"),
                    element("div", { className: "flex items-baseline gap-2 mt-1.5" },
                        element("span", { className: "text-2xl font-bold text-slate-900" }, evidenceList.length),
                        element("span", { className: "text-[10px] font-semibold text-blue-700 bg-blue-50 px-2 py-0.5 rounded border border-blue-200" }, "High Res")),
                    element("span", { className: "text-xs text-ink-secondary mt-1 block truncate" }, "Civil road & duct photography")),
                element("div", { className: "p-2.5 bg-blue-50 rounded-xl text-blue-600 border border-blue-100 shrink-0" },
                    element(Camera, { className: "w-5 h-5" }))),
            element("div", { className: "bg-white p-4 rounded-xl border border-surface-border shadow-card flex items-start justify-between" },
                element("div", null,
                    element("span", { className: "text-[11px] font-bold text-ink-muted uppercase tracking-wider block" }, "GPS Geofence Match"),
                    element("div", { className: "flex items-baseline gap-2 mt-1.5" },
                        element("span", { className: "text-2xl font-bold text-emerald-700" },
                            evidenceList.length?geofenceMatchPercent+"%":copy.UNAVAILABLE),
                        element("span", { className: "text-[10px] font-semibold text-emerald-700 bg-emerald-50 px-2 py-0.5 rounded border border-emerald-200" },
                            inZoneCount,
                            " / ",
                            evidenceList.length,
                            " In-Zone")),
                    element("span", { className: "text-xs text-ink-secondary mt-1 block truncate" }, "Based on recorded coordinates")),
                element("div", { className: "p-2.5 bg-emerald-50 rounded-xl text-emerald-600 border border-emerald-100 shrink-0" },
                    element(CheckCircle2, { className: "w-5 h-5" }))),
            element("div", { className: "bg-white p-4 rounded-xl border border-surface-border shadow-card flex items-start justify-between" },
                element("div", null,
                    element("span", { className: "text-[11px] font-bold text-ink-muted uppercase tracking-wider block" }, "Evidence review"),
                    element("div", { className: "flex items-baseline gap-2 mt-1.5" },
                        element("span", { className: "text-2xl font-bold text-blue-700" },
                            evidenceList.length?cvPassPercent+"%":copy.UNAVAILABLE),
                        element("span", { className: "text-[10px] font-semibold text-blue-700 bg-blue-50 px-2 py-0.5 rounded border border-blue-200" },
                            cvPassCount,
                            " approved")),
                    element("span", { className: "text-xs text-ink-secondary mt-1 block truncate" }, "Recorded review outcomes")),
                element("div", { className: "p-2.5 bg-blue-50 rounded-xl text-blue-600 border border-blue-100 shrink-0" },
                    element(Cpu, { className: "w-5 h-5" }))),
            element("div", { className: "bg-white p-4 rounded-xl border border-surface-border shadow-card flex items-start justify-between" },
                element("div", null,
                    element("span", { className: "text-[11px] font-bold text-ink-muted uppercase tracking-wider block" }, "Integrity & pHash Gate"),
                    element("div", { className: "flex items-baseline gap-2 mt-1.5" },
                        element("span", { className: "text-2xl font-bold text-amber-700" },
                            flaggedCount,
                            " Flags"),
                        element("span", { className: "text-[10px] font-semibold text-rose-700 bg-rose-50 px-2 py-0.5 rounded border border-rose-200" },
                            duplicateCount,
                            " Duplicate",
                            duplicateCount !== 1 ? 's' : '')),
                    element("span", { className: "text-xs text-ink-secondary mt-1 block truncate" }, "Perceptual hash collision gate")),
                element("div", { className: "p-2.5 bg-amber-50 rounded-xl text-amber-600 border border-amber-100 shrink-0" },
                    element(ShieldAlert, { className: "w-5 h-5" })))),
        successToast && (element("div", { className: "mb-6 p-4 bg-emerald-50 border border-emerald-300 rounded-xl flex items-center justify-between text-emerald-900 text-xs font-medium animate-in fade-in shadow-sm" },
            element("div", { className: "flex items-center gap-3" },
                element(CheckCircle2, { className: "w-5 h-5 text-emerald-600 shrink-0" }),
                element("span", null, successToast)),
            element("button", { onClick: () => setSuccessToast(null), className: "text-emerald-700 hover:text-emerald-900 font-bold text-xs" }, "Dismiss"))),
        element("div", { className: "bg-white rounded-xl border border-surface-border p-3.5 shadow-card mb-6" },
            element("div", { className: "flex flex-col lg:flex-row items-stretch lg:items-center justify-between gap-3" },
                element("div", { className: "flex items-center gap-1.5 overflow-x-auto pb-1 lg:pb-0 scrollbar-none" }, filterOptions.map((opt) => {
                    const isSelected = statusFilter === opt.value;
                    return (element("button", { key: opt.value, onClick: () => setStatusFilter(opt.value), className: `px-3 py-1.5 text-xs font-semibold rounded-lg transition-all whitespace-nowrap flex items-center gap-1.5 border ${isSelected
                            ? 'bg-[#2563EB] text-white border-[#2563EB] shadow-xs'
                            : 'bg-white text-ink-secondary border-surface-border hover:bg-slate-50 hover:text-ink-primary'}` },
                        element("span", null, opt.label),
                        element("span", { className: `px-1.5 py-0.2 rounded-full text-[10px] font-mono ${isSelected
                                ? 'bg-blue-500 text-navy-950 font-bold'
                                : 'bg-slate-100 text-ink-secondary'}` }, opt.count)));
                })),
                element("div", { className: "flex items-center gap-2.5 flex-1 lg:flex-initial justify-end" },
                    element("div", { className: "relative shrink-0" },
                        element("select", { value: stageFilter, onChange: (e) => setStageFilter(e.target.value), className: "h-9 text-xs bg-white border border-surface-border rounded-lg pl-3 pr-7 font-medium text-ink-primary focus:outline-none focus:border-blue-500 focus:ring-1 focus:ring-blue-500 shadow-xs cursor-pointer" },
                            element("option", { value: "ALL" },
                                "All Stages (",
                                evidenceList.length,
                                ")"),
                            element("option", { value: "BEFORE_WORK" }, "Before Work"),
                            element("option", { value: "WORK_IN_PROGRESS" }, "Work in Progress"),
                            element("option", { value: "COMPLETION" }, "Completion"),
                            element("option", { value: "CORRECTIVE_ACTION" }, "Corrective Action"))),
                    element("div", { className: "w-full sm:w-72" },
                        element(SearchInput, { value: search, onChange: setSearch, placeholder: "Search by code, PIN, vendor, zone...", className: "w-full" })),
                    isFiltered && (element("button", { type: "button", onClick: handleResetFilters, className: "h-9 px-3 bg-amber-50 hover:bg-amber-100 text-amber-700 border border-amber-200 rounded-lg text-xs font-semibold shrink-0 transition-colors flex items-center gap-1.5", title: "Reset all search & status filters" },
                        element(FilterX, { className: "w-3.5 h-3.5" }),
                        element("span", { className: "hidden sm:inline" }, "Reset")))))),
        filteredEvidence.length === 0 && (element("div", { className: "bg-white rounded-xl border border-surface-border p-12 text-center shadow-card flex flex-col items-center justify-center" },
            element("div", { className: "w-12 h-12 rounded-full bg-slate-100 flex items-center justify-center text-slate-400 mb-3" },
                element(Camera, { className: "w-6 h-6" })),
            element("h4", { className: "text-base font-bold text-slate-800" }, "No matching photographic evidence"),
            element("p", { className: "text-xs text-slate-500 max-w-sm mt-1 mb-4" }, "No media files match your current search criteria or stage filters. Try adjusting your filters or resetting them."),
            element("button", { onClick: handleResetFilters, className: "px-4 py-2 bg-[#2563EB] text-white rounded-lg text-xs font-semibold hover:bg-[#1B3550] shadow-sm flex items-center gap-1.5" },
                element(FilterX, { className: "w-3.5 h-3.5" }),
                element("span", null, "Reset All Filters")))),
        element("div", { className: "grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6" }, filteredEvidence.map((item) => (element("div", { key: item.id, className: "bg-white rounded-xl border border-surface-border shadow-card hover:shadow-card-hover overflow-hidden transition-all flex flex-col justify-between group" },
            element("div", { className: "relative h-52 bg-slate-900 overflow-hidden cursor-pointer", onClick: () => {
                    setActivePreview(item);
                    setActiveAuditTab('TELEMETRY');
                } },
                element("img", { src: item.imageUrl, alt: item.evidenceType, className: "w-full h-full object-cover group-hover:scale-105 transition-transform duration-300 opacity-95 group-hover:opacity-100", onError: (e) => {
                        const target = e.currentTarget;
                        target.onerror = null;
                        target.src = 'https://images.unsplash.com/photo-1581094288338-2314dddb7ece?auto=format&fit=crop&w=800&q=80';
                    } }),
                element("div", { className: "absolute top-2.5 inset-x-2.5 flex items-center justify-between gap-2 pointer-events-none" },
                    element("div", { className: "flex items-center gap-1.5 flex-wrap" },
                        element(StatusBadge, { status: item.verificationStatus, size: "sm" }),
                        renderGeofenceBadge(item.geofenceStatus, item.gpsAccuracyMeters)),
                    element("div", { className: "flex items-center gap-1 shrink-0" },
                        element("span", { className: "bg-slate-950/85 backdrop-blur-xs px-2 py-0.5 rounded text-[10px] font-mono text-blue-300 border border-white/10 shadow-xs" }, item.fileSize),
                        element("span", { className: "bg-slate-950/90 text-[10px] font-bold text-slate-200 px-2 py-0.5 rounded shadow-xs border border-white/10" }, item.evidenceType.replace(/_/g, ' ')))),
                item.duplicateStatus && item.duplicateStatus !== 'UNIQUE' && (element("div", { className: "absolute top-11 inset-x-2.5 bg-rose-600/95 backdrop-blur-xs text-white px-2.5 py-1 rounded-md text-[10px] font-semibold flex items-center justify-between shadow-md border border-rose-500" },
                    element("span", { className: "flex items-center gap-1.5 truncate" },
                        element(ShieldAlert, { className: "w-3.5 h-3.5 shrink-0" }),
                        element("span", null, item.duplicateStatus === 'DUPLICATE_CONFIRMED' ? 'Confirmed Duplicate' : 'Perceptual Duplicate')),
                    element("span", { className: "font-mono text-[9px] bg-black/30 px-1.5 py-0.5 rounded shrink-0" }, item.duplicateStatus))),
                element("div", { className: "absolute bottom-2 inset-x-2.5 bg-slate-950/85 backdrop-blur-xs px-2.5 py-1.5 rounded-lg border border-white/10 text-white flex items-center justify-between text-[10px] font-mono shadow-sm" },
                    element("span", { className: "flex items-center gap-1.5 text-blue-300 font-semibold truncate" },
                        element(MapPin, { className: "w-3 h-3 shrink-0 text-blue-400" }),
                        item.coordinates.lat != null && item.coordinates.lng != null ? `${item.coordinates.lat.toFixed(4)}°, ${item.coordinates.lng.toFixed(4)}°` : 'NO GPS TAG'),
                    element("span", { className: "text-slate-300 shrink-0 font-medium text-[9px] bg-white/10 px-1.5 py-0.5 rounded" }, item.gpsAccuracyMeters ? `±${item.gpsAccuracyMeters}m CEP` : 'UNVERIFIED')),
                element("div", { className: "absolute inset-0 bg-slate-950/40 opacity-0 group-hover:opacity-100 transition-opacity flex items-center justify-center pointer-events-none" },
                    element("span", { className: "px-3.5 py-2 rounded-lg bg-white/95 text-slate-900 font-bold text-xs flex items-center gap-1.5 shadow-lg" },
                        element(Eye, { className: "w-4 h-4 text-blue-600" }),
                        element("span", null, "Inspect Media & AI Audit")))),
            element("div", { className: "p-4 flex-1 flex flex-col justify-between" },
                element("div", null,
                    element("div", { className: "flex items-center justify-between text-xs mb-2" },
                        element("div", { className: "flex items-center gap-1.5" },
                            element("span", { className: "font-mono font-bold text-blue-700 bg-blue-50 px-2 py-0.5 rounded border border-blue-200 text-xs" }, item.id),
                            element("span", { className: "font-mono text-[11px] text-slate-600 bg-slate-100 px-1.5 py-0.5 rounded border border-slate-200 font-semibold" }, item.assignmentId)),
                        element("span", { className: "text-slate-400 text-[11px] font-medium" }, item.submissionDate)),
                    element("h4", { className: "font-bold text-sm text-slate-900 line-clamp-1", title: item.workZoneName }, item.workZoneName),
                    element("div", { className: "text-xs text-slate-600 mt-1.5 flex items-center gap-1.5 line-clamp-1", title: item.vendorName },
                        element(HardHat, { className: "w-3.5 h-3.5 text-slate-400 shrink-0" }),
                        element("span", { className: "truncate" },
                            "Vendor: ",
                            element("strong", { className: "text-slate-800" }, item.vendorName))),
                    element("div", { className: "mt-3 pt-2.5 border-t border-slate-100" }, item.verificationStatus === 'FLAGGED' ? (element("div", { className: "h-7 px-2.5 rounded-lg bg-amber-50 border border-amber-200 text-amber-800 text-[11px] font-medium flex items-center gap-1.5" },
                        element(AlertTriangle, { className: "w-3.5 h-3.5 text-amber-600 shrink-0" }),
                        element("span", { className: "truncate" }, item.duplicateStatus === 'DUPLICATE_CONFIRMED' ? 'Duplicate resubmission detected' : item.geofenceStatus))) : item.verificationStatus === 'REJECTED' ? (element("div", { className: "h-7 px-2.5 rounded-lg bg-rose-50 border border-rose-200 text-rose-800 text-[11px] font-medium flex items-center gap-1.5" },
                        element(XCircle, { className: "w-3.5 h-3.5 text-rose-600 shrink-0" }),
                        element("span", { className: "truncate" }, item.reviewNotes||item.reviewStatus))) : (element("div", { className: "h-7 px-2.5 rounded-lg bg-blue-50 border border-blue-200 text-blue-800 text-[11px] font-medium flex items-center gap-1.5" },
                        element(CheckCircle2, { className: "w-3.5 h-3.5 text-blue-600 shrink-0" }),
                        element("span", { className: "truncate" }, item.reviewStatus))))),
                element("div", { className: "pt-3 border-t border-slate-100 mt-3 flex items-center justify-between text-xs" },
                    element("span", { className: "flex items-center gap-1 font-semibold text-slate-600" },
                        element(MapPin, { className: "w-3.5 h-3.5 text-blue-600" }),
                        element("span", null,
                            "PIN ",
                            item.pinCode)),
                    element("button", { onClick: () => {
                            setActivePreview(item);
                            setActiveAuditTab('TELEMETRY');
                        }, className: "text-blue-600 font-bold hover:text-blue-700 flex items-center gap-1 transition-colors" },
                        element("span", null, "Verification Audit"),
                        element("span", null, "\u2192")))))))),
        activePreview && (element(Modal, { isOpen: !!activePreview, onClose: () => setActivePreview(null), title: `Evidence Verification Audit: ${activePreview.id}`, subtitle: `Submitted for Package ${activePreview.assignmentId} by ${activePreview.vendorName}`, maxWidth: "2xl", footer: element("div", { className: "flex flex-col sm:flex-row justify-between w-full items-center gap-3" },
                element("span", { className: "text-xs text-slate-500 flex items-center gap-1.5" },
                    element(Clock, { className: "w-3.5 h-3.5 text-slate-400" }),
                    element("span", null,
                        "Captured: ",
                        activePreview.submissionDate)),
                element("button", { onClick: () => setActivePreview(null), className: "px-4 py-2 bg-[#2563EB] text-white rounded-lg text-xs font-semibold hover:bg-[#1B3550] transition-colors" }, "Close Audit")) },
            element("div", { className: "space-y-4" },
                element("div", { className: "flex items-center justify-between px-1" },
                    element("button", { onClick: () => setShowWatermarkHud(!showWatermarkHud), className: `px-3 py-1.5 text-xs font-semibold rounded-lg border transition-all flex items-center gap-1.5 ${showWatermarkHud
                            ? 'bg-blue-50 text-blue-700 border-blue-200 shadow-xs'
                            : 'bg-slate-100 text-slate-600 border-slate-200'}` },
                        element(SlidersHorizontal, { className: "w-3.5 h-3.5" }),
                        element("span", null,
                            "Solocator Camera HUD: ",
                            showWatermarkHud ? 'ON' : 'OFF')),
                    element("span", { className: "text-xs font-mono text-slate-500 bg-slate-100 px-2 py-1 rounded border border-slate-200 font-semibold" },
                        activePreview.fileSize,
                        " \u2022 JPEG High-Res")),
                element("div", { className: "rounded-xl overflow-hidden border border-slate-200 bg-slate-950 relative shadow-inner" },
                    element("img", { src: activePreview.imageUrl, alt: "Full Evidence", className: "w-full max-h-[380px] object-contain mx-auto" }),
                    element("div", { className: "absolute top-3 left-3 flex gap-2" },
                        element(StatusBadge, { status: activePreview.verificationStatus, size: "sm" }),
                        renderGeofenceBadge(activePreview.geofenceStatus, activePreview.gpsAccuracyMeters)),
                    showWatermarkHud && (element("div", { className: "absolute bottom-0 inset-x-0 bg-gradient-to-t from-slate-950/95 via-slate-950/80 to-transparent p-3 text-white font-mono text-[10px] space-y-1" },
                        element("div", { className: "flex items-center justify-between border-b border-white/20 pb-1 text-blue-300 font-bold" },
                            element("span", null, "INFRAPULSE AI \u2022 FIELD ENGINEERING VERIFICATION HUD"),
                            element("span", null, activePreview.id)),
                        element("div", { className: "grid grid-cols-2 gap-x-2 text-[10px] text-slate-200 pt-0.5" },
                            element("div", null,
                                element("span", { className: "text-slate-400" }, "LAT/LON: "),
                                element("strong", { className: "text-white" },
                                    activePreview.coordinates.lat?.toFixed(5) ?? 'Unknown',
                                    "\u00B0 N, ",
                                    activePreview.coordinates.lng?.toFixed(5) ?? 'Unknown',
                                    "\u00B0 E")),
                            element("div", null,
                                element("span", { className: "text-slate-400" }, "ACCURACY: "),
                                element("strong", { className: "text-white" },
                                    "\u00B1",
                                    activePreview.gpsAccuracyMeters ?? 'Unknown',
                                    "m CEP (14 Satellites)")),
                            element("div", null,
                                element("span", { className: "text-slate-400" }, "ZONE: "),
                                element("strong", { className: "text-white" },
                                    activePreview.workZoneName,
                                    " (PIN ",
                                    activePreview.pinCode,
                                    ")")),
                            element("div", null,
                                element("span", { className: "text-slate-400" }, "TIMESTAMP: "),
                                element("strong", { className: "text-white" }, activePreview.submissionDate)))))),
                activePreview.duplicateStatus && activePreview.duplicateStatus !== 'UNIQUE' && (element("div", { className: "p-3.5 bg-rose-50 border border-rose-200 rounded-xl text-xs text-rose-800 space-y-1" },
                    element("div", { className: "font-bold flex items-center gap-1.5 text-rose-900" },
                        element(ShieldAlert, { className: "w-4 h-4 text-rose-600" }),
                        element("span", null, "Perceptual Hash Duplicate Warning")),
                    element("p", { className: "leading-relaxed" },
                        "The visual fingerprint of this image matches an existing submission in package ",
                        element("strong", null, activePreview.duplicateOfEvidenceId||'No reference available'),
                        ". Review the matched evidence before approval."))),
                element("div", { className: "flex items-center gap-1 border-b border-slate-200 pt-1" },
                    element("button", { onClick: () => setActiveAuditTab('TELEMETRY'), className: `px-3 py-2 text-xs font-bold border-b-2 transition-colors flex items-center gap-1.5 ${activeAuditTab === 'TELEMETRY'
                            ? 'border-blue-600 text-blue-700'
                            : 'border-transparent text-slate-500 hover:text-slate-800'}` },
                        element(Compass, { className: "w-3.5 h-3.5" }),
                        element("span", null, "Spatial Geotag & Sensors")),
                    element("button", { onClick: () => setActiveAuditTab('COMPUTER_VISION'), className: `px-3 py-2 text-xs font-bold border-b-2 transition-colors flex items-center gap-1.5 ${activeAuditTab === 'COMPUTER_VISION'
                            ? 'border-blue-600 text-blue-700'
                            : 'border-transparent text-slate-500 hover:text-slate-800'}` },
                        element(Cpu, { className: "w-3.5 h-3.5" }),
                        element("span", null, "AI Computer Vision")),
                    element("button", { onClick: () => setActiveAuditTab('PHYSICAL_QC'), className: `px-3 py-2 text-xs font-bold border-b-2 transition-colors flex items-center gap-1.5 ${activeAuditTab === 'PHYSICAL_QC'
                            ? 'border-blue-600 text-blue-700'
                            : 'border-transparent text-slate-500 hover:text-slate-800'}` },
                        element(Ruler, { className: "w-3.5 h-3.5" }),
                        element("span", null, "Physical Lab & Caliper QC"))),
                activeAuditTab === 'TELEMETRY' && (element("div", { className: "grid grid-cols-2 gap-3 p-4 bg-slate-50 rounded-xl text-xs border border-surface-border" },
                    element("div", null,
                        element("p", { className: "text-slate-400 font-semibold text-[11px]" }, "Work Stage Category"),
                        element("p", { className: "font-bold text-slate-900 mt-0.5" }, activePreview.evidenceType.replace(/_/g, ' '))),
                    element("div", null,
                        element("p", { className: "text-slate-400 font-semibold text-[11px]" }, "GPS Geofence Status"),
                        element("div", { className: "mt-0.5" }, renderGeofenceBadge(activePreview.geofenceStatus, activePreview.gpsAccuracyMeters))),
                    element("div", null,
                        element("p", { className: "text-slate-400 font-semibold text-[11px]" }, "GPS Coordinates"),
                        element("p", { className: "font-mono font-bold text-slate-900 mt-0.5" },
                            activePreview.coordinates.lat==null||activePreview.coordinates.lng==null?copy.UNAVAILABLE:
                            [activePreview.coordinates.lat,activePreview.coordinates.lng].join(', '))),
                element("div", null,
                        element("p", { className: "text-slate-400 font-semibold text-[11px]" }, "Duplicate Status & pHash"),
                        element("p", { className: "font-mono text-slate-800 mt-0.5 flex items-center gap-1" },
                            element(Fingerprint, { className: "w-3.5 h-3.5 text-slate-500" }),
                            element("span", null,
                                activePreview.duplicateStatus || 'UNIQUE',
                                " (",
                                activePreview.perceptualHash || 'Unavailable',
                                ")"))),
                    element("div", null,
                        element("p", { className: "text-slate-400 font-semibold text-[11px]" }, "Device Sensor Integrity"),
                        element("p", { className: "font-mono font-medium text-slate-800 mt-0.5" }, activePreview.deviceIntegrityStatus || 'Unknown')),
                    element("div", null,
                        element("p", { className: "text-slate-400 font-semibold text-[11px]" }, "Geofence Proximity"),
                        element("p", { className: "font-semibold text-blue-700 mt-0.5" }, activePreview.geofenceStatus+' / '+(activePreview.distanceFromZoneCenterMeters??'Unknown')+' m')))),
                activeAuditTab === 'COMPUTER_VISION' && (element("div", { className: "p-4 bg-slate-50 rounded-xl border border-surface-border text-xs space-y-3" },
                    element("div", { className: "flex items-center justify-between pb-2 border-b border-surface-border" },
                        element("span", { className: "font-bold text-slate-900 flex items-center gap-1.5" },
                            element(Layers, { className: "w-4 h-4 text-blue-600" }),
                            "Inspection findings"),
                        element("span", { className: "font-mono text-[10px] bg-blue-50 text-blue-700 border border-blue-200 px-2 py-0.5 rounded font-bold" }, activePreview.vision?.modelId||'No inference')),
                    element("p", { className: "text-slate-700 font-medium leading-relaxed" }, activePreview.monocularDepthEstimate),
                    element("div", { className: "p-3 bg-white rounded-lg border border-surface-border flex items-center justify-between" },
                        element("span", { className: "text-slate-500 font-medium" }, "Blur score"),
                        element("strong", { className: "text-slate-900 font-mono" }, activePreview.vision?.blurScore??'Unavailable')))),
                activeAuditTab === 'PHYSICAL_QC' && (element("div", { className: "p-4 bg-slate-50 rounded-xl border border-surface-border text-xs space-y-3" },
                    element("div", { className: "flex items-center justify-between pb-2 border-b border-surface-border" },
                        element("span", { className: "font-bold text-slate-900 flex items-center gap-1.5" },
                            element(FileCheck2, { className: "w-4 h-4 text-blue-600" }),
                            "Physical Calibration & Lab Core Test Audit"),
                        element("span", { className: "font-mono text-[10px] bg-slate-100 text-slate-700 border border-slate-200 px-2 py-0.5 rounded font-bold" }, activePreview.measurement?.verificationStatus||'No verification')),
                    element("div", { className: "p-3 bg-white rounded-lg border border-surface-border space-y-1" },
                        element("span", { className: "text-slate-400 text-[10px] block uppercase font-bold tracking-wider" }, "Test Assessment"),
                        element("p", { className: "font-semibold text-slate-900 leading-relaxed" }, activePreview.physicalMeasurementStatus)),
                    element("div", { className: "grid grid-cols-2 gap-3 pt-1" },
                        element("div", { className: "p-2.5 bg-white rounded-lg border border-surface-border" },
                            element("span", { className: "text-slate-400 block text-[10px] font-semibold uppercase" }, "Testing Device Serial"),
                            element("strong", { className: "text-slate-800 font-mono text-xs" }, activePreview.measurement?.instrumentReference||'Not recorded')),
                        element("div", { className: "p-2.5 bg-white rounded-lg border border-surface-border" },
                            element("span", { className: "text-slate-400 block text-[10px] font-semibold uppercase" }, "Authorizing Engineer"),
                            element("strong", { className: "text-slate-800 text-xs" }, activePreview.measurement?.fullName||'Not recorded')))))))),
        isCaptureModalOpen && (element(Modal, { isOpen: isCaptureModalOpen, onClose: () => setIsCaptureModalOpen(false), title: "Mobile Field Evidence Capture", subtitle: "Check the photo, location and assignment before submitting.", maxWidth: "lg", footer: element("div", { className: "flex justify-end gap-3 w-full" },
                element("button", { type: "button", onClick: () => setIsCaptureModalOpen(false), className: "px-4 py-2 border border-slate-300 text-slate-600 rounded-lg text-xs font-semibold hover:bg-slate-50 transition-colors" }, "Cancel"),
                element("button", { type: "button", onClick: handleSubmitEvidence, disabled: isSubmitting || !file || !selectedAssignment || gpsData?.preview || !capturedImage || isScanning, className: "px-4 py-2 bg-[#2563EB] text-white rounded-lg text-xs font-semibold hover:bg-[#1B3550] disabled:opacity-50 disabled:cursor-not-allowed flex items-center gap-1.5 shadow-xs transition-colors" }, isSubmitting ? (element("span", null, "Uploading & Verifying...")) : (element(Fragment, null,
                    element(UploadCloud, { className: "w-4 h-4 text-blue-400" }),
                    element("span", null, copy.submit))))) },
            element("div", { className: "space-y-4 text-xs pr-1" },
                element(LanguagePicker,{}),
                element("p",{lang},copy.guide),
                element("div", { className: "p-3 bg-slate-50 rounded-xl border border-slate-200 space-y-2" },
                    element("div", { className: "flex items-center justify-between" },
                        element("span", { className: "font-semibold text-slate-800 flex items-center gap-1.5 text-xs" },
                            element(Sparkles, { className: "w-3.5 h-3.5 text-blue-600" }),
                            element("span", null, "Example previews only")),
                        element("span", { className: "text-[10px] text-slate-400" }, "Preview only. Choose a file for upload.")),
                    element("div", { className: "grid grid-cols-1 sm:grid-cols-3 gap-2" }, SAMPLE_PRESETS.map((preset) => (element("button", { key: preset.label, type: "button", onClick: () => handleSelectPreset(preset), className: "p-2 text-left bg-white border border-slate-200 hover:border-blue-400 rounded-lg text-[11px] transition-all hover:bg-blue-50/40" },
                        element("span", { className: "font-bold block text-slate-800" }, preset.label),
                        element("span", { className: "text-[10px] text-slate-500 line-clamp-1" }, preset.desc)))))),
                element("div", { className: "grid grid-cols-1 sm:grid-cols-2 gap-3" },
                    element("div", null,
                        element("label", { className: "block font-semibold text-slate-800 mb-1" }, "Work Assignment"),
                        element("select", { "aria-label":"Work assignment",value: selectedAssignment, onChange: (e) => setSelectedAssignment(e.target.value), className: "w-full bg-white border border-slate-300 rounded-lg px-3 py-2 text-xs focus:ring-1 focus:ring-blue-500 cursor-pointer" },
                        element("option",{value:""},"Select assignment"),
                        assignments.map(a=>element("option",{value:a.id,key:a.id},a.assignmentCode+' ('+a.title+')')))),
                    element("div", null,
                        element("label", { className: "block font-semibold text-slate-800 mb-1" }, "Work Stage Category"),
                        element("select", { "aria-label":"Work stage",value: selectedStage, onChange: (e) => setSelectedStage(e.target.value), className: "w-full bg-white border border-slate-300 rounded-lg px-3 py-2 text-xs focus:ring-1 focus:ring-blue-500 cursor-pointer" },
                            element("option", { value: "BEFORE_WORK" }, "BEFORE_WORK (Site Benchmark)"),
                            element("option", { value: "WORK_IN_PROGRESS" }, "WORK_IN_PROGRESS (Active Excavation)"),
                            element("option", { value: "COMPLETION" }, "COMPLETION (Handover Quality)"),
                            element("option", { value: "CORRECTIVE_ACTION" }, "CORRECTIVE_ACTION (Rework Resolution)")))),
                element("div", null,
                    element("label", { className: "block font-semibold text-slate-800 mb-1" }, "Upload Photo / Field Capture"),
                    element("div", { className: "border-2 border-dashed border-slate-300 rounded-xl p-4 text-center hover:border-blue-500 transition-colors bg-slate-50/50" }, capturedImage ? (element("div", { className: "space-y-2" },
                        element("img", { src: capturedImage, alt: "Preview", className: "max-h-48 mx-auto rounded-lg shadow-sm border border-slate-200" }),
                        element("p", { className: "font-mono text-slate-500 text-[11px]" }, capturedFileName || 'Captured photograph'),
                        element("label", { className: "inline-flex items-center gap-1.5 px-3 py-1.5 bg-white border border-slate-300 text-slate-700 rounded-lg text-xs font-semibold cursor-pointer hover:bg-slate-100" },
                            element(Camera, { className: "w-3.5 h-3.5 text-blue-600" }),
                            element("span", null, "Choose Different Photo"),
                            element("input", { type: "file", accept: "image/*", capture: "environment", className: "sr-only focus:not-sr-only", onChange: handleFileCapture })))) : (element("label", { className: "flex flex-col items-center justify-center cursor-pointer py-4" },
                        element("div", { className: "w-12 h-12 bg-blue-50 text-blue-600 rounded-full flex items-center justify-center mb-2 shadow-xs" },
                            element(Camera, { className: "w-6 h-6" })),
                        element("span", { className: "font-bold text-slate-800 text-sm" }, "Take Photo / Upload Image"),
                        element("span", { className: "text-slate-400 text-[11px] mt-0.5" }, "Supports JPG, PNG, WEBP from mobile camera or desktop"),
                        element("input", { type: "file", accept: "image/*", capture: "environment", className: "sr-only focus:not-sr-only", onChange: handleFileCapture }))))),
                element("p",{role:"status",lang},isScanning?copy.PENDING:copy[scanResult?.verdict||'UNAVAILABLE'],
                    scanResult?.width?' · '+scanResult.width+' × '+scanResult.height+' px · '+scanResult.perceptualHash:''),
                element("div", { className: "p-3.5 bg-slate-50 rounded-xl border border-slate-200 space-y-2" },
                    element("div", { className: "flex items-center justify-between" },
                        element("div", { className: "flex items-center gap-1.5" },
                            element(MapPin, { className: "w-4 h-4 text-blue-600" }),
                            element("span", { className: "font-semibold text-slate-800" }, "GPS Geofence Verification")),
                        element("div", { className: "flex items-center gap-1.5" },
                            element("span",{role:"status",lang},gpsData?'GPS':copy[gpsStatus]),
                            element("button", { type: "button", onClick: handleAcquireGps, disabled: gpsLoading, className: "px-2.5 py-1 bg-blue-50 text-blue-700 border border-blue-200 rounded-lg text-xs font-semibold hover:bg-blue-100 disabled:opacity-50" }, gpsLoading ? 'Acquiring...' : copy.gps))),
                    gpsData && (element("div", { className: "grid grid-cols-2 gap-2 text-[11px] pt-1" },
                        element("div", null,
                            element("span", { className: "text-slate-500" }, "Coordinates: "),
                            element("span", { className: "font-mono font-bold text-slate-800" },
                                gpsData.lat.toFixed(5),
                                ", ",
                                gpsData.lng.toFixed(5))),
                        element("div", null,
                            element("span", { className: "text-slate-500" }, "Accuracy: "),
                            element("span", { className: "font-mono font-bold text-slate-800" },
                                "\u00B1",
                                gpsData.accuracy.toFixed(1),
                                "m CEP")),
                        element("div", { className: "col-span-2 pt-1" }, renderGeofenceBadge(gpsStatus, gpsData.accuracy))))),
                element("div", { className: "p-3 bg-slate-50 rounded-xl border border-slate-200 flex items-center justify-between text-xs" },
                    element("div", { className: "flex items-center gap-2" },
                        element(Compass, { className: "w-4 h-4 text-slate-500" }),
                        element("div", null,
                            element("p", { className: "font-semibold text-slate-800" }, "Device Sensors & Attestation"),
                            element("p", { className: "text-[10px] text-slate-400" },
                                sensorOrientation?Object.values(sensorOrientation).join('° / ')+'°':copy['DeviceOrientationEvent' in window?'UNAVAILABLE':'UNSUPPORTED']))),
                    element("span", {className:"font-semibold"}, "Unattested")),
                element("div", null,
                    element("label", { className: "block font-semibold text-slate-800 mb-1" }, "Field Inspection Notes"),
                    element("textarea", { "aria-label":"Field inspection notes",value: description, onChange: (e) => setDescription(e.target.value), rows: 2, placeholder: "Enter details on excavation condition, depth markers, barricades...", className: "w-full bg-white border border-slate-300 rounded-lg p-2.5 text-xs focus:ring-1 focus:ring-blue-500 outline-none" })))))));
};
