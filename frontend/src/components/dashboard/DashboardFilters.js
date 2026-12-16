import {element,Fragment,localSignal,derive,observe,stable,reference,authState,themeState} from "../../view";

import { Search, Filter, RotateCcw, Calendar, Building, MapPin, Briefcase, Layers, ChevronDown, } from "../../icons";
const WORK_TYPES = [
    { value: 'TRENCHING', label: 'Trenching' },
    { value: 'UNDERGROUND_CABLE_INSTALLATION', label: 'Underground Cable' },
    { value: 'BACKFILLING', label: 'Backfilling' },
    { value: 'ROAD_RESURFACING', label: 'Road Resurfacing' },
    { value: 'FINAL_INSPECTION', label: 'Final Inspection' },
];
const STATUSES = [
    { value: 'ASSIGNED', label: 'Assigned' },
    { value: 'ACCEPTED', label: 'Accepted' },
    { value: 'IN_PROGRESS', label: 'In Progress' },
    { value: 'SUBMITTED_FOR_REVIEW', label: 'Awaiting Review' },
    { value: 'COMPLETED', label: 'Completed' },
    { value: 'REJECTED', label: 'Rejected' },
    { value: 'CANCELLED', label: 'Cancelled' },
];
export const DashboardFilters = ({ filters, projects, onApplyFilters, onClearFilters, activeCount, }) => {
    const [isOpen, setIsOpen] = localSignal(false);
    const [localFilters, setLocalFilters] = localSignal(filters);
    const handleChange = (key, value) => {
        setLocalFilters((prev) => ({
            ...prev,
            [key]: value === 'ALL' || value === '' ? undefined : value,
        }));
    };
    const handleApply = (e) => {
        e.preventDefault();
        onApplyFilters(localFilters);
    };
    const handleReset = () => {
        setLocalFilters({});
        onClearFilters();
    };
    return (element("div", { className: "ip-filter bg-white rounded-2xl border border-slate-200/90 shadow-[0_2px_10px_rgba(15,23,42,0.03)] mb-6" },
        element("form", { onSubmit: handleApply, className: "p-3.5 flex flex-wrap items-center justify-between gap-3" },
            element("div", { className: "flex items-center gap-3 flex-1 min-w-[260px]" },
                element("div", { className: "relative flex-1" },
                    element(Search, { className: "w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" }),
                    element("input", { type: "text", 'aria-label':'Search assignments, contractors or zones', placeholder: "Search assignments, contractors or zones" , value: localFilters.search || '', onChange: (e) => handleChange('search', e.target.value), className: "w-full text-xs pl-9 pr-3 py-2 rounded-xl border border-slate-200 bg-slate-50/70 focus:bg-white focus:outline-none focus:border-[#2563EB] focus:ring-2 focus:ring-blue-500/15 font-medium text-slate-900" })),
                element("div", { className: "flex items-center gap-1.5 border border-slate-200 rounded-lg px-2.5 py-1.5 bg-slate-50 text-xs text-ink-primary" },
                    element(Building, { className: "w-3.5 h-3.5 text-slate-400 shrink-0" }),
                    element("select", { 'aria-label':'Filter dashboard by project', value: localFilters.projectId || 'ALL', onChange: (e) => {
                            handleChange('projectId', e.target.value);
                            onApplyFilters({ ...localFilters, projectId: e.target.value === 'ALL' ? undefined : e.target.value });
                        }, className: "bg-transparent font-medium focus:outline-none cursor-pointer max-w-[140px] truncate" },
                        element("option", { value: "ALL" }, "All Projects"),
                        projects.map((p) => (element("option", { key: p.id, value: p.id },
                            p.code,
                            " - ",
                            p.name)))))),
            element("div", { className: "flex items-center gap-2" },
                element("button", { type: "button", onClick: () => setIsOpen(!isOpen), className: `flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-semibold border transition-all ${isOpen || activeCount > 0
                        ? 'bg-blue-50 text-[#1D4ED8] border-blue-300'
                        : 'bg-white text-slate-600 border-slate-200 hover:bg-slate-50'}` },
                    element(Filter, { className: "w-3.5 h-3.5" }),
                    element("span", null, "Filters"),
                    activeCount > 0 && (element("span", { className: "w-4 h-4 rounded-full bg-[#2563EB] text-white text-[10px] font-bold flex items-center justify-center" }, activeCount)),
                    element(ChevronDown, { className: `w-3.5 h-3.5 transition-transform ${isOpen ? 'rotate-180' : ''}` })),
                element("button", { type: "submit", className: "px-4 py-2 bg-[#2563EB] hover:bg-[#1D4ED8] text-white text-xs font-semibold rounded-xl shadow-[0_2px_8px_rgba(37,99,235,0.24)] transition-all" }, "Apply"),
                activeCount > 0 && (element("button", { type: "button", onClick: handleReset, className: "flex items-center gap-1 px-2.5 py-2 text-xs font-semibold text-rose-600 hover:bg-rose-50 rounded-lg transition-all", title: "Clear all filters" },
                    element(RotateCcw, { className: "w-3.5 h-3.5" }),
                    element("span", { className: "hidden md:inline" }, "Reset"))))),
        isOpen && (element("div", { className: "p-4 border-t border-slate-100 bg-slate-50/60 grid grid-cols-1 sm:grid-cols-2 md:grid-cols-4 gap-3 text-xs" },
            element("div", null,
                element("label", { className: "block text-[11px] font-semibold text-ink-secondary mb-1 flex items-center gap-1" },
                    element(MapPin, { className: "w-3 h-3 text-slate-400" }),
                    "PIN Code Corridor"),
                element("input", { type: "text", placeholder: "e.g. 600040, 560001", value: localFilters.pincode || '', onChange: (e) => handleChange('pincode', e.target.value), className: "w-full px-2.5 py-1.5 rounded-lg border border-slate-200 bg-white focus:outline-none focus:border-blue-500 font-mono" })),
            element("div", null,
                element("label", { className: "block text-[11px] font-semibold text-ink-secondary mb-1 flex items-center gap-1" },
                    element(Briefcase, { className: "w-3 h-3 text-slate-400" }),
                    "Work Type Category"),
                element("select", { value: localFilters.workType || 'ALL', onChange: (e) => handleChange('workType', e.target.value), className: "w-full px-2.5 py-1.5 rounded-lg border border-slate-200 bg-white focus:outline-none focus:border-blue-500 cursor-pointer" },
                    element("option", { value: "ALL" }, "All Work Types"),
                    WORK_TYPES.map((wt) => (element("option", { key: wt.value, value: wt.value }, wt.label))))),
            element("div", null,
                element("label", { className: "block text-[11px] font-semibold text-ink-secondary mb-1 flex items-center gap-1" },
                    element(Layers, { className: "w-3 h-3 text-slate-400" }),
                    "Assignment Status"),
                element("select", { value: localFilters.status || 'ALL', onChange: (e) => handleChange('status', e.target.value), className: "w-full px-2.5 py-1.5 rounded-lg border border-slate-200 bg-white focus:outline-none focus:border-blue-500 cursor-pointer" },
                    element("option", { value: "ALL" }, "All Lifecycle Statuses"),
                    STATUSES.map((st) => (element("option", { key: st.value, value: st.value }, st.label))))),
            element("div", null,
                element("label", { className: "block text-[11px] font-semibold text-ink-secondary mb-1 flex items-center gap-1" },
                    element(Calendar, { className: "w-3 h-3 text-slate-400" }),
                    "Time Horizon"),
                element("select", { value: localFilters.dateRange || 'ALL', onChange: (e) => {
                        const range = e.target.value;
                        let start = undefined;
                        const now = new Date();
                        if (range === 'TODAY') {
                            start = now.toISOString().split('T')[0];
                        }
                        else if (range === '7_DAYS') {
                            const d = new Date();
                            d.setDate(d.getDate() - 7);
                            start = d.toISOString().split('T')[0];
                        }
                        else if (range === '30_DAYS') {
                            const d = new Date();
                            d.setDate(d.getDate() - 30);
                            start = d.toISOString().split('T')[0];
                        }
                        setLocalFilters((prev) => ({
                            ...prev,
                            dateRange: range === 'ALL' ? undefined : range,
                            startDate: start,
                        }));
                    }, className: "w-full px-2.5 py-1.5 rounded-lg border border-slate-200 bg-white focus:outline-none focus:border-blue-500 cursor-pointer" },
                    element("option", { value: "ALL" }, "All Recorded Dates"),
                    element("option", { value: "TODAY" }, "Today Only"),
                    element("option", { value: "7_DAYS" }, "Last 7 Days"),
                    element("option", { value: "30_DAYS" }, "Last 30 Days")))))));
};
