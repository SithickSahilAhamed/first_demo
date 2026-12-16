import {element,Fragment,localSignal,derive,observe,stable,reference,authState,themeState} from "../../view";

import { MapPin, Search, AlertCircle, CheckCircle2, Clock } from "../../icons";
export const WorkZoneTable = ({ workZones, onSelectZone, selectedZoneId, }) => {
    const [searchTerm, setSearchTerm] = localSignal('');
    const [statusFilter, setStatusFilter] = localSignal('ALL');
    const filteredZones = workZones.filter((z) => {
        const matchesSearch = searchTerm.trim() === '' ||
            z.zoneName.toLowerCase().includes(searchTerm.toLowerCase()) ||
            z.zoneCode.toLowerCase().includes(searchTerm.toLowerCase()) ||
            z.pincode.includes(searchTerm) ||
            z.locality.toLowerCase().includes(searchTerm.toLowerCase()) ||
            z.projectName.toLowerCase().includes(searchTerm.toLowerCase());
        const matchesStatus = statusFilter === 'ALL' || z.operationalStatus === statusFilter;
        return matchesSearch && matchesStatus;
    });
    return (element("div", { className: "bg-white rounded-xl p-5 border border-surface-border shadow-card flex flex-col justify-between" },
        element("div", { className: "flex flex-col sm:flex-row sm:items-center justify-between pb-3 mb-3 border-b border-surface-border gap-3" },
            element("div", null,
                element("h3", { className: "font-bold text-sm text-ink-primary flex items-center gap-2" },
                    element(MapPin, { className: "w-4 h-4 text-emerald-600" }),
                    "Work zone activity"),
                element("p", { className: "text-xs text-ink-secondary" }, "Check work by location or PIN.")),
            element("div", { className: "flex items-center gap-2" },
                element("div", { className: "relative" },
                    element(Search, { className: "w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2" }),
                    element("input", { type: "text", placeholder: "Filter zones, PIN...", value: searchTerm, onChange: (e) => setSearchTerm(e.target.value), className: "text-xs pl-8 pr-3 py-1.5 rounded-lg border border-slate-200 bg-slate-50 focus:bg-white focus:outline-none focus:border-blue-500 w-36 sm:w-44" })),
                element("select", { value: statusFilter, onChange: (e) => setStatusFilter(e.target.value), className: "text-xs px-2.5 py-1.5 rounded-lg border border-slate-200 bg-slate-50 text-ink-primary font-medium focus:outline-none cursor-pointer" },
                    element("option", { value: "ALL" }, "All Statuses"),
                    element("option", { value: "ACTIVE" }, "Active Work"),
                    element("option", { value: "BLOCKED" }, "Blocked"),
                    element("option", { value: "AVAILABLE" }, "Available")))),
        element("div", { className: "overflow-x-auto" },
            element("table", { className: "w-full text-left border-collapse text-xs" },
                element("thead", null,
                    element("tr", { className: "bg-slate-50 text-ink-secondary border-b border-slate-200" },
                        element("th", { className: "py-2.5 px-3 font-semibold" }, "Zone Code"),
                        element("th", { className: "py-2.5 px-3 font-semibold" }, "Zone Name & Locality"),
                        element("th", { className: "py-2.5 px-3 font-semibold" }, "PIN Code"),
                        element("th", { className: "py-2.5 px-3 font-semibold" }, "Project"),
                        element("th", { className: "py-2.5 px-2 font-semibold text-center" }, "Total"),
                        element("th", { className: "py-2.5 px-2 font-semibold text-center text-blue-700" }, "Active"),
                        element("th", { className: "py-2.5 px-2 font-semibold text-center text-rose-700" }, "Blocked"),
                        element("th", { className: "py-2.5 px-2 font-semibold text-center text-emerald-700" }, "Done"),
                        element("th", { className: "py-2.5 px-3 font-semibold text-right" }, "Status"))),
                element("tbody", { className: "divide-y divide-slate-100" }, filteredZones.length === 0 ? (element("tr", null,
                    element("td", { colSpan: 9, className: "text-center py-8 text-ink-muted" }, "No operational work zones matching the criteria."))) : (filteredZones.map((z) => {
                    const isSelected = selectedZoneId === z.workZoneId;
                    return (element("tr", { key: z.workZoneId, onClick: () => onSelectZone && onSelectZone(z), className: `hover:bg-slate-50/80 transition-colors cursor-pointer ${isSelected ? 'bg-blue-50/60 font-semibold' : ''}` },
                        element("td", { className: "py-2.5 px-3 font-mono font-bold text-navy-800" }, z.zoneCode),
                        element("td", { className: "py-2.5 px-3" },
                            element("div", { className: "font-medium text-ink-primary" }, z.zoneName),
                            element("div", { className: "text-[11px] text-ink-muted" }, z.locality)),
                        element("td", { className: "py-2.5 px-3 font-mono" },
                            element("span", { className: "px-1.5 py-0.5 rounded bg-slate-100 text-slate-700 font-semibold text-[11px]" }, z.pincode)),
                        element("td", { className: "py-2.5 px-3 max-w-[160px] truncate text-ink-secondary" }, z.projectName),
                        element("td", { className: "py-2.5 px-2 text-center font-mono font-medium text-ink-primary" }, z.totalAssignments),
                        element("td", { className: "py-2.5 px-2 text-center font-mono font-bold text-blue-700" }, z.activeWork),
                        element("td", { className: "py-2.5 px-2 text-center font-mono font-bold text-rose-700" }, z.blockedWork > 0 ? (element("span", { className: "inline-flex items-center gap-0.5 text-rose-600" },
                            element(AlertCircle, { className: "w-3 h-3" }),
                            " ",
                            z.blockedWork)) : ('-')),
                        element("td", { className: "py-2.5 px-2 text-center font-mono font-bold text-emerald-700" }, z.completedWork > 0 ? (element("span", { className: "inline-flex items-center gap-0.5 text-emerald-600" },
                            element(CheckCircle2, { className: "w-3 h-3" }),
                            " ",
                            z.completedWork)) : ('-')),
                        element("td", { className: "py-2.5 px-3 text-right" }, z.operationalStatus === 'BLOCKED' ? (element("span", { className: "inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold bg-rose-50 text-rose-700 border border-rose-200" },
                            element(AlertCircle, { className: "w-3 h-3" }),
                            " BLOCKED")) : z.operationalStatus === 'ACTIVE' ? (element("span", { className: "inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold bg-blue-50 text-blue-700 border border-blue-200" },
                            element("span", { className: "w-1.5 h-1.5 rounded-full bg-blue-500 animate-pulse" }),
                            "ACTIVE")) : (element("span", { className: "inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold bg-slate-100 text-slate-700 border border-slate-200" },
                            element(Clock, { className: "w-3 h-3 text-slate-500" }),
                            z.operationalStatus)))));
                })))))));
};
