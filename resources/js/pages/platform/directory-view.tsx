import { Link, router, usePage } from '@inertiajs/react';
import {
    Armchair,
    Check,
    ChevronDown,
    ChevronRight,
    LayoutGrid,
    List as ListIcon,
    Rows3,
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
import {
    DropdownMenu,
    DropdownMenuContent,
    DropdownMenuItem,
    DropdownMenuLabel,
    DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { Empty, Panel } from '@/components/workspace';
import { CardAction, PersonCard, PersonCards } from '@/components/person-card';

type Layout = 'tiles' | 'list' | 'details';
const LAYOUTS: {
    value: Layout;
    label: string;
    hint: string;
    icon: typeof LayoutGrid;
}[] = [
    {
        value: 'tiles',
        label: 'Tiles',
        hint: 'Cards with every detail',
        icon: LayoutGrid,
    },
    { value: 'list', label: 'List', hint: 'Compact rows', icon: ListIcon },
    {
        value: 'details',
        label: 'Details',
        hint: 'Table with every field',
        icon: Rows3,
    },
];
const LAYOUT_KEY = 'skybound.users-layout';

/** Tiles, list or table, remembered on this device like the Product Catalog layout. */
function LayoutMenu({
    layout,
    onChange,
}: {
    layout: Layout;
    onChange: (layout: Layout) => void;
}) {
    const current = LAYOUTS.find((l) => l.value === layout) ?? LAYOUTS[0];
    return (
        <DropdownMenu>
            <DropdownMenuTrigger asChild>
                <Button variant="outline" className="hq-toolbar-button">
                    <current.icon size={14} />
                    View: {current.label}
                    <ChevronDown size={13} />
                </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end" className="hq-view-menu w-56">
                <DropdownMenuLabel>User layout</DropdownMenuLabel>
                {LAYOUTS.map((option) => (
                    <DropdownMenuItem
                        key={option.value}
                        onSelect={() => onChange(option.value)}
                        data-active={layout === option.value}
                    >
                        <option.icon size={15} />
                        <span className="grid">
                            <span>{option.label}</span>
                            <small className="hq-muted">{option.hint}</small>
                        </span>
                        {layout === option.value && (
                            <Check size={14} className="ml-auto" />
                        )}
                    </DropdownMenuItem>
                ))}
            </DropdownMenuContent>
        </DropdownMenu>
    );
}

const subscription = (row: DirectoryUser) =>
    row.platform_role === 'super_admin'
        ? 'Exempt'
        : row.subscription_status
          ? words(row.subscription_status)
          : 'None';
const lastLogin = (row: DirectoryUser) =>
    row.last_login_at ? timestamp(row.last_login_at) : 'Never signed in';
const roleOptions: Record<string, string> = {
    super_admin: 'Super Admin',
    admin: 'Admin',
    agent: 'Agent',
};
const accountSorts: Record<string, string> = {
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
export function DirectoryFilters({
    filters,
    total,
    statuses,
    statusLabel,
    roles,
    workspaces = [],
    noun = 'account',
    searchLabel = 'Search name, email or organization',
    sortOptions = accountSorts,
    defaultSort = 'name:asc',
    view,
    children,
}: {
    filters: Filters;
    total: number;
    statuses: string[];
    statusLabel: string;
    roles: Record<string, string> | null;
    workspaces?: Workspace[];
    noun?: string;
    searchLabel?: string;
    sortOptions?: Record<string, string>;
    /** The order the server uses when no sort is chosen. */
    defaultSort?: string;
    /** The layout menu, shown at the end of the filter bar. */
    view?: ReactNode;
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

    const [defaultField, defaultDirection] = defaultSort.split(':');
    const sort = `${current('sort') || defaultField}:${current('direction') || defaultDirection}`;
    const teams = workspaces.filter((w) => w.seats.admins.length > 0);
    const adminName =
        workspaces
            .flatMap((w) => w.seats.admins)
            .find((a) => String(a.id) === current('admin'))?.name ??
        'Selected Admin';
    const organization = workspaces.find(
        (w) => w.id === current('organization'),
    );
    const branches = organization?.branches ?? [];
    const branch = branches.find((b) => b.id === current('branch'));
    // Without a branch, every group in the organization, named with its branch.
    const groups = branch
        ? branch.groups
        : branches.flatMap((b) =>
              b.groups.map((g) => ({ ...g, name: `${g.name} (${b.name})` })),
          );
    const group = groups.find((g) => g.id === current('group'));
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
        current('organization') && {
            key: { organization: '', branch: '', group: '' },
            label: `Organization: ${organization?.name ?? 'Selected organization'}`,
        },
        current('branch') && {
            key: { branch: '', group: '' },
            label: `Branch: ${branch?.name ?? 'Selected branch'}`,
        },
        current('group') && {
            key: { group: '' },
            label: `Group: ${group?.name ?? 'Selected group'}`,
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
                aria-label={`Filter ${noun}s`}
            >
                <span className="hq-toolbar-label">
                    <SlidersHorizontal size={14} aria-hidden="true" />
                    Filter
                </span>
                <label className="hq-search">
                    <Search size={14} aria-hidden="true" />
                    <span className="sr-only">Search {noun}s</span>
                    <input
                        type="search"
                        placeholder={searchLabel}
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
                    <>
                        {/* Organization, branch and group start the second row. */}
                        <span className="hq-toolbar-break" aria-hidden="true" />
                        <select
                            aria-label="Filter by organization"
                            value={current('organization')}
                            data-active={current('organization') !== ''}
                            onChange={(e) =>
                                apply({
                                    organization: e.target.value,
                                    branch: '',
                                    group: '',
                                })
                            }
                        >
                            <option value="">All organizations</option>
                            {workspaces.map((w) => (
                                <option key={w.id} value={w.id}>
                                    {w.name}
                                </option>
                            ))}
                        </select>
                        <select
                            aria-label="Filter by branch"
                            value={current('branch')}
                            data-active={current('branch') !== ''}
                            disabled={!organization}
                            title={
                                organization
                                    ? undefined
                                    : 'Choose an organization first'
                            }
                            onChange={(e) =>
                                apply({ branch: e.target.value, group: '' })
                            }
                        >
                            <option value="">All branches</option>
                            {branches.map((b) => (
                                <option key={b.id} value={b.id}>
                                    {b.name}
                                </option>
                            ))}
                        </select>
                        <select
                            aria-label="Filter by group"
                            value={current('group')}
                            data-active={current('group') !== ''}
                            disabled={groups.length === 0}
                            title={
                                organization
                                    ? undefined
                                    : 'Choose an organization first'
                            }
                            onChange={(e) => apply({ group: e.target.value })}
                        >
                            <option value="">
                                {organization && groups.length === 0
                                    ? 'No groups'
                                    : 'All groups'}
                            </option>
                            {groups.map((g) => (
                                <option key={g.id} value={g.id}>
                                    {g.name}
                                </option>
                            ))}
                        </select>
                    </>
                )}
                <select
                    aria-label={`Sort ${noun}s`}
                    value={sortOptions[sort] ? sort : defaultSort}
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
                {view}
            </div>
            <div className="platform-directory-bar">
                <div className="hq-filter-summary" aria-live="polite">
                    <span>
                        {loading ? (
                            'Updating…'
                        ) : (
                            <>
                                <strong>{total.toLocaleString()}</strong>{' '}
                                {noun}
                                {total === 1 ? '' : 's'}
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
                                    organization: '',
                                    branch: '',
                                    group: '',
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
    const [layout, setLayout] = useState<Layout>(() => {
        const saved =
            typeof window !== 'undefined'
                ? window.localStorage.getItem(LAYOUT_KEY)
                : null;
        return saved === 'list' || saved === 'details' ? saved : 'tiles';
    });
    const chooseLayout = (next: Layout) => {
        setLayout(next);
        window.localStorage.setItem(LAYOUT_KEY, next);
    };
    const user = rows.find((row) => row.id === selected) ?? null;
    const filtered = Boolean(
        filters.search ||
        filters.status ||
        filters.role ||
        filters.admin ||
        filters.organization ||
        filters.branch ||
        filters.group,
    );
    const actions = (row: DirectoryUser) => (
        <>
            <CardAction
                onClick={() => setSelected(row.id)}
                label={`View details for ${row.name}`}
            >
                View Details
            </CardAction>
            {deletable(row) && (
                <CardAction
                    danger
                    onClick={() => setDeleting(row)}
                    label={`Delete ${row.name}`}
                >
                    Delete
                </CardAction>
            )}
        </>
    );
    return (
        <PlatformShell
            title="User Management"
            description="Admins and Agents across every workspace. Add Admins, grant extra paid seats and manage account access."
        >
            <MetricCards stats={stats} />
            <Panel className="hq-users-panel">
                <DirectoryFilters
                    filters={filters}
                    total={total}
                    statuses={accountStatuses}
                    statusLabel="account statuses"
                    roles={roleOptions}
                    workspaces={workspaces}
                    view={
                        <LayoutMenu layout={layout} onChange={chooseLayout} />
                    }
                >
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
                </DirectoryFilters>
                {layout === 'tiles' && (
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
                                    {
                                        label: 'Phone',
                                        value: row.phone || 'Not set',
                                    },
                                    {
                                        label: 'User ID',
                                        value: row.user_code ?? '—',
                                    },
                                    {
                                        label: 'Organization',
                                        value:
                                            row.company_name ??
                                            'No linked workspace',
                                    },
                                    {
                                        label: 'Subscription',
                                        value: subscription(row),
                                        accent:
                                            row.subscription_status ===
                                            'active',
                                    },
                                    ...(row.workspace_role
                                        ? [
                                              {
                                                  label: 'Team',
                                                  value: (
                                                      <TeamLine user={row} />
                                                  ),
                                              },
                                          ]
                                        : []),
                                    {
                                        label: 'Last login',
                                        value: lastLogin(row),
                                    },
                                ]}
                                actions={actions(row)}
                            />
                        ))}
                    </PersonCards>
                )}
                {layout === 'list' && rows.length > 0 && (
                    <ul className="hq-product-list hq-user-list mt-5">
                        {rows.map((row) => (
                            <li
                                key={row.id}
                                data-active={row.account_status === 'active'}
                            >
                                <span
                                    className="hq-avatar hq-user-list-avatar"
                                    aria-hidden="true"
                                >
                                    {row.avatar ? (
                                        <img src={row.avatar} alt="" />
                                    ) : (
                                        initials(row.name)
                                    )}
                                </span>
                                <div className="min-w-0 flex-1">
                                    <strong>{row.name}</strong>
                                    <small>
                                        {row.email} ·{' '}
                                        {row.company_name ??
                                            'No linked workspace'}
                                    </small>
                                </div>
                                <RoleBadge user={row} />
                                <StatusPill value={row.account_status} />
                                <div className="hq-product-actions">
                                    {actions(row)}
                                </div>
                            </li>
                        ))}
                    </ul>
                )}
                {layout === 'details' && rows.length > 0 && (
                    <div className="hq-table-wrap mt-5">
                        <table className="hq-table">
                            <thead>
                                <tr>
                                    {[
                                        'Name',
                                        'User ID',
                                        'Role',
                                        'Status',
                                        'Email',
                                        'Phone',
                                        'Organization',
                                        'Subscription',
                                        'Team',
                                        'Last login',
                                        'Actions',
                                    ].map((label) => (
                                        <th key={label}>{label}</th>
                                    ))}
                                </tr>
                            </thead>
                            <tbody>
                                {rows.map((row) => (
                                    <tr key={row.id}>
                                        <td className="hq-name">{row.name}</td>
                                        <td className="whitespace-nowrap">
                                            {row.user_code ?? '—'}
                                        </td>
                                        <td>
                                            <RoleBadge user={row} />
                                        </td>
                                        <td>
                                            <StatusPill
                                                value={row.account_status}
                                            />
                                        </td>
                                        <td>{row.email}</td>
                                        <td className="whitespace-nowrap">
                                            {row.phone || 'Not set'}
                                        </td>
                                        <td>
                                            {row.company_name ??
                                                'No linked workspace'}
                                        </td>
                                        <td>{subscription(row)}</td>
                                        <td>
                                            {row.workspace_role ? (
                                                <TeamLine user={row} />
                                            ) : (
                                                '—'
                                            )}
                                        </td>
                                        <td className="whitespace-nowrap">
                                            {lastLogin(row)}
                                        </td>
                                        <td>
                                            <div className="hq-product-actions">
                                                {actions(row)}
                                            </div>
                                        </td>
                                    </tr>
                                ))}
                            </tbody>
                        </table>
                    </div>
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
                onClose={() => setSelected(null)}
                onDelete={(target) => setDeleting(target)}
            />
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
