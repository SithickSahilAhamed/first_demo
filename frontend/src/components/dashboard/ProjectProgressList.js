import {grantFor,projectLink} from '../../auth/projectDuties';
import {element,Fragment,localSignal,derive,observe,stable,reference,authState,themeState} from "../../view";
import { Link } from '../../navigation';
import { FolderKanban, ArrowRight, UserCheck, MapPin, AlertCircle, CheckCircle2 } from "../../icons";
export const ProjectProgressList = ({ projects }) => {

    if (projects.length === 0) {
        return (element("div", { className: "bg-white rounded-xl p-5 border border-surface-border shadow-card flex flex-col items-center justify-center h-80 text-center" },
            element(FolderKanban, { className: "w-8 h-8 text-ink-muted mb-2" }),
            element("p", { className: "font-semibold text-sm text-ink-primary" }, "No Projects Found"),
            element("p", { className: "text-xs text-ink-secondary mt-1" }, "No accessible infrastructure projects match the selected scope.")));
    }
    return (element("div", { className: "bg-white rounded-xl p-5 border border-surface-border shadow-card flex flex-col h-full" },
        element("div", { className: "flex items-center justify-between pb-3 mb-3 border-b border-surface-border" },
            element("div", null,
                element("h3", { className: "font-bold text-sm text-ink-primary flex items-center gap-2" },
                    element(FolderKanban, { className: "w-4 h-4 text-blue-600" }),
                    "Project progress"),
                element("p", { className: "text-xs text-ink-secondary" }, "Completed assignments, excluding cancellations")),
            element("span", { className: "text-xs font-mono font-semibold px-2 py-0.5 rounded bg-blue-50 text-blue-700 border border-blue-200" },
                projects.length,
                projects.length===1?" project":" projects")),
        element("div", { className: "space-y-3.5 overflow-y-auto max-h-[320px] pr-1" }, projects.map((p) => {
            const isNotStarted = p.totalAssignments === 0;
            return (element(Link, { key:p.projectId, to:`/projects/${p.projectId}`, className: "block p-3.5 rounded-lg border border-slate-200/80 hover:border-blue-400 bg-slate-50/50 hover:bg-white transition-all cursor-pointer group shadow-sm" },
                element("div", { className: "flex items-start justify-between gap-3 mb-2" },
                    element("div", null,
                        element("div", { className: "flex flex-wrap items-center gap-2" },
                            element("span", { className: "font-mono text-xs font-bold text-blue-700 bg-blue-50 px-1.5 py-0.5 rounded border border-blue-100" }, p.projectCode),
                            element("h4", { className: "font-bold text-sm text-ink-primary group-hover:text-blue-700 transition-colors" }, p.projectName)),
                        element("div", { className: "flex flex-wrap items-center gap-4 text-[11px] text-ink-muted mt-1" },
                            element("span", { className: "flex items-center gap-1" },
                                element(MapPin, { className: "w-3 h-3 text-slate-400" }),
                                p.location),
                            element("span", { className: "flex items-center gap-1" },
                                element(UserCheck, { className: "w-3 h-3 text-slate-400" }),
                                "PM: ",
                                p.projectManagerName))),
                    element("div", { className: "text-right shrink-0" },
                        element("span", { className: "text-sm font-bold font-mono text-ink-primary group-hover:text-blue-600 transition-colors" }, isNotStarted ? 'Not started' : `${p.completionPercentage}%`),
                        element("div", { className: "text-[10px] text-ink-muted flex items-center justify-end gap-1 group-hover:text-blue-600" },
                            element("span", null, "View project"),
                            element(ArrowRight, { className: "w-3 h-3 group-hover:translate-x-0.5 transition-transform" })))),
                element("div", { className: "w-full h-2 rounded-full bg-slate-200 overflow-hidden mb-2" },
                    element("div", { className: "h-full rounded-full bg-gradient-to-r from-blue-600 to-blue-500 transition-all duration-500", style: { width: `${Math.min(100, Math.max(0, p.completionPercentage))}%` } })),
                element("div", { className: "grid grid-cols-4 gap-2 text-[10px] text-center pt-1 border-t border-slate-200/60 font-mono" },
                    element("div", { className: "bg-white py-1 px-1.5 rounded border border-slate-100" },
                        element("span", { className: "text-ink-muted block text-[9px] uppercase font-sans" }, "Total"),
                        element("span", { className: "font-bold text-ink-primary" }, p.totalAssignments)),
                    element("div", { className: "bg-emerald-50/60 py-1 px-1.5 rounded border border-emerald-100 text-emerald-800" },
                        element("span", { className: "text-emerald-600 block text-[9px] uppercase font-sans flex items-center justify-center gap-0.5" },
                            element(CheckCircle2, { className: "w-2.5 h-2.5" }),
                            " Done"),
                        element("span", { className: "font-bold" }, p.completedAssignments)),
                    element("div", { className: "bg-blue-50/70 py-1 px-1.5 rounded border border-blue-100 text-blue-800" },
                        element("span", { className: "text-blue-600 block text-[9px] uppercase font-sans" }, "In progress"),
                        element("span", { className: "font-bold" }, p.inProgressAssignments)),
                    element("div", { className: `py-1 px-1.5 rounded border ${p.blockedAssignments > 0
                            ? 'bg-rose-50/60 border-rose-200 text-rose-700 font-bold'
                            : 'bg-white border-slate-100 text-ink-muted'}` },
                        element("span", { className: "block text-[9px] uppercase font-sans flex items-center justify-center gap-0.5" },
                            p.blockedAssignments > 0 && element(AlertCircle, { className: "w-2.5 h-2.5 text-rose-600" }),
                            "Blocked"),
                        element("span", null, p.blockedAssignments)))));
        })),
        projects.length===1&&element("nav",{className:"ip-project-next","aria-label":"Work on this project"},
            [['orders','Review work orders'],['reservations','Check reservations'],['execution','Dispatch & progress']].map(([path,text])=>
                grantFor(authState(),path,projects[0].projectId)&&element(Link,{key:path,to:projectLink(path,grantFor(authState(),path,projects[0].projectId))},text,element(ArrowRight,{size:16}))))));
};
