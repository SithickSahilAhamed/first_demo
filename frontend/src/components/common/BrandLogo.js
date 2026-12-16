import {element} from "../../view";
export const BrandLogo = ({ size = 'md', showText = true, showTagline = false, theme = 'dark', className = '', }) => {
    const iconDimensions = {
        xs: 'w-6 h-6',
        sm: 'w-8 h-8',
        md: 'w-10 h-10',
        lg: 'w-12 h-12',
        xl: 'w-16 h-16',
    }[size];
    const titleSizes = {
        xs: 'text-xs',
        sm: 'text-sm',
        md: 'text-base',
        lg: 'text-xl',
        xl: 'text-2xl',
    }[size];
    const isDark = theme === 'dark';
    return (element("div", { className: `inline-flex items-center gap-3 ${className}` },
        element("div", { className: `${iconDimensions} relative shrink-0 flex items-center justify-center` },
            element("img", {
                src: "/infrapulse.svg",
                alt: "",
                className: "w-full h-full drop-shadow-sm transition-transform duration-200 hover:scale-105"
            })),
        showText && (element("div", { className: "flex flex-col justify-center leading-tight" },
            element("div", { className: "flex items-center gap-1.5" },
                element("span", { className: `font-black tracking-tight ${titleSizes} ${isDark ? 'text-white' : 'text-[#10243A]'}` }, "InfraPulse"),
                element("span", { className: `font-extrabold text-[10px] tracking-wider px-1.5 py-0.5 rounded-md font-mono border ${isDark
                        ? 'bg-gradient-to-r from-blue-500/20 to-emerald-500/20 text-blue-300 border-blue-500/30 shadow-[0_0_8px_rgba(20,184,166,0.25)]'
                        : 'bg-blue-50 text-[#2563EB] border-blue-200/90 shadow-2xs'}` }, "AI")),
            showTagline && (element("span", { className: `text-[9.5px] font-semibold tracking-wider uppercase mt-0.5 ${isDark ? 'text-slate-400' : 'text-slate-500'}` }, "Infrastructure Operations"))))));
};
