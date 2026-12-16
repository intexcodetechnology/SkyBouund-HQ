import { Link, usePage } from '@inertiajs/react';
import { Menu, X } from 'lucide-react';
import { useEffect, useState, type ReactNode } from 'react';
import AppSidebar from '@/components/app-sidebar';
import { platformNavigation, subscriberNavigation } from '@/lib/app-navigation';
import { useSidebarCollapse } from '@/hooks/use-sidebar-collapse';
import { AppNavigationContext } from '@/hooks/use-app-navigation';
import { Button } from '@/components/ui/button';
import { useWorkspace, can } from '@/components/workspace';
import type { BreadcrumbItem, User } from '@/types';
import '../../css/workspace.css';
import '../../css/sidebar.css';
import '../../css/console.css';
// Workspace pages reached from other screens rather than the sidebar.
const pageTitles: Record<string, string> = {
    '/products': 'Product Catalog',
};
export default function AppLayout({
    children,
}: {
    children: ReactNode;
    breadcrumbs?: BreadcrumbItem[];
}) {
    const page = usePage<{ auth: { user: User; platformAdmin?: boolean } }>();
    const { workspace, flash } = useWorkspace();
    const [open, setOpen] = useState(false);
    const { collapsed, mobile, toggle } = useSidebarCollapse(
        page.props.auth.user.id,
    );
    useEffect(() => {
        if (!mobile) setOpen(false);
    }, [mobile]);
    useEffect(() => {
        if (!mobile || !open) return;
        const close = (event: KeyboardEvent) => {
            if (event.key === 'Escape') {
                setOpen(false);
                requestAnimationFrame(() =>
                    document
                        .getElementById('mobile-navigation-toggle')
                        ?.focus(),
                );
            }
        };
        window.addEventListener('keydown', close);
        return () => window.removeEventListener('keydown', close);
    }, [mobile, open]);
    const isPlatform = Boolean(page.props.auth.platformAdmin);
    const navigation = isPlatform ? platformNavigation : subscriberNavigation;
    const path = page.url.split('?')[0];
    const accountSettings = /^\/(settings|billing)(\/|$)/.test(path);
    const current = navigation.find(
        (n) =>
            (path === '/super-admin' ? '/platform' : path) === n.url ||
            (n.url === '/system-settings' &&
                path.startsWith('/system-settings/')),
    );
    const user = page.props.auth.user;
    const roleLabel = isPlatform ? 'Super Admin' : 'Subscriber';
    const initials = user.name
        .trim()
        .split(/\s+/)
        .filter(Boolean)
        .map((part) => part[0])
        .slice(0, 2)
        .join('')
        .toUpperCase();
    return (
        <div className="hq-shell">
            {open && mobile && (
                <button
                    className="hq-backdrop"
                    aria-label="Close navigation"
                    onClick={() => setOpen(false)}
                />
            )}
            <AppSidebar
                isPlatform={isPlatform}
                items={navigation.filter(
                    (n) =>
                        isPlatform ||
                        (!workspace
                            ? n.url === '/dashboard'
                            : can(n.permission, workspace)),
                )}
                currentUrl={current?.url}
                accountSettings={accountSettings}
                collapsed={collapsed}
                mobile={mobile}
                open={open}
                onToggle={toggle}
                onClose={() => setOpen(false)}
            />
            <div className="hq-main" inert={mobile && open}>
                {!accountSettings && (
                    <header className="hq-header">
                        <Button
                            id="mobile-navigation-toggle"
                            className="hq-mobile-toggle"
                            variant="ghost"
                            size="icon"
                            aria-label={
                                open ? 'Close navigation' : 'Open navigation'
                            }
                            aria-controls="workspace-sidebar"
                            aria-expanded={open}
                            onClick={() => setOpen(!open)}
                        >
                            {open ? <X /> : <Menu />}
                        </Button>
                        <div className="hq-header-title">
                            <h1>
                                {current?.title ??
                                    pageTitles[path] ??
                                    (isPlatform
                                        ? 'Owner Account Settings'
                                        : 'Account Settings')}
                            </h1>
                        </div>
                        {!accountSettings && (
                            <Link
                                href="/settings/profile"
                                className="hq-topbar-profile"
                                aria-label="Account settings"
                                title={user.name + ' · Account Settings'}
                            >
                                <span className="hq-avatar" aria-hidden="true">
                                    {initials}
                                </span>
                                <span className="hq-topbar-profile-copy">
                                    <strong>{user.name}</strong>
                                    <small>{roleLabel}</small>
                                </span>
                            </Link>
                        )}
                    </header>
                )}
                <div className="hq-content">
                    {flash?.notice && (
                        <div className="hq-notice" role="status">
                            {flash.notice}
                        </div>
                    )}
                    <AppNavigationContext.Provider
                        value={{
                            mobile,
                            open,
                            toggle: () => setOpen((current) => !current),
                        }}
                    >
                        {children}
                    </AppNavigationContext.Provider>
                </div>
            </div>
        </div>
    );
}
