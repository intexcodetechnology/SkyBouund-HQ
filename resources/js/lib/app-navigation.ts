import { ChartPie, Building2, CreditCard, ShieldCheck, Headset, ListChecks, ContactRound, UsersRound, FileChartColumn, SlidersHorizontal, type LucideIcon } from 'lucide-react';

export type NavigationItem = {
    title: string;
    url: string;
    icon: LucideIcon;
    permission: string;
    activeUrls?: string[];
    wrapLabel?: boolean;
};
export const adminNavigation: NavigationItem[] = [
    { title: 'Dashboard', url: '/dashboard', icon: ChartPie, permission: 'dashboard.view' },
    { title: 'Agent Management', url: '/agents', icon: UsersRound, permission: 'agents.view' },
    { title: 'Reports & Analytics', url: '/reports', icon: FileChartColumn, permission: 'reports.view' },
];
export const agentNavigation: NavigationItem[] = [
    { title: 'Dashboard', url: '/dashboard', icon: ChartPie, permission: 'dashboard.view' },
    { title: 'Auto Dialling', url: '/auto-dialing', icon: Headset, permission: 'customers.view' },
    { title: 'Customer Database', url: '/customers', icon: ContactRound, permission: 'customers.view' },
    { title: 'Catalogue & Templates', url: '/catalogue-template', icon: ListChecks, permission: 'tasks.view' },
];
export const platformNavigation: NavigationItem[] = [
    { title: 'Platform Overview', url: '/platform', icon: ChartPie, permission: '' },
    { title: 'Subscribers', url: '/platform/subscribers', icon: ContactRound, permission: '' },
    { title: 'Organizations', url: '/platform/organizations', icon: Building2, permission: '' },
    { title: 'Subscriptions & Plans', url: '/platform/subscriptions', activeUrls: ['/platform/plans'], icon: ListChecks, permission: '' },
    { title: 'Payments & Invoices', url: '/platform/payments', activeUrls: ['/platform/invoices'], icon: CreditCard, permission: '' },
    { title: 'Users', url: '/platform/users', icon: UsersRound, permission: '' },
    { title: 'System Configuration / Workspace Settings', url: '/platform/configuration', icon: SlidersHorizontal, permission: '', wrapLabel: true },
    { title: 'Audit Logs', url: '/platform/audit', icon: ShieldCheck, permission: '' },
];
export function navigationForRole(role?: string): NavigationItem[] {
    switch (role) {
        case 'super_admin': return platformNavigation;
        case 'admin': return adminNavigation;
        case 'agent': return agentNavigation;
        default: return [];
    }
}
export function navigationMatches(item: NavigationItem, path: string): boolean {
    const current = path === '/super-admin' ? '/platform' : path;
    return [item.url, ...(item.activeUrls ?? [])].some(url =>
        current === url || (url !== '/platform' && current.startsWith(`${url}/`)),
    );
}
