import {element,Fragment,localSignal,derive,observe,stable,reference,authState,themeState} from "../view";
const STORAGE_KEY = 'color-scheme';
const getSystemTheme = () => {
    if (typeof window === 'undefined' || !window.matchMedia)
        return 'light';
    return window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
};
const readStoredPreference = () => {
    try {
        const val = localStorage.getItem(STORAGE_KEY);
        if (val === 'light' || val === 'dark' || val === 'system')
            return val;
    }
    catch {
        // Ignore storage access errors cleanly
    }
    return 'light';
};
const applyThemeToDom = (preference, resolved) => {
    if (typeof document === 'undefined')
        return;
    const meta = document.querySelector('meta[name="color-scheme"]');
    if (meta) {
        meta.setAttribute('content', preference === 'system' ? 'light dark' : preference);
    }
    const root = document.documentElement;
    root.classList.toggle('dark', resolved === 'dark');
    root.setAttribute('data-theme', resolved);
    root.setAttribute('data-theme-preference', preference);
};
export function buildTheme() {
    const [preference, setPreference] = localSignal(() => readStoredPreference());
    const [systemTheme, setSystemTheme] = localSignal(() => getSystemTheme());
    const resolvedTheme = preference === 'system' ? systemTheme : preference;
    // Sync DOM attributes & <meta name="color-scheme"> whenever resolved theme changes
    observe(() => {
        applyThemeToDom(preference, resolvedTheme);
    }, [preference, resolvedTheme]);
    // Watch OS system color-scheme changes
    observe(() => {
        if (typeof window === 'undefined' || !window.matchMedia)
            return;
        const mql = window.matchMedia('(prefers-color-scheme: dark)');
        const handleChange = (e) => {
            setSystemTheme(e.matches ? 'dark' : 'light');
        };
        if (mql.addEventListener) {
            mql.addEventListener('change', handleChange);
            return () => mql.removeEventListener('change', handleChange);
        }
        return undefined;
    }, []);
    // Keep multiple open browser tabs in sync
    observe(() => {
        const handleStorage = (e) => {
            if (e.key === STORAGE_KEY) {
                setPreference(e.newValue === 'system' || e.newValue === 'dark' ? e.newValue : 'light');
            }
        };
        window.addEventListener('storage', handleStorage);
        return () => window.removeEventListener('storage', handleStorage);
    }, []);
    const setTheme = stable((next) => {
        setPreference(next);
        try {
            localStorage.setItem(STORAGE_KEY, next);
        }
        catch {
            // Proceed even if storage persistence is blocked
        }
    }, []);
    const toggleTheme = stable(() => {
        const target = resolvedTheme === 'dark' ? 'light' : 'dark';
        if (target === systemTheme) {
            setTheme('system');
        }
        else {
            setTheme(target);
        }
    }, [resolvedTheme, systemTheme, setTheme]);
    return {
        preference,
        resolvedTheme,
        systemTheme,
        setTheme,
        toggleTheme,
    };
}
