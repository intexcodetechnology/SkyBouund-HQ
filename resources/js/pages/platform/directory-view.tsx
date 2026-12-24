import { Link, router, usePage } from '@inertiajs/react';
import {
    Armchair,
    ChevronRight,
    Eye,
    Search,
    SlidersHorizontal,
    UserPlus,
    Users,
    X,
} from 'lucide-react';
import { useEffect, useRef, useState, type ReactNode } from 'react';
import {
    MetricCards,
    Pagination,
    PlatformShell,
    timestamp,
    type Filters,
} from '@/components/platform-ui';
import {
    AddUserDialog,
    DeleteUserDialog,
    ManageSeatsDialog,
    StatusPill,
    UserDetailsDialog,
    daysLeft,
    deletable,
    initials,
    roleLabel,
    words,
    type DirectoryUser,
    type PlanOffer,
    type Subscriber,
    type Workspace,
} from '@/components/platform-user-dialogs';
import { Button } from '@/components/ui/button';
import { Empty, Panel } from '@/components/workspace';
import { CardAction, PersonCard, PersonCards } from '@/components/person-card';
const roleOptions: Record<string, string> = {
    super_admin: 'Super Admin',
    admin: 'Admin',
    agent: 'Agent',
};
const sortOptions: Record<string, string> = {
    'name:asc': 'Name A–Z',
    'name:desc': 'Name Z–A',
    'created_at:desc': 'Newest registered',
    'created_at:asc': 'Oldest registered',
};

const subscriberSortOptions: Record<string, string> = {
    ...sortOptions,
    'period_end:asc': 'Ending soonest',
};
type PlanOption = { id: string; name: string };
type SelectFilter = {
    key: string;
    label: string;
    all: string;
    options: [string, string][];
};
const subscriptionFilters = (plans: PlanOption[]): SelectFilter[] => [
    {
        key: 'plan',
        label: 'Plan',
        all: 'All plans',
        options: plans.map((plan) => [plan.id, plan.name]),
    },
    {
        key: 'cycle',
        label: 'Billing cycle',
        all: 'Any billing cycle',
        options: [
            ['monthly', 'Monthly'],
            ['yearly', 'Yearly'],
        ],
    },
    {
        key: 'ending',
        label: 'Period end',
        all: 'Any end date',
        options: [
            ['7', 'Ending in 7 days'],
            ['30', 'Ending in 30 days'],
        ],
    },
    {
        key: 'mode',
        label: 'Mode',
        all: 'Live and test',
        options: [
            ['live', 'Live'],
            ['dummy', 'Test'],
        ],
    },
];

/** When the paid period ends, and whether it needs attention. */
function PeriodEnd({ row }: { row: Subscriber }) {
    if (!row.period_end) return <span className="hq-muted text-xs">—</span>;
    const days = daysLeft(row.period_end);
    const running = days > 0 && row.subscription_status !== 'cancelled';
    return (
        <>
            {timestamp(row.period_end)}
            <span
                className="hq-cell-sub"
                data-soon={running && !row.renewed_until && days <= 7}
            >
                {!running
                    ? 'Ended'
                    : row.renewed_until
                      ? `Renewed until ${timestamp(row.renewed_until)}`
                      : `${days} day${days === 1 ? '' : 's'} left`}
            </span>
            {running && Boolean(row.cancel_at_period_end) && (
                <span className="hq-cell-sub">Cancellation scheduled</span>
            )}
        </>
    );
}

function SeatUse({ row }: { row: Subscriber }) {
    const seats = row.seats;
    if (!seats) return <span className="hq-muted text-xs">—</span>;
    const left = seats.limit === null ? null : seats.limit - seats.used;
    return (
        <>
            {seats.limit === null ? seats.used : `${seats.used} / ${seats.limit}`}
            <span className="hq-cell-sub">
                {left === null
                    ? 'No active plan'
                    : left < 0
                      ? 'Over the limit'
                      : left === 0
                        ? 'Full'
                        : `${left} available`}
            </span>
        </>
    );
}

/** Plan, period end and seat columns of the Subscribers table. */
function SubscriptionCells({ row }: { row: Subscriber }) {
    return (
        <>
            <td className="hq-plan-cell">
                {row.plan ? (
                    <>
                        <span className="hq-name">{row.plan}</span>
                        <span className="hq-cell-sub">
                            {words(row.cycle ?? "")}
                            {row.is_test ? " · Test" : ""}
                        </span>
                    </>
                ) : (
                    <span className="hq-muted text-xs">No plan</span>
                )}
            </td>
            <td className="whitespace-nowrap">
                <PeriodEnd row={row} />
            </td>
            <td className="whitespace-nowrap">
                <SeatUse row={row} />
            </td>
        </>
    );
}

/** The Subscribers page as a table: one row per subscriber with their plan and seats. */
function SubscribersTable({
    rows,
    onView,
}: {
    rows: Subscriber[];
    onView: (id: number) => void;
}) {
    return (
        <div
            className="hq-table-wrap"
            role="region"
            aria-label="Subscribers table"
            tabIndex={0}
        >
            <table className="hq-table hq-users-table hq-subscribers-table">
                <caption className="sr-only">Subscribers records</caption>
                <thead>
                    <tr>
                        {[
                            "Subscriber",
                            "Organization",
                            "Account Status",
                            "Subscription",
                            "Plan",
                            "Period end",
                            "Seats",
                            "Registered",
                            "Actions",
                        ].map((label) => (
                            <th key={label} scope="col">
                                {label}
                            </th>
                        ))}
                    </tr>
                </thead>
                <tbody>
                    {rows.map((row) => (
                        <tr key={row.id}>
                            <td>
                                <div className="hq-user-cell">
                                    <span
                                        className="hq-avatar"
                                        aria-hidden="true"
                                    >
                                        {initials(row.name)}
                                    </span>
                                    <div>
                                        <span className="hq-name">
                                            {row.name}
                                        </span>
                                        <small>{row.email}</small>
                                    </div>
                                </div>
                            </td>
                            <td>
                                <span className="hq-name">
                                    {row.company_name ?? "—"}
                                </span>
                                <span className="hq-cell-sub">
                                    {row.workspace_status
                                        ? `Workspace ${words(row.workspace_status).toLowerCase()}`
                                        : "No linked workspace"}
                                </span>
                            </td>
                            <td>
                                <StatusPill value={row.account_status} />
                            </td>
                            <td>
                                <StatusPill value={row.subscription_status} />
                            </td>
                            <SubscriptionCells row={row} />
                            <td className="whitespace-nowrap">
                                {timestamp(row.created_at)}
                                <span className="hq-cell-sub">
                                    {row.last_login_at
                                        ? `Last login ${timestamp(row.last_login_at)}`
                                        : "Never signed in"}
                                </span>
                            </td>
                            <td>
                                <div className="hq-actions">
                                    <button
                                        type="button"
                                        className="hq-quick-action"
                                        onClick={() => onView(row.id)}
                                        aria-label={`View details for ${row.name}`}
                                    >
                                        <Eye size={13} />
                                        View
                                    </button>
                                </div>
                            </td>
                        </tr>
                    ))}
                </tbody>
            </table>
        </div>
    );
}

/** An agent's supervisor, or how many agents work under an Admin. */
function TeamLine({ user }: { user: DirectoryUser }) {
    if (user.workspace_role === 'agent') {
        const { name, admin } = user.reports_to ?? { name: null, admin: null };
        return (
            <span className="hq-cell-sub">
                {name ? `Reports to ${name}` : 'No supervisor'}
                {name && admin && admin !== name && ` (Admin: ${admin})`}
                {name && !admin && ' (no Admin)'}
            </span>
        );
    }
    if (user.workspace_role !== 'admin' || user.agent_count == null)
        return null;
    if (user.agent_count === 0)
        return <span className="hq-cell-sub">No agents</span>;
    return (
        <Link
            href={`/platform/users?admin=${user.id}`}
            className="hq-team-link"
            title={`Show agents under ${user.name}`}
            preserveScroll
        >
            <Users size={12} aria-hidden="true" />
            {user.agent_count} agent{user.agent_count === 1 ? '' : 's'}
            <span className="sr-only"> under {user.name}</span>
            <ChevronRight size={12} aria-hidden="true" />
        </Link>
    );
}

/** Filter bar in the same design as the workspace Customer Database filters. */
function DirectoryFilters({
    filters,
    total,
    statuses,
    statusLabel,
    roles,
    workspaces,
    planOptions,
    children,
}: {
    filters: Filters;
    total: number;
    statuses: string[];
    statusLabel: string;
    roles: Record<string, string> | null;
    workspaces: Workspace[];
    /** Subscribers page only: adds the subscription filters. */
    planOptions: PlanOption[] | null;
    children?: ReactNode;
}) {
    const path = usePage().url.split('?')[0];
    const current = (key: string) => String(filters[key] ?? '');
    const [search, setSearch] = useState(current('search'));
    const [loading, setLoading] = useState(false);
    const typed = useRef(false);
    const apply = (next: Filters) => {
        const merged: Filters = { ...filters, search, ...next, page: '' };
        router.get(
            path,
            Object.fromEntries(
                Object.entries(merged).filter(
                    ([, value]) => value !== '' && value !== undefined,
                ),
            ),
            {
                preserveState: true,
                preserveScroll: true,
                replace: true,
                onStart: () => setLoading(true),
                onFinish: () => setLoading(false),
            },
        );
    };
    // Search applies after a short pause in typing, or straight away on Enter.
    useEffect(() => {
        if (!typed.current) return;
        const timer = setTimeout(() => {
            typed.current = false;
            if (search.trim() !== current('search'))
                apply({ search: search.trim() });
        }, 350);
        return () => clearTimeout(timer);
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [search]);
    useEffect(() => {
        if (!typed.current) setSearch(current('search'));
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [filters.search]);
    const sorts = planOptions ? subscriberSortOptions : sortOptions;
    const selects = planOptions ? subscriptionFilters(planOptions) : [];
    const sort = `${current('sort') || 'name'}:${current('direction') || 'asc'}`;
    const teams = workspaces.filter((w) => w.seats.admins.length > 0);
    const adminName =
        teams
            .flatMap((w) => w.seats.admins)
            .find((a) => String(a.id) === current('admin'))?.name ??
        'Selected Admin';
    const chips = [
        current('search') && {
            key: { search: '' },
            label: `Search: “${current('search')}”`,
        },
        current('status') && {
            key: { status: '' },
            label: `Status: ${words(current('status'))}`,
        },
        current('role') && {
            key: { role: '' },
            label: `Role: ${roles?.[current('role')] ?? words(current('role'))}`,
        },
        current('admin') && {
            key: { admin: '' },
            label: `Agents under: ${adminName}`,
        },
        ...selects.map(
            ({ key, label, options }) =>
                current(key) && {
                    key: { [key]: '' },
                    label: `${label}: ${options.find(([value]) => value === current(key))?.[1] ?? current(key)}`,
                },
        ),
    ].filter(Boolean) as { key: Filters; label: string }[];
    return (
        <div>
            <div
                className="hq-catalog-toolbar hq-customer-filters"
                role="search"
                aria-label="Filter accounts"
            >
                <span className="hq-toolbar-label">
                    <SlidersHorizontal size={14} aria-hidden="true" />
                    Filter
                </span>
                <label className="hq-search">
                    <Search size={14} aria-hidden="true" />
                    <span className="sr-only">Search accounts</span>
                    <input
                        type="search"
                        placeholder="Search name, email or organization"
                        value={search}
                        onChange={(e) => {
                            typed.current = true;
                            setSearch(e.target.value);
                        }}
                        onKeyDown={(e) => {
                            if (e.key === 'Enter') {
                                typed.current = false;
                                apply({ search: search.trim() });
                            }
                        }}
                    />
                </label>
                <select
                    aria-label="Filter status"
                    value={current('status')}
                    data-active={current('status') !== ''}
                    onChange={(e) => apply({ status: e.target.value })}
                >
                    <option value="">All {statusLabel}</option>
                    {statuses.map((value) => (
                        <option key={value} value={value}>
                            {words(value)}
                        </option>
                    ))}
                </select>
                {roles && (
                    <select
                        aria-label="Filter role"
                        value={current('role')}
                        data-active={current('role') !== ''}
                        onChange={(e) =>
                            apply({
                                role: e.target.value,
                                // The Admin filter lists agents only.
                                ...(['', 'agent'].includes(e.target.value)
                                    ? {}
                                    : { admin: '' }),
                            })
                        }
                    >
                        <option value="">All roles</option>
                        {Object.entries(roles).map(([value, label]) => (
                            <option key={value} value={value}>
                                {label}
                            </option>
                        ))}
                    </select>
                )}
                {roles && (
                    <select
                        aria-label="Filter agents by Admin"
                        value={current('admin')}
                        data-active={current('admin') !== ''}
                        onChange={(e) =>
                            apply({ admin: e.target.value, role: '' })
                        }
                    >
                        <option value="">Agents under any Admin</option>
                        {current('admin') && adminName === 'Selected Admin' && (
                            <option value={current('admin')}>
                                {adminName}
                            </option>
                        )}
                        {teams.map((w) => (
                            <optgroup key={w.id} label={w.name}>
                                {w.seats.admins.map((a) => (
                                    <option key={a.id} value={a.id}>
                                        {a.name} ({a.agents})
                                    </option>
                                ))}
                            </optgroup>
                        ))}
                    </select>
                )}
                {selects.map(({ key, label, all, options }) => (
                    <select
                        key={key}
                        aria-label={`Filter ${label.toLowerCase()}`}
                        value={current(key)}
                        data-active={current(key) !== ''}
                        onChange={(e) => apply({ [key]: e.target.value })}
                    >
                        <option value="">{all}</option>
                        {options.map(([value, text]) => (
                            <option key={value} value={value}>
                                {text}
                            </option>
                        ))}
                    </select>
                ))}
                <select
                    aria-label="Sort accounts"
                    value={sorts[sort] ? sort : 'name:asc'}
                    onChange={(e) => {
                        const [field, direction] = e.target.value.split(':');
                        apply({ sort: field, direction });
                    }}
                >
                    {Object.entries(sorts).map(([value, label]) => (
                        <option key={value} value={value}>
                            Sort: {label}
                        </option>
                    ))}
                </select>
            </div>
            <div className="platform-directory-bar">
                <div className="hq-filter-summary" aria-live="polite">
                    <span>
                        {loading ? (
                            'Updating…'
                        ) : (
                            <>
                                <strong>{total.toLocaleString()}</strong>{' '}
                                account{total === 1 ? '' : 's'}
                            </>
                        )}
                    </span>
                    {chips.map((chip) => (
                        <button
                            key={chip.label}
                            type="button"
                            className="hq-filter-chip"
                            aria-label={`Remove filter ${chip.label}`}
                            onClick={() => {
                                if ('search' in chip.key) {
                                    typed.current = false;
                                    setSearch('');
                                }
                                apply(chip.key);
                            }}
                        >
                            {chip.label}
                            <X size={12} aria-hidden="true" />
                        </button>
                    ))}
                    {chips.length > 1 && (
                        <button
                            type="button"
                            className="hq-filter-clear"
                            onClick={() => {
                                typed.current = false;
                                setSearch('');
                                apply({
                                    search: '',
                                    status: '',
                                    role: '',
                                    admin: '',
                                    plan: '',
                                    cycle: '',
                                    ending: '',
                                    mode: '',
                                });
                            }}
                        >
                            Clear all
                        </button>
                    )}
                </div>
                {children}
            </div>
        </div>
    );
}

const subscriberStatuses = [
    'active',
    'expired',
    'pending_payment',
    'pending_verification',
    'past_due',
    'suspended',
    'cancelled',
];
const accountStatuses = ['active', 'pending_verification', 'suspended'];

export default function Directory({
    section,
    rows,
    page,
    total,
    hasMore,
    filters,
    stats,
    workspaces = [],
    plans = [],
    planOptions = [],
    awaitingRegistration = 0,
    billingReady = false,
}: {
    section: string;
    rows: DirectoryUser[];
    page: number;
    total: number;
    hasMore: boolean;
    filters: Filters;
    stats: Record<string, number>;
    workspaces?: Workspace[];
    plans?: PlanOffer[];
    planOptions?: PlanOption[];
    awaitingRegistration?: number;
    billingReady?: boolean;
}) {
    const [selected, setSelected] = useState<number | null>(null);
    const [adding, setAdding] = useState(false);
    const [managingSeats, setManagingSeats] = useState(false);
    const [deleting, setDeleting] = useState<DirectoryUser | null>(null);
    const user = rows.find((row) => row.id === selected) ?? null;
    const subscribers = section === 'Subscribers';
    const filtered = Boolean(
        filters.search ||
        filters.status ||
        filters.role ||
        filters.admin ||
        filters.plan ||
        filters.cycle ||
        filters.ending ||
        filters.mode,
    );
    return (
        <PlatformShell
            title={subscribers ? 'Subscriber Management' : 'User Management'}
            description={
                subscribers
                    ? 'See what each subscriber pays for, when it ends and who needs attention.'
                    : 'Admins and Agents across every workspace. Add Admins, grant extra paid seats and manage account access.'
            }
        >
            <MetricCards stats={stats} />
            {awaitingRegistration > 0 && (
                <p className="hq-subscriber-notice">
                    <span>
                        {awaitingRegistration === 1
                            ? '1 buyer has paid but not created an account yet, so they are not listed here.'
                            : `${awaitingRegistration} buyers have paid but not created an account yet, so they are not listed here.`}
                    </span>
                    <Link href="/platform/subscriptions?status=pending_registration">
                        View paid orders
                        <ChevronRight size={13} aria-hidden="true" />
                    </Link>
                </p>
            )}
            <Panel className="hq-users-panel">
                <DirectoryFilters
                    filters={filters}
                    total={total}
                    statuses={
                        subscribers ? subscriberStatuses : accountStatuses
                    }
                    statusLabel={
                        subscribers ? 'subscriptions' : 'account statuses'
                    }
                    roles={subscribers ? null : roleOptions}
                    workspaces={workspaces}
                    planOptions={subscribers ? planOptions : null}
                >
                    {!subscribers && (
                        <div className="flex flex-wrap gap-3">
                            <Button
                                variant="outline"
                                onClick={() => setManagingSeats(true)}
                            >
                                <Armchair size={15} />
                                Manage seats
                            </Button>
                            <Button
                                className="hq-gold-button"
                                onClick={() => setAdding(true)}
                            >
                                <UserPlus size={15} />
                                Add Admin
                            </Button>
                        </div>
                    )}
                </DirectoryFilters>
                {subscribers ? (
                    <SubscribersTable
                        rows={rows as Subscriber[]}
                        onView={setSelected}
                    />
                ) : (
                    <PersonCards>
                    {rows.map((row) => (
                        <PersonCard
                            key={row.id}
                            name={row.name}
                            avatar={row.avatar}
                            tone={
                                row.account_status === 'active'
                                    ? 'ok'
                                    : row.account_status === 'suspended'
                                      ? 'off'
                                      : 'wait'
                            }
                            status={`${roleLabel(row)} · ${words(row.account_status)}`}
                            lines={[
                                { label: 'Email', value: row.email },
                                { label: 'Phone', value: row.phone || 'Not set' },
                                { label: 'User ID', value: row.user_code ?? '—' },
                                {
                                    label: 'Organization',
                                    value: row.company_name ?? 'No linked workspace',
                                },
                                {
                                    label: 'Subscription',
                                    value:
                                        row.platform_role === 'super_admin'
                                            ? 'Exempt'
                                            : row.subscription_status
                                              ? words(row.subscription_status)
                                              : 'None',
                                    accent: row.subscription_status === 'active',
                                },
                                ...(row.workspace_role
                                    ? [{ label: 'Team', value: <TeamLine user={row} /> }]
                                    : []),
                                {
                                    label: 'Last login',
                                    value: row.last_login_at
                                        ? timestamp(row.last_login_at)
                                        : 'Never signed in',
                                },
                            ]}
                            actions={
                                <>
                                    <CardAction
                                        onClick={() => setSelected(row.id)}
                                        label={`View details for ${row.name}`}
                                    >
                                        View Details
                                    </CardAction>
                                    {!subscribers && deletable(row) && (
                                        <CardAction
                                            danger
                                            onClick={() => setDeleting(row)}
                                            label={`Delete ${row.name}`}
                                        >
                                            Delete
                                        </CardAction>
                                    )}
                                </>
                            }
                        />
                    ))}
                    </PersonCards>
                )}
                {rows.length === 0 && (
                    <Empty>
                        {filtered
                            ? 'No accounts match these filters. Try another name, email or status.'
                            : `No ${section.toLowerCase()} yet. Accounts appear here when they are registered.`}
                    </Empty>
                )}
                <Pagination
                    filters={filters}
                    page={page}
                    total={total}
                    count={rows.length}
                    hasMore={hasMore}
                />
            </Panel>
            <UserDetailsDialog
                user={user}
                subscriber={subscribers ? (user as Subscriber | null) : null}
                onClose={() => setSelected(null)}
                onDelete={(target) => setDeleting(target)}
            />
            {!subscribers && (
                <>
                    <AddUserDialog
                        open={adding}
                        onOpenChange={setAdding}
                        workspaces={workspaces}
                        plans={plans}
                        billingReady={billingReady}
                    />
                    {managingSeats && (
                        <ManageSeatsDialog
                            open={managingSeats}
                            onOpenChange={setManagingSeats}
                            workspaces={workspaces}
                        />
                    )}
                </>
            )}
            <DeleteUserDialog
                user={
                    deleting && {
                        id: deleting.id,
                        name: deleting.name,
                        email: deleting.email,
                        role: roleLabel(deleting),
                    }
                }
                onClose={() => setDeleting(null)}
                onDeleted={() => {
                    setDeleting(null);
                    setSelected(null);
                }}
            />
        </PlatformShell>
    );
}
