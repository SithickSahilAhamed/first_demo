import {element,Fragment,localSignal,derive,observe,stable,reference,authState,themeState} from "../../view";
import { routeNavigate } from '../../navigation';
import { Clock, UserCheck, CheckCircle2, ShieldAlert, FolderKanban, HardHat, MapPin, ChevronDown } from "../../icons";
export const RecentActivityTimeline = ({ events, totalElements, hasMore, onLoadMore, isLoadingMore, }) => {
    const navigate = routeNavigate();
    const getEventBadge = (eventType) => {
        switch (eventType) {
            case 'WORK_ASSIGNMENT_CREATED':
            case 'VENDOR_ASSOCIATED':
                return {
                    icon: element(UserCheck, { className: "w-3.5 h-3.5 text-blue-600" }),
                    bg: 'bg-blue-50 border-blue-200 text-blue-800',
                };
            case 'VENDOR_ACCEPTED_ASSIGNMENT':
            case 'WORK_STARTED':
                return {
                    icon: element(HardHat, { className: "w-3.5 h-3.5 text-blue-600" }),
                    bg: 'bg-blue-50 border-blue-200 text-blue-800',
                };
            case 'WORK_COMPLETED':
            case 'PREREQUISITE_RELEASED':
                return {
                    icon: element(CheckCircle2, { className: "w-3.5 h-3.5 text-emerald-600" }),
                    bg: 'bg-emerald-50 border-emerald-200 text-emerald-800',
                };
            case 'PREREQUISITE_RELEASE_REJECTED':
            case 'ASSIGNMENT_VALIDATION_BLOCKED':
            case 'SCHEDULING_CONFLICT_DETECTED':
            case 'VENDOR_REJECTED_ASSIGNMENT':
                return {
                    icon: element(ShieldAlert, { className: "w-3.5 h-3.5 text-rose-600" }),
                    bg: 'bg-rose-50 border-rose-200 text-rose-800',
                };
            case 'PROJECT_CREATED':
                return {
                    icon: element(FolderKanban, { className: "w-3.5 h-3.5 text-purple-600" }),
                    bg: 'bg-purple-50 border-purple-200 text-purple-800',
                };
            case 'WORK_ZONE_CREATED':
                return {
                    icon: element(MapPin, { className: "w-3.5 h-3.5 text-amber-600" }),
                    bg: 'bg-amber-50 border-amber-200 text-amber-800',
                };
            default:
                return {
                    icon: element(Clock, { className: "w-3.5 h-3.5 text-slate-600" }),
                    bg: 'bg-slate-50 border-slate-200 text-slate-800',
                };
        }
    };
    const formatRelativeTime = (timestamp) => {
        try {
            const date = new Date(timestamp);
            const now = new Date();
            const diffMs = now.getTime() - date.getTime();
            const diffSecs = Math.floor(diffMs / 1000);
            const diffMins = Math.floor(diffSecs / 60);
            const diffHours = Math.floor(diffMins / 60);
            const diffDays = Math.floor(diffHours / 24);
            if (diffSecs < 60)
                return 'Just now';
            if (diffMins < 60)
                return `${diffMins}m ago`;
            if (diffHours < 24)
                return `${diffHours}h ago`;
            if (diffDays < 7)
                return `${diffDays}d ago`;
            return date.toLocaleDateString(undefined, { month: 'short', day: 'numeric' });
        }
        catch {
            return timestamp;
        }
    };
    return (element("div", { className: "bg-white rounded-xl p-5 border border-surface-border shadow-card flex flex-col justify-between" },
        element("div", { className: "flex items-center justify-between pb-3 mb-3 border-b border-surface-border" },
            element("div", null,
                element("h3", { className: "font-bold text-sm text-ink-primary flex items-center gap-2" },
                    element(Clock, { className: "w-4 h-4 text-blue-600" }),
                    "Recent activity"),
                element("p", { className: "text-xs text-ink-secondary" }, "Project events in time order.")),
            element("span", { className: "text-xs font-mono font-semibold px-2 py-0.5 rounded bg-slate-100 text-slate-700" },
                totalElements,
                " Events")),
        events.length === 0 ? (element("div", { className: "text-center py-12 text-xs text-ink-muted" },
            element(Clock, { className: "w-6 h-6 text-slate-300 mx-auto mb-2" }),
            element("p", { className: "font-semibold text-ink-primary" }, "No Activity Recorded"),
            element("p", { className: "text-[11px] mt-0.5" }, "Audit events will appear as actions occur across projects and zones."))) : (element("div", { className: "relative pl-6 space-y-4 before:absolute before:left-2.5 before:top-2 before:bottom-2 before:w-0.5 before:bg-slate-200 max-h-[380px] overflow-y-auto pr-1" },
            events.map((ev) => {
                const badge = getEventBadge(ev.eventType);
                return (element("div", { key: ev.id, className: "relative group" },
                    element("div", { className: `absolute -left-6 top-0.5 w-5 h-5 rounded-full border flex items-center justify-center bg-white ${badge.bg}` }, badge.icon),
                    element("div", { className: "bg-slate-50/50 hover:bg-slate-50 p-2.5 rounded-lg border border-slate-200/60 transition-colors" },
                        element("div", { className: "flex items-start justify-between gap-2" },
                            element("div", { className: "flex items-center gap-2 flex-wrap" },
                                element("span", { className: "font-bold text-xs text-ink-primary" }, ev.eventTitle),
                                ev.assignmentCode && (element("button", { type: "button", onClick: () => {
                                        if (ev.assignmentCode || ev.entityType === 'WORK_ASSIGNMENT') {
                                            navigate(`/work-allocation/${ev.assignmentCode || ev.entityId}`);
                                        }
                                    }, className: "font-mono text-[10px] font-semibold text-blue-700 bg-blue-50 px-1.5 py-0.2 rounded border border-blue-200 hover:underline" }, ev.assignmentCode))),
                            element("span", { className: "text-[10px] font-mono text-ink-muted shrink-0" }, formatRelativeTime(ev.timestamp))),
                        element("p", { className: "text-xs text-ink-secondary mt-1 leading-relaxed" }, ev.summary),
                        element("div", { className: "flex items-center gap-3 text-[10px] text-ink-muted mt-2 pt-1.5 border-t border-slate-200/40 flex-wrap" },
                            element("span", null,
                                "Actor: ",
                                element("strong", null, ev.actorName),
                                " (",
                                ev.actorRole,
                                ")"),
                            ev.projectReference && (element("span", null,
                                "Project: ",
                                element("strong", null, ev.projectReference))),
                            ev.workZoneReference && (element("span", null,
                                "Zone: ",
                                element("strong", null, ev.workZoneReference)))))));
            }),
            hasMore && onLoadMore && (element("div", { className: "pt-2 text-center" },
                element("button", { type: "button", onClick: onLoadMore, disabled: isLoadingMore, className: "inline-flex items-center gap-1.5 text-xs font-semibold text-blue-700 bg-blue-50 hover:bg-blue-100 border border-blue-200 px-3 py-1.5 rounded-lg transition-colors" },
                    element(ChevronDown, { className: "w-3.5 h-3.5" }),
                    element("span", null, isLoadingMore ? 'Loading more events...' : 'Load Older Events'))))))));
};
