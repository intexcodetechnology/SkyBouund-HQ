import { useSyncExternalStore } from 'react';
import { router } from '@inertiajs/react';
import { toast } from 'sonner';
export type ResolvedAppearance = 'light' | 'dark';
export type Appearance = ResolvedAppearance | 'system';
export type ThemeContext = {
    scope: 'public' | 'authenticated';
    userId: number | null;
    preference: Appearance;
};
export type UseAppearanceReturn = {
    readonly appearance: Appearance;
    readonly resolvedAppearance: ResolvedAppearance;
    readonly updateAppearance: (mode: Appearance) => void;
};
declare global {
    interface Window {
        __SKYBOUND_THEME__?: ThemeContext;
    }
}
const listeners = new Set<() => void>();
const publicContext: ThemeContext = {
    scope: 'public',
    userId: null,
    preference: 'dark',
};
const serverSnapshot = {
    appearance: 'dark',
    resolvedAppearance: 'dark',
} as const;
let snapshot: {
    appearance: Appearance;
    resolvedAppearance: ResolvedAppearance;
} = serverSnapshot;
let context: ThemeContext = publicContext;
let initialized = false;
let revision = 0;
let saves = Promise.resolve();
const pending = new Map<number, number>();
const preferences = new Map<number, Appearance>();
const saved = new Map<number, Appearance>();
const valid = (value: unknown): value is Appearance =>
    value === 'light' || value === 'dark' || value === 'system';
const storageKey = (id: number) => `skybound.appearance.user.${id}`;
function cache(id: number, mode: Appearance) {
    try {
        localStorage.setItem(storageKey(id), mode);
    } catch {
        /* Database persistence remains available when storage is blocked. */
    }
}
function publish() {
    const mode =
        context.scope === 'authenticated' && context.userId !== null
            ? (preferences.get(context.userId) ?? context.preference)
            : 'dark';
    const resolved: ResolvedAppearance =
        mode === 'dark' ||
        (mode === 'system' &&
            window.matchMedia('(prefers-color-scheme: dark)').matches)
            ? 'dark'
            : 'light';
    document.documentElement.classList.toggle('dark', resolved === 'dark');
    document.documentElement.dataset.appearance = mode;
    document.documentElement.dataset.theme = resolved;
    document.documentElement.dataset.themeScope = context.scope;
    document.documentElement.style.colorScheme = resolved;
    if (
        snapshot.appearance !== mode ||
        snapshot.resolvedAppearance !== resolved
    ) {
        snapshot = { appearance: mode, resolvedAppearance: resolved };
        listeners.forEach((listener) => listener());
    }
}
export function configureTheme(next: ThemeContext): void {
    context = next;
    if (
        next.scope === 'authenticated' &&
        next.userId !== null &&
        !pending.has(next.userId)
    ) {
        const mode = valid(next.preference) ? next.preference : 'dark';
        preferences.set(next.userId, mode);
        saved.set(next.userId, mode);
        cache(next.userId, mode);
    }
    publish();
}
function updateAppearance(mode: Appearance) {
    if (
        !valid(mode) ||
        context.scope !== 'authenticated' ||
        context.userId === null
    )
        return;
    const id = context.userId;
    const version = ++revision;
    pending.set(id, version);
    preferences.set(id, mode);
    cache(id, mode);
    publish();
    // Serialize saves so fast clicks cannot let an older request overwrite a newer choice.
    saves = saves.then(async () => {
        try {
            const token = document.cookie
                .split('; ')
                .find((value) => value.startsWith('XSRF-TOKEN='))
                ?.slice('XSRF-TOKEN='.length);
            const response = await fetch('/settings/appearance', {
                method: 'PATCH',
                keepalive: true,
                credentials: 'same-origin',
                headers: {
                    'Content-Type': 'application/json',
                    Accept: 'application/json',
                    'X-Requested-With': 'XMLHttpRequest',
                    'X-XSRF-TOKEN': token ? decodeURIComponent(token) : '',
                },
                body: JSON.stringify({ appearance: mode, user_id: id }),
            });
            if (!response.ok) throw new Error('Appearance could not be saved.');
            saved.set(id, mode);
        } catch {
            if (pending.get(id) === version) {
                const previous = saved.get(id) ?? 'dark';
                preferences.set(id, previous);
                cache(id, previous);
                if (context.scope === 'authenticated' && context.userId === id)
                    toast.error(
                        'Your appearance could not be saved. Please try again.',
                    );
            }
        } finally {
            if (pending.get(id) === version) pending.delete(id);
            publish();
        }
    });
}
export function initializeTheme(): void {
    if (typeof window === 'undefined' || initialized) return;
    initialized = true;
    configureTheme(window.__SKYBOUND_THEME__ ?? publicContext);
    let loggingOut = false;
    router.on('before', (event) => {
        if (
            event.detail.visit.method !== 'post' ||
            event.detail.visit.url.pathname !== '/logout' ||
            pending.size === 0
        )
            return;
        event.preventDefault();
        if (loggingOut) return;
        loggingOut = true;
        void saves.then(() => {
            loggingOut = false;
            router.post('/logout');
        });
    });
    window
        .matchMedia('(prefers-color-scheme: dark)')
        .addEventListener('change', () => publish());
    window.addEventListener('storage', (event) => {
        if (
            context.scope !== 'authenticated' ||
            context.userId === null ||
            event.key !== storageKey(context.userId) ||
            !valid(event.newValue)
        )
            return;
        preferences.set(context.userId, event.newValue);
        publish();
    });
}
function subscribe(listener: () => void) {
    listeners.add(listener);
    return () => {
        listeners.delete(listener);
    };
}
export function useAppearance(): UseAppearanceReturn {
    const state = useSyncExternalStore(
        subscribe,
        () => snapshot,
        () => serverSnapshot,
    );
    return { ...state, updateAppearance };
}
