import { Link } from "@inertiajs/react";
import { Activity, ArrowRight, Building2, CreditCard, Users } from "lucide-react";
import { money } from "@/components/billing-ui";
import { KpiCardGrid } from "@/components/kpi-card";
import { EmptyState, PlatformShell, StatusBadge, timestamp } from "@/components/platform-ui";

type Trend = { month: string; subscribers: number; live: number; test: number };
type Props = {
    metrics: {
        subscribers: number;
        active_subscriptions: number;
        expired_subscriptions: number;
        pending_payments: number;
        organizations: number;
        users: number;
        revenue_minor: number;
        test_receipts_minor: number;
        cancelled_subscriptions: number;
        successful_payments: number;
        monthly_verified_minor: number;
        yearly_verified_minor: number;
        monthly_test_minor: number;
        yearly_test_minor: number;
        profit_minor: null | number;
    };
    trends: Trend[];
    subscriptionStatuses: Record<string, number>;
    recentAudit: {
        id: number;
        action: string;
        actor_id: number | null;
        actor_name?: string;
        created_at: string;
    }[];
};
export default function Overview({
    metrics,
    trends = [],
    subscriptionStatuses,
    recentAudit,
}: Props) {
    const subscriberMax = Math.max(1, ...trends.map((t) => t.subscribers));
    const paymentMax = Math.max(1, ...trends.flatMap((t) => [t.live, t.test]));
    const statusTotal = Math.max(
        1,
        Object.values(subscriptionStatuses).reduce((sum, n) => sum + Number(n), 0),
    );
    const points = trends
        .map((t, i) => `${20 + i * 92},${130 - (t.subscribers / subscriberMax) * 105}`)
        .join(" ");
    return (
        <PlatformShell
            title="Platform Overview"
            description="A clear view of your subscribers, workspaces, subscription health and recorded payment activity."
            action={
                <Link href="/platform/subscribers" className="platform-row-action">
                    Manage subscribers
                    <ArrowRight size={14} />
                </Link>
            }
        >
            <KpiCardGrid
                metrics={[
                    {
                        label: "Total subscribers",
                        value: metrics.subscribers,
                        description: "Registered subscriber accounts",
                    },
                    {
                        label: "Cancelled subscriptions",
                        value: metrics.cancelled_subscriptions,
                        description: "Cancelled base subscriptions",
                    },
                    {
                        label: "Successful payments",
                        value: metrics.successful_payments,
                        description: "Paid transactions, including marked simulations",
                    },
                    {
                        label: "Monthly verified receipts",
                        value: money(metrics.monthly_verified_minor),
                        description: "Current calendar month, excludes simulations",
                    },
                    {
                        label: "Yearly verified receipts",
                        value: money(metrics.yearly_verified_minor),
                        description: "Current calendar year, excludes simulations",
                    },
                    {
                        label: "Monthly simulated receipts",
                        value: money(metrics.monthly_test_minor),
                        description: "TEST only, no real funds",
                    },
                    {
                        label: "Yearly simulated receipts",
                        value: money(metrics.yearly_test_minor),
                        description: "TEST only, no real funds",
                    },
                    {
                        label: "Profit",
                        value:
                            metrics.profit_minor === null
                                ? "Unavailable"
                                : money(metrics.profit_minor),
                        description: "Requires valid expense data",
                    },
                    {
                        label: "Active subscriptions",
                        value: metrics.active_subscriptions,
                        description: "Currently entitled subscriptions",
                    },
                    {
                        label: "Expired subscriptions",
                        value: metrics.expired_subscriptions,
                        description: "Subscriptions past paid period",
                    },
                    {
                        label: "Pending payments",
                        value: metrics.pending_payments,
                        description: "Payments awaiting confirmation",
                    },
                    {
                        label: "Total organizations",
                        value: metrics.organizations,
                        description: "Provisioned organizations",
                    },
                    {
                        label: "Registered users",
                        value: metrics.users,
                        description: "Accounts registered on platform",
                    },
                    {
                        label: "Verified receipts · MYR",
                        value: money(metrics.revenue_minor),
                        description: "Verified live payments",
                    },
                    {
                        label: "Simulated receipts · MYR",
                        value: money(metrics.test_receipts_minor),
                        description: "Test payments · no real funds",
                    },
                ]}
            />
            <div className="platform-chart-grid">
                <section className="platform-section animated-card" data-platform-reveal>
                    <div className="platform-section-heading">
                        <div>
                            <h2>Subscriber growth</h2>
                            <p>New subscriber registrations · last six calendar months</p>
                        </div>
                        <Users size={18} className="hq-brand-text" />
                    </div>
                    <svg
                        className="platform-trend"
                        viewBox="0 0 500 150"
                        role="img"
                        aria-label={`Monthly subscriber registrations: ${trends.map((t) => `${t.month}: ${t.subscribers}`).join(", ")}`}
                    >
                        {[25, 77, 130].map((y) => (
                            <line className="trend-guide" key={y} x1="0" x2="500" y1={y} y2={y} />
                        ))}
                        <polyline
                            points={points}
                            fill="none"
                            stroke="currentColor"
                            strokeWidth="2.5"
                            strokeLinejoin="round"
                        />
                        {trends.map((t, i) => (
                            <circle
                                key={t.month}
                                cx={20 + i * 92}
                                cy={130 - (t.subscribers / subscriberMax) * 105}
                                r="4"
                                fill="currentColor"
                            >
                                <title>
                                    {t.month}: {t.subscribers} registrations
                                </title>
                            </circle>
                        ))}
                    </svg>
                    <div className="platform-chart-months">
                        {trends.map((t) => (
                            <span key={t.month}>
                                {new Date(t.month + "-01T00:00:00Z").toLocaleDateString("en-MY", {
                                    month: "short",
                                })}
                                <strong className="block">{t.subscribers}</strong>
                            </span>
                        ))}
                    </div>
                </section>
                <section className="platform-section animated-card" data-platform-reveal>
                    <div className="platform-section-heading">
                        <div>
                            <h2>Subscription health</h2>
                            <p>All recorded subscription statuses</p>
                        </div>
                        <Activity size={18} className="hq-brand-text" />
                    </div>
                    {Object.keys(subscriptionStatuses).length ? (
                        <div className="platform-distribution">
                            {Object.entries(subscriptionStatuses).map(([status, count]) => (
                                <div key={status} className="platform-distribution-row">
                                    <span>{status.replaceAll("_", " ")}</span>
                                    <div className="platform-distribution-track">
                                        <span
                                            style={{
                                                width: `${(Number(count) / statusTotal) * 100}%`,
                                            }}
                                        />
                                    </div>
                                    <strong>{count}</strong>
                                </div>
                            ))}
                        </div>
                    ) : (
                        <EmptyState
                            title="No subscriptions yet"
                            description="Status distribution will appear when subscriptions are recorded."
                        />
                    )}
                </section>
            </div>
            <div className="platform-chart-grid">
                <section className="platform-section animated-card" data-platform-reveal>
                    <div className="platform-section-heading">
                        <div>
                            <h2>Payment activity</h2>
                            <p>Verified receipts by settlement month · MYR</p>
                        </div>
                        <CreditCard size={18} className="hq-brand-text" />
                    </div>
                    <div
                        className="platform-bar-chart"
                        role="img"
                        aria-label={`Monthly verified receipts: ${trends.map((t) => `${t.month}, live ${money(t.live)}, simulated ${money(t.test)}`).join("; ")}`}
                    >
                        {trends.map((t) => (
                            <div key={t.month} className="platform-bar-group">
                                <span
                                    className="platform-bar"
                                    style={{
                                        height: `${(t.live / paymentMax) * 100}%`,
                                    }}
                                    title={`Live: ${money(t.live)}`}
                                />
                                <span
                                    className="platform-bar is-test"
                                    style={{
                                        height: `${(t.test / paymentMax) * 100}%`,
                                    }}
                                    title={`Test: ${money(t.test)}`}
                                />
                            </div>
                        ))}
                    </div>
                    <div className="platform-chart-months">
                        {trends.map((t) => (
                            <span key={t.month}>{t.month}</span>
                        ))}
                    </div>
                    <div className="platform-chart-legend">
                        <span>
                            <i />
                            Verified real receipts
                        </span>
                        <span>
                            <i className="is-test" />
                            Simulated · no real funds
                        </span>
                    </div>
                </section>
                <section className="platform-section animated-card" data-platform-reveal>
                    <div className="platform-section-heading">
                        <div>
                            <h2>Recent platform activities</h2>
                            <p>The latest recorded administrative events</p>
                        </div>
                        <Link href="/platform/audit">
                            View audit log
                            <ArrowRight size={13} />
                        </Link>
                    </div>
                    {recentAudit.length ? (
                        <ul className="platform-recent">
                            {recentAudit.map((event) => (
                                <li key={event.id}>
                                    <Activity size={15} />
                                    <div>
                                        <strong>{event.action}</strong>
                                        <p>
                                            {event.actor_name ??
                                                (event.actor_id
                                                    ? `User ${event.actor_id}`
                                                    : "System / CLI")}
                                        </p>
                                    </div>
                                    <time>{timestamp(event.created_at, true)}</time>
                                </li>
                            ))}
                        </ul>
                    ) : (
                        <EmptyState title="No recorded activities" />
                    )}
                </section>
            </div>
            <section className="platform-section">
                <div className="platform-section-heading">
                    <div>
                        <h2>Administration workspace</h2>
                        <p>Manage platform operations without entering subscriber customer data.</p>
                    </div>
                </div>
                <div className="platform-shortcut-grid">
                    {[
                        {
                            href: "/platform/subscribers",
                            label: "Subscribers",
                            icon: Users,
                        },
                        {
                            href: "/platform/organizations",
                            label: "Organizations",
                            icon: Building2,
                        },
                        {
                            href: "/platform/payments",
                            label: "Payments",
                            icon: CreditCard,
                        },
                        {
                            href: "/platform/audit",
                            label: "Audit Logs",
                            icon: Activity,
                        },
                    ].map((item) => (
                        <Link key={item.href} href={item.href} className="platform-shortcut">
                            <item.icon size={18} />
                            <span>{item.label}</span>
                            <ArrowRight size={14} />
                        </Link>
                    ))}
                </div>
            </section>
            <p className="platform-footnote">
                Real and simulated receipts are shown separately and exclude refunded payments.
                Receipt totals are not profit or recognized revenue.
            </p>
        </PlatformShell>
    );
}
