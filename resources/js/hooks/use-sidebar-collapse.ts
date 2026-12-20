import {
    useEffect,
    useLayoutEffect,
    useState,
    useSyncExternalStore,
} from 'react';

const preferenceKey = (userId: number, role: string) =>
    `skybound.sidebar.collapsed.user.${userId}.role.${role}`;
const mobileQuery = '(width < 64rem)';
const defaultCollapsed = () => false;

function initialCollapsed(userId: number, role: string): boolean {
    const key = preferenceKey(userId, role);
    if (typeof window === 'undefined') return false;
    const initial = document.documentElement.dataset.sidebarCollapsed;
    if (
        document.documentElement.dataset.sidebarUser === String(userId) &&
        document.documentElement.dataset.sidebarRole === role &&
        (initial === 'true' || initial === 'false')
    )
        return initial === 'true';
    try {
        let value = localStorage.getItem(key);
        // Carry forward the existing account preference once, then save each role independently.
        if (value === null) {
            value = localStorage.getItem('skybound.sidebar.collapsed.user.' + userId);
            if (value === 'true' || value === 'false') localStorage.setItem(key, value);
        }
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

export function useSidebarCollapse(userId: number, role: string) {
    const key = preferenceKey(userId, role);
    const [collapsed, setCollapsed] = useState(() => initialCollapsed(userId, role));
    useLayoutEffect(() => {
        setCollapsed(initialCollapsed(userId, role));
        document.documentElement.dataset.sidebarUser = String(userId);
        document.documentElement.dataset.sidebarRole = role;
    }, [userId, role]);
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
