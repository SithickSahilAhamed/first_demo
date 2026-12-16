import {element,Fragment,localSignal,derive,observe,stable,reference,authState,themeState} from "../../view";
export const PageHeader = ({ title, subtitle, badge, actions, }) => {
    return (element("div", { className: "ip-heading flex flex-col xl:flex-row xl:items-center justify-between gap-4 pb-6 border-b border-surface-border mb-6" },
        element("div", { className: "min-w-0" },
            element("div", { className: "flex items-center gap-3 flex-wrap" },
                element("h1", { className: "text-2xl font-bold tracking-tight text-ink-primary" }, title),
                badge),
            subtitle && (element("p", { className: "text-sm text-ink-secondary mt-1 max-w-3xl" }, subtitle))),
        actions && (element("div", { className: "flex items-center gap-2.5 flex-wrap min-w-0 max-w-full" }, actions))));
};
