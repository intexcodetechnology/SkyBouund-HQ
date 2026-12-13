import {
    useEffect,
    useLayoutEffect,
    useState,
    useSyncExternalStore,
} from 'react';

const preferenceKey = (userId: number) =>
    'skybound.sidebar.collapsed.user.' + userId;
const mobileQuery = '(max-width: 640px)';
const defaultCollapsed = () =>
    window.matchMedia('(min-width: 641px) and (max-width: 1000px)').matches;

function initialCollapsed(userId: number): boolean {
    const key = preferenceKey(userId);
    if (typeof window === 'undefined') return false;
    const initial = document.documentElement.dataset.sidebarCollapsed;
    if (
        document.documentElement.dataset.sidebarUser === String(userId) &&
        (initial === 'true' || initial === 'false')
    )
        return initial === 'true';
    try {
        let value = localStorage.getItem(key);
        if (
            value === null &&
            !localStorage.getItem('skybound.sidebar.legacy-owner')
        ) {
            const legacy = localStorage.getItem('skybound.sidebar.collapsed');
            if (legacy === 'true' || legacy === 'false') {
                value = legacy;
                localStorage.setItem(key, value);
                localStorage.setItem(
                    'skybound.sidebar.legacy-owner',
                    String(userId),
                );
            }
        }
        if (value === 'true' || value === 'false') return value === 'true';
    } catch {
        /* Keep the sidebar usable without browser storage. */
    }
    return defaultCollapsed();
}
function subscribeMobile(listener: () => void) {
    const query = window.matchMedia(mobileQuery);
    query.addEventListener('change', listener);
    return () => query.removeEventListener('change', listener);
}

export function useSidebarCollapse(userId: number) {
    const key = preferenceKey(userId);
    const [collapsed, setCollapsed] = useState(() => initialCollapsed(userId));
    useLayoutEffect(() => {
        setCollapsed(initialCollapsed(userId));
        document.documentElement.dataset.sidebarUser = String(userId);
    }, [userId]);
    const mobile = useSyncExternalStore(
        subscribeMobile,
        () => window.matchMedia(mobileQuery).matches,
        () => false,
    );
    useEffect(() => {
        document.documentElement.dataset.sidebarCollapsed = String(collapsed);
    }, [collapsed]);
    useEffect(() => {
        const sync = (event: StorageEvent) => {
            if (event.key !== key && event.key !== null) return;
            const next =
                event.newValue === 'true' ||
                (event.newValue !== 'false' && defaultCollapsed());
            document.documentElement.dataset.sidebarCollapsed = String(next);
            setCollapsed(next);
        };
        window.addEventListener('storage', sync);
        return () => window.removeEventListener('storage', sync);
    }, [key]);
    function toggle() {
        const next = !collapsed;
        document.documentElement.dataset.sidebarCollapsed = String(next);
        setCollapsed(next);
        try {
            localStorage.setItem(key, String(next));
        } catch {
            /* Session-only fallback. */
        }
    }
    return { collapsed, mobile, toggle };
}
