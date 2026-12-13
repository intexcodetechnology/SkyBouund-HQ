import { Head, Link } from '@inertiajs/react';
import { Panel, money } from '@/components/billing-ui';
import '../../../css/platform.css';

type Props = {
    metrics: {
        subscribers: number;
        organizations: number;
        active_subscriptions: number;
        pending_payments: number;
        revenue_minor: number;
        users: number;
    };
    subscriptionStatuses: Record<string, number>;
    recentAudit: {
        id: number;
        action: string;
        actor_id: number | null;
        created_at: string;
    }[];
};
export default function Overview({
    metrics,
    subscriptionStatuses,
    recentAudit,
}: Props) {
    const stats = [
        ['Registered subscribers', metrics.subscribers],
        ['Organizations', metrics.organizations],
        ['Active paid subscriptions', metrics.active_subscriptions],
        ['Pending payments', metrics.pending_payments],
        ['Subscriber / workspace users', metrics.users],
        ['Verified receipts (MYR)', money(metrics.revenue_minor)],
    ];
    return (
        <div className="platform-portal">
            <Head title="Super Admin overview" />
            <div className="platform-heading">
                <p>SkyBound HQ · Platform Owner</p>
                <h1>Super Admin Dashboard</h1>
                <p>
                    Manage your SaaS platform independently of subscriber
                    workspaces.
                </p>
            </div>
            <div className="platform-metrics">
                {stats.map(([label, value]) => (
                    <Panel key={label}>
                        <p>{label}</p>
                        <strong data-card-value>{value}</strong>
                    </Panel>
                ))}
            </div>
            <p className="text-sm text-muted-foreground">
                Verified receipts are based on recorded paid MYR transactions
                and exclude refunded transactions. These figures do not
                represent profit or recognized revenue.
            </p>
            <div className="billing-grid">
                <Panel title="Platform management">
                    <div className="platform-shortcuts">
                        {[
                            ['Subscribers', '/platform/subscribers'],
                            ['Organizations', '/platform/organizations'],
                            ['Subscription Plans', '/platform/plans'],
                            ['Subscriptions', '/platform/subscriptions'],
                            ['Payments', '/platform/payments'],
                            ['Invoices', '/platform/invoices'],
                            ['Users', '/platform/users'],
                            ['System Configuration', '/platform/configuration'],
                            ['Audit Logs', '/platform/audit'],
                        ].map(([label, url]) => (
                            <Link
                                key={url}
                                href={url}
                                className="interactive-card"
                            >
                                {label}
                                <span aria-hidden="true">→</span>
                            </Link>
                        ))}
                    </div>
                </Panel>
                <Panel title="Subscription statuses">
                    <ul className="billing-list">
                        {Object.entries(subscriptionStatuses).map(
                            ([status, count]) => (
                                <li key={status}>
                                    {status.replaceAll('_', ' ')}
                                    <strong>{count}</strong>
                                </li>
                            ),
                        )}
                    </ul>
                    {Object.keys(subscriptionStatuses).length === 0 && (
                        <p>No customer subscriptions have been created.</p>
                    )}
                    <p className="text-sm text-muted-foreground">
                        Platform authority does not grant implicit access to
                        subscriber CRM records. No impersonation or
                        support-access bypass is enabled.
                    </p>
                </Panel>
            </div>
            <Panel title="Recent administrative activity">
                {recentAudit.map((event) => (
                    <p key={event.id}>
                        {event.created_at} · {event.action} ·{' '}
                        {event.actor_id
                            ? `User ${event.actor_id}`
                            : 'System / authorized CLI'}
                    </p>
                ))}
            </Panel>
        </div>
    );
}
