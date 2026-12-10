import AppLogo from '@/components/app-logo';
import AppearanceToggleTab from '@/components/appearance-tabs';
import AppLogoIcon from '@/components/app-logo-icon';
import { Link, router, usePage } from '@inertiajs/react';
import {
    ChartPie,
    Building2,
    CreditCard,
    Receipt,
    ShieldCheck,
    Headset,
    ListChecks,
    ContactRound,
    UsersRound,
    FileChartColumn,
    SlidersHorizontal,
    Menu,
    X,
    LogOut,
    ChevronsLeft,
    ChevronsRight,
} from 'lucide-react';
import { useEffect, useState, type ReactNode } from 'react';
import { useSidebarCollapse } from '@/hooks/use-sidebar-collapse';
import {
    Tooltip,
    TooltipContent,
    TooltipTrigger,
} from '@/components/ui/tooltip';
import { Button } from '@/components/ui/button';
import { useWorkspace, can } from '@/components/workspace';
import type { BreadcrumbItem, User } from '@/types';
import '../../css/workspace.css';
import '../../css/sidebar.css';
const subscriberNavigation = [
    {
        title: 'Dashboard',
        url: '/dashboard',
        icon: ChartPie,
        permission: 'dashboard.view',
    },
    {
        title: 'Auto Dialing',
        url: '/auto-dialing',
        icon: Headset,
        permission: 'customers.view',
    },
    {
        title: 'Task Management',
        url: '/tasks',
        icon: ListChecks,
        permission: 'tasks.view',
    },
    {
        title: 'Customer Database',
        url: '/customers',
        icon: ContactRound,
        permission: 'customers.view',
    },
    {
        title: 'Agent Management',
        url: '/agents',
        icon: UsersRound,
        permission: 'agents.view',
    },
    {
        title: 'Reports & Analytics',
        url: '/reports',
        icon: FileChartColumn,
        permission: 'reports.view',
    },
    {
        title: 'System Settings',
        url: '/system-settings',
        icon: SlidersHorizontal,
        permission: 'settings.view',
    },
];
const platformNavigation = [
    {
        title: 'Platform Overview',
        url: '/platform',
        icon: ChartPie,
        permission: '',
    },
    {
        title: 'Subscribers',
        url: '/platform/subscribers',
        icon: ContactRound,
        permission: '',
    },
    {
        title: 'Organizations',
        url: '/platform/organizations',
        icon: Building2,
        permission: '',
    },
    {
        title: 'Subscription Plans',
        url: '/platform/plans',
        icon: ListChecks,
        permission: '',
    },
    {
        title: 'Subscriptions',
        url: '/platform/subscriptions',
        icon: CreditCard,
        permission: '',
    },
    {
        title: 'Payments',
        url: '/platform/payments',
        icon: CreditCard,
        permission: '',
    },
    {
        title: 'Invoices',
        url: '/platform/invoices',
        icon: Receipt,
        permission: '',
    },
    {
        title: 'Users',
        url: '/platform/users',
        icon: UsersRound,
        permission: '',
    },
    {
        title: 'System Configuration',
        url: '/platform/configuration',
        icon: SlidersHorizontal,
        permission: '',
    },
    {
        title: 'Audit Logs',
        url: '/platform/audit',
        icon: ShieldCheck,
        permission: '',
    },
];
export default function AppLayout({
    children,
}: {
    children: ReactNode;
    breadcrumbs?: BreadcrumbItem[];
}) {
    const page = usePage<{ auth: { user: User; platformAdmin?: boolean } }>();
    const { workspace, flash } = useWorkspace();
    const [open, setOpen] = useState(false);
    const { collapsed, mobile, toggle } = useSidebarCollapse();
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
    const current = navigation.find(
        (n) => (path === '/super-admin' ? '/platform' : path) === n.url,
    );
    const user = page.props.auth.user;
    return (
        <div className="hq-shell">
            {open && mobile && (
                <button
                    className="hq-backdrop"
                    aria-label="Close navigation"
                    onClick={() => setOpen(false)}
                />
            )}
            <aside
                id="workspace-sidebar"
                className="hq-sidebar"
                data-open={open}
                inert={mobile && !open}
            >
                <div className="hq-brand-header">
                    <Link
                        href={isPlatform ? '/platform' : '/dashboard'}
                        className="hq-brand"
                        aria-label={
                            isPlatform
                                ? 'SkyBound HQ platform overview'
                                : 'SkyBound HQ dashboard'
                        }
                    >
                        <div className="hq-logo">
                            <AppLogoIcon className="size-10" />
                        </div>
                        <div>
                            <strong>
                                <AppLogo />
                            </strong>
                            <small>
                                {isPlatform
                                    ? 'Super Admin Portal'
                                    : 'Command Centre'}
                            </small>
                        </div>
                    </Link>
                    <Button
                        type="button"
                        className="hq-collapse-toggle"
                        variant="ghost"
                        size="icon"
                        aria-label={
                            mobile
                                ? 'Close sidebar'
                                : collapsed
                                  ? 'Expand sidebar'
                                  : 'Collapse sidebar'
                        }
                        aria-expanded={mobile ? open : !collapsed}
                        aria-controls="workspace-sidebar"
                        onClick={() => (mobile ? setOpen(false) : toggle())}
                    >
                        {mobile ? (
                            <X size={17} />
                        ) : collapsed ? (
                            <ChevronsRight size={17} />
                        ) : (
                            <ChevronsLeft size={17} />
                        )}
                    </Button>
                </div>
                <Tooltip>
                    <TooltipTrigger asChild>
                        <Link
                            className="hq-sidebar-profile"
                            href="/settings/profile"
                            aria-label="Account settings"
                            onClick={() => setOpen(false)}
                        >
                            <span className="hq-avatar" aria-hidden="true">
                                {user.name
                                    .trim()
                                    .split(/\s+/)
                                    .filter(Boolean)
                                    .map((part) => part[0])
                                    .slice(0, 2)
                                    .join('')
                                    .toUpperCase()}
                            </span>
                            <span className="hq-sidebar-profile-copy">
                                <strong>{user.name}</strong>
                                <small>
                                    {isPlatform
                                        ? 'Super Admin'
                                        : workspace?.roles
                                              .map((role) =>
                                                  role === 'organization_admin'
                                                      ? 'Organization Administrator'
                                                      : role === 'branch_admin'
                                                        ? 'Branch Administrator'
                                                        : role === 'agent'
                                                          ? 'Agent'
                                                          : role,
                                              )
                                              .join(', ') || 'Account settings'}
                                </small>
                            </span>
                        </Link>
                    </TooltipTrigger>
                    {collapsed && !mobile && (
                        <TooltipContent side="right">
                            {user.name} · Account settings
                        </TooltipContent>
                    )}
                </Tooltip>

                <nav className="hq-nav" aria-label="Main navigation">
                    {navigation
                        .filter(
                            (n) =>
                                isPlatform ||
                                (!workspace
                                    ? n.url === '/dashboard'
                                    : can(n.permission, workspace)),
                        )
                        .map((n) => (
                            <Tooltip key={n.url}>
                                <TooltipTrigger asChild>
                                    <Link
                                        href={n.url}
                                        aria-label={n.title}
                                        onClick={() => setOpen(false)}
                                        data-active={current?.url === n.url}
                                        aria-current={
                                            current?.url === n.url
                                                ? 'page'
                                                : undefined
                                        }
                                    >
                                        <n.icon aria-hidden="true" />
                                        <span>{n.title}</span>
                                        {n.url === '/auto-dialing' && (
                                            <span className="hq-nav-tag">
                                                CORE
                                            </span>
                                        )}
                                    </Link>
                                </TooltipTrigger>
                                {collapsed && !mobile && (
                                    <TooltipContent side="right">
                                        {n.title}
                                    </TooltipContent>
                                )}
                            </Tooltip>
                        ))}
                </nav>
                <div className="hq-sidebar-footer">
                    <AppearanceToggleTab
                        className="hq-sidebar-appearance"
                        aria-label="Sidebar appearance"
                    />
                    <Tooltip>
                        <TooltipTrigger asChild>
                            <button
                                type="button"
                                className="hq-logout"
                                aria-label="Logout"
                                onClick={() => router.post('/logout')}
                            >
                                <LogOut size={20} aria-hidden="true" />
                                <span>Logout</span>
                            </button>
                        </TooltipTrigger>
                        {collapsed && !mobile && (
                            <TooltipContent side="right">Logout</TooltipContent>
                        )}
                    </Tooltip>
                </div>
            </aside>
            <div className="hq-main">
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
                    <div>
                        <h2>
                            {current?.title ??
                                (isPlatform
                                    ? 'Owner Account Settings'
                                    : 'Account Settings')}
                        </h2>
                        <p>
                            {isPlatform
                                ? 'SkyBound HQ · Platform administration'
                                : workspace
                                  ? workspace.organisation +
                                    ' · ' +
                                    workspace.branch
                                  : 'Smart Calling & Customer Relationship Management'}
                        </p>
                    </div>
                    <div className="hq-header-actions">
                        {workspace && (
                            <select
                                aria-label="Active branch"
                                className="hq-branch-select"
                                value={workspace.branch_id}
                                onChange={(e) =>
                                    router.post('/workspace/branch', {
                                        branch_id: e.target.value,
                                    })
                                }
                            >
                                {workspace.branches.map((b) => (
                                    <option
                                        key={b.branch_id}
                                        value={b.branch_id}
                                    >
                                        {b.organisation_name} / {b.branch_name}
                                    </option>
                                ))}
                            </select>
                        )}
                    </div>
                </header>
                <div className="hq-content">
                    {flash?.success && (
                        <div className="hq-notice" role="status">
                            {flash.success}
                        </div>
                    )}
                    {flash?.notice && (
                        <div className="hq-notice" role="status">
                            {flash.notice}
                        </div>
                    )}
                    {children}
                </div>
            </div>
        </div>
    );
}
