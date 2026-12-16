import {element,Fragment,localSignal,derive,observe,stable,reference,authState,themeState} from "../../view";
import { routeNavigate } from '../../navigation';
import { HardHat, ExternalLink, AlertCircle, CheckCircle2, Clock } from "../../icons";
export const VendorWorkloadTable = ({ vendors }) => {
    const navigate = routeNavigate();
    if (vendors.length === 0) {
        return (element("div", { className: "bg-white rounded-xl p-5 border border-surface-border shadow-card flex flex-col items-center justify-center h-80 text-center" },
            element(HardHat, { className: "w-8 h-8 text-ink-muted mb-2" }),
            element("p", { className: "font-semibold text-sm text-ink-primary" }, "No Contractors Found"),
            element("p", { className: "text-xs text-ink-secondary mt-1" }, "No active vendors match the current scope or user role permissions.")));
    }
    return (element("div", { className: "bg-white rounded-xl p-5 border border-surface-border shadow-card flex flex-col justify-between" },
        element("div", { className: "flex items-center justify-between pb-3 mb-3 border-b border-surface-border" },
            element("div", null,
                element("h3", { className: "font-bold text-sm text-ink-primary flex items-center gap-2" },
                    element(HardHat, { className: "w-4 h-4 text-amber-600" }),
                    "Contractor workload"),
                element("p", { className: "text-xs text-ink-secondary" }, "Based on assigned work.")),
            element("span", { className: "text-xs font-mono font-semibold px-2 py-0.5 rounded bg-amber-50 text-amber-800 border border-amber-200" },
                vendors.length,
                " Contractors")),
        element("div", { className: "overflow-x-auto" },
            element("table", { className: "w-full text-left border-collapse text-xs" },
                element("thead", null,
                    element("tr", { className: "bg-slate-50 text-ink-secondary border-b border-slate-200" },
                        element("th", { className: "py-2.5 px-3 font-semibold" }, "Vendor Code"),
                        element("th", { className: "py-2.5 px-3 font-semibold" }, "Contractor / Company Name"),
                        element("th", { className: "py-2.5 px-3 font-semibold" }, "Service Categories"),
                        element("th", { className: "py-2.5 px-2 font-semibold text-center text-blue-700" }, "Active Workload"),
                        element("th", { className: "py-2.5 px-2 font-semibold text-center text-amber-700" }, "Pending"),
                        element("th", { className: "py-2.5 px-2 font-semibold text-center text-rose-700" }, "Blocked"),
                        element("th", { className: "py-2.5 px-2 font-semibold text-center text-emerald-700" }, "Done"),
                        element("th", { className: "py-2.5 px-3 font-semibold text-right" }, "Workload Level"))),
                element("tbody", { className: "divide-y divide-slate-100" }, vendors.map((v) => {
                    const workloadLevel = v.currentWorkload >= 5
                        ? { label: 'High Load', bg: 'bg-amber-50 text-amber-700 border-amber-200' }
                        : v.currentWorkload > 0
                            ? { label: 'Active', bg: 'bg-blue-50 text-blue-700 border-blue-200' }
                            : { label: 'Available', bg: 'bg-slate-100 text-slate-700 border-slate-200' };
                    return (element("tr", { key: v.vendorId, onClick: () => navigate(`/vendors/${v.vendorId}`), className: "hover:bg-slate-50/80 transition-colors cursor-pointer group" },
                        element("td", { className: "py-2.5 px-3 font-mono font-bold text-navy-800 group-hover:text-blue-600 flex items-center gap-1" },
                            v.vendorCode,
                            element(ExternalLink, { className: "w-3 h-3 opacity-0 group-hover:opacity-100 transition-opacity" })),
                        element("td", { className: "py-2.5 px-3" },
                            element("div", { className: "font-semibold text-ink-primary" }, v.companyName),
                            element("div", { className: "text-[11px] text-ink-muted" },
                                "Contact: ",
                                v.contactPerson)),
                        element("td", { className: "py-2.5 px-3 max-w-[200px]" },
                            element("div", { className: "flex flex-wrap gap-1" },
                                v.serviceCategories && v.serviceCategories.length > 0 ? (v.serviceCategories.slice(0, 2).map((cat, idx) => (element("span", { key: idx, className: "text-[10px] px-1.5 py-0.5 rounded bg-slate-100 text-slate-700 border border-slate-200 truncate" }, cat)))) : (element("span", { className: "text-[10px] text-ink-muted" }, "General Civil")),
                                v.serviceCategories && v.serviceCategories.length > 2 && (element("span", { className: "text-[10px] text-ink-muted" },
                                    "+",
                                    v.serviceCategories.length - 2,
                                    " more")))),
                        element("td", { className: "py-2.5 px-2 text-center font-mono font-bold text-blue-700 text-sm" }, v.activeAssignments),
                        element("td", { className: "py-2.5 px-2 text-center font-mono text-amber-700" }, v.pendingAcceptance > 0 ? (element("span", { className: "inline-flex items-center gap-0.5 font-bold" },
                            element(Clock, { className: "w-3 h-3 text-amber-500" }),
                            v.pendingAcceptance)) : ('-')),
                        element("td", { className: "py-2.5 px-2 text-center font-mono text-rose-700" }, v.blockedAssignments > 0 ? (element("span", { className: "inline-flex items-center gap-0.5 font-bold" },
                            element(AlertCircle, { className: "w-3 h-3 text-rose-500" }),
                            v.blockedAssignments)) : ('-')),
                        element("td", { className: "py-2.5 px-2 text-center font-mono text-emerald-700" }, v.completedAssignments > 0 ? (element("span", { className: "inline-flex items-center gap-0.5 font-bold" },
                            element(CheckCircle2, { className: "w-3 h-3 text-emerald-500" }),
                            v.completedAssignments)) : ('-')),
                        element("td", { className: "py-2.5 px-3 text-right" },
                            element("span", { className: `inline-block px-2 py-0.5 rounded-full text-[10px] font-bold border ${workloadLevel.bg}` }, workloadLevel.label))));
                }))))));
};
