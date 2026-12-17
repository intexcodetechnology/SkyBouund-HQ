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
} from 'lucide-react';
export const subscriberNavigation = [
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
        title: 'Catalogue & Template',
        url: '/catalogue-template',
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
        title: 'Workspace Settings',
        url: '/system-settings',
        icon: SlidersHorizontal,
        permission: 'settings.view',
    },
];
export const platformNavigation = [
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
