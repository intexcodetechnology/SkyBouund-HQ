import { Link, router, usePage } from '@inertiajs/react';
import {
    Armchair,
    ChevronRight,
    Eye,
    Search,
    SlidersHorizontal,
    Trash2,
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
    RoleBadge,
    StatusPill,
    UserDetailsDialog,
    deletable,
    initials,
    roleLabel,
    words,
    type DirectoryUser,
    type PlanOffer,
    type Workspace,
} from '@/components/platform-user-dialogs';
import { Button } from '@/components/ui/button';
import { Empty, Panel } from '@/components/workspace';

type Row = {
    id: number;
    user_code: string | null;
    name: string;
    email: string;
    account_status: string;
    platform_role: string | null;
    portal_role?: string;
    company_name: string | null;
    organisation_id: string | null;
    workspace_status: string | null;
    subscription_status: string | null;
    created_at: string;
    last_login_at: string | null;
};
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
    children,
}: {
    filters: Filters;
    total: number;
    statuses: string[];
    statusLabel: string;
    roles: Record<string, string> | null;
    workspaces: Workspace[];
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
                <select
                    aria-label="Sort accounts"
                    value={sortOptions[sort] ? sort : 'name:asc'}
                    onChange={(e) => {
                        const [field, direction] = e.target.value.split(':');
                        apply({ sort: field, direction });
                    }}
                >
                    {Object.entries(sortOptions).map(([value, label]) => (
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
    'pending_registration',
    'pending_verification',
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
    billingReady?: boolean;
}) {
    const [selected, setSelected] = useState<number | null>(null);
    const [adding, setAdding] = useState(false);
    const [managingSeats, setManagingSeats] = useState(false);
    const [deleting, setDeleting] = useState<DirectoryUser | null>(null);
    const user = rows.find((row) => row.id === selected) ?? null;
    const subscribers = section === 'Subscribers';
    const filtered = Boolean(
        filters.search || filters.status || filters.role || filters.admin,
    );
    return (
        <PlatformShell
            title={subscribers ? 'Subscriber Management' : 'User Management'}
            description={
                subscribers
                    ? 'Review subscriber accounts, workspace availability and recorded subscription status in one place.'
                    : 'Admins and Agents across every workspace. Add Admins, grant extra paid seats and manage account access.'
            }
        >
            <MetricCards stats={stats} />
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
                <div
                    className="hq-table-wrap"
                    role="region"
                    aria-label={`${section} table`}
                    tabIndex={0}
                >
                    <table className="hq-table hq-users-table">
                        <caption className="sr-only">{section} records</caption>
                        <thead>
                            <tr>
                                {[
                                    subscribers ? 'Subscriber' : 'User',
                                    'Role',
                                    'Organization',
                                    'Account Status',
                                    'Subscription',
                                    'Registered',
                                    'Actions',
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
                                        <RoleBadge user={row} />
                                        <TeamLine user={row} />
                                    </td>
                                    <td>
                                        <span className="hq-name">
                                            {row.company_name ?? '—'}
                                        </span>
                                        <span className="hq-cell-sub">
                                            {row.workspace_status
                                                ? `Workspace ${words(row.workspace_status).toLowerCase()}`
                                                : 'No linked workspace'}
                                        </span>
                                    </td>
                                    <td>
                                        <StatusPill
                                            value={row.account_status}
                                        />
                                    </td>
                                    <td>
                                        {row.platform_role === 'super_admin' ? (
                                            <span className="hq-muted text-xs">
                                                Exempt
                                            </span>
                                        ) : (
                                            <StatusPill
                                                value={row.subscription_status}
                                            />
                                        )}
                                    </td>
                                    <td className="whitespace-nowrap">
                                        {timestamp(row.created_at)}
                                        <span className="hq-cell-sub">
                                            {row.last_login_at
                                                ? `Last login ${timestamp(row.last_login_at)}`
                                                : 'Never signed in'}
                                        </span>
                                    </td>
                                    <td>
                                        <div className="hq-actions">
                                            <button
                                                type="button"
                                                className="hq-quick-action"
                                                onClick={() =>
                                                    setSelected(row.id)
                                                }
                                                aria-label={`View details for ${row.name}`}
                                            >
                                                <Eye size={13} />
                                                View
                                            </button>
                                            {!subscribers && deletable(row) && (
                                                <Button
                                                    variant="ghost"
                                                    size="sm"
                                                    className="hq-row-delete"
                                                    title="Delete"
                                                    aria-label={`Delete ${row.name}`}
                                                    onClick={() =>
                                                        setDeleting(row)
                                                    }
                                                >
                                                    <Trash2 size={13} />
                                                </Button>
                                            )}
                                        </div>
                                    </td>
                                </tr>
                            ))}
                        </tbody>
                    </table>
                </div>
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
                onClose={() => setSelected(null)}
                onDelete={(target) => setDeleting(target)}
            />
            {user && (
                <RecordDialog title={user.name} open onClose={() => setSelected(null)}>
                    <dl className="platform-record-facts">
                        {Object.entries({
                            "Account ID": user.user_code ?? user.id,
                            Email: user.email,
                            Role:
                                user.platform_role === "super_admin"
                                    ? "Super Admin"
                                    : user.portal_role === "admin"
                                      ? "Admin"
                                      : user.portal_role === "manager"
                                        ? "Manager"
                                        : "Agent",
                            Organization: user.company_name ?? "Not linked",
                            "Workspace ID": user.organisation_id ?? "Not provisioned",
                            "Workspace status": user.workspace_status ?? "Not provisioned",
                            "Subscription status":
                                user.platform_role === "super_admin"
                                    ? "Exempt"
                                    : (user.subscription_status ?? "Not recorded"),
                            "Last login": timestamp(user.last_login_at, true),
                            Registered: timestamp(user.created_at, true),
                        }).map(([key, value]) => (
                            <div key={key}>
                                <dt>{key}</dt>
                                <dd>{value}</dd>
                            </div>
                        ))}
                    </dl>
                    {user.platform_role !== "super_admin" && (
                        <button
                            className="platform-row-action"
                            onClick={() => router.post(`/platform/users/${user.id}/password-reset`)}
                        >
                            Queue password reset email
                        </button>
                    )}
                    {user.platform_role === "super_admin" ? (
                        <p className="platform-footnote">
                            The designated Super Admin is protected and cannot be suspended or
                            modified through subscriber management.
                        </p>
                    ) : (
                        <ConfirmedEditor
                            key={`${user.id}-${user.account_status}`}
                            action={`/platform/users/${user.id}/status`}
                            confirmation="This changes account availability. Verification, paid entitlement and workspace permissions will continue to be enforced."
                            initial={{
                                status:
                                    user.account_status === "suspended" ? "active" : "suspended",
                                reason: "",
                            }}
                            fields={[
                                {
                                    name: "status",
                                    label: "Account availability",
                                    type: "select",
                                    options: [
                                        {
                                            value: "active",
                                            label: "Reactivate · verification still required",
                                        },
                                        {
                                            value: "suspended",
                                            label: "Suspend account access",
                                        },
                                    ],
                                },
                                {
                                    name: "reason",
                                    label: "Administrative reason",
                                    type: "textarea",
                                    required: true,
                                },
                            ]}
                            submit="Update account status"
                        />
                    )}
                </RecordDialog>
            )}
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
