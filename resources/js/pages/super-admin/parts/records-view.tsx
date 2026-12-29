import { router, usePage } from '@inertiajs/react';
import { useEffect, useRef, useState } from 'react';
import {
    ChevronDown,
    Download,
    Eye,
    Package,
    RefreshCw,
    Search,
    SlidersHorizontal,
    Trash2,
    UserPlus,
} from 'lucide-react';
import { money } from '@/components/billing-ui';
import {
    ConfirmedEditor,
    EmptyState,
    FiltersToolbar,
    MetricCards,
    Pagination,
    RecordDialog,
    SortHeading,
    StatusBadge,
    statusOptions,
    timestamp,
    type Filters,
    type Option,
} from '@/components/platform-ui';
import { FilterSummary } from '@/components/filter-bar';
import { Button } from '@/components/ui/button';
import { DeleteOrganizationDialog } from '@/components/platform-user-dialogs';
import { Panel } from '@/components/workspace';
import { DirectoryFilters } from '../users';

export type ManagementRow = {
    id: string;
    name?: string;
    subscriber?: string | null;
    email?: string;
    organization?: string;
    status: string;
    subscription_status?: string | null;
    created_at: string;
    plan?: string;
    cycle?: string;
    period_start?: string;
    period_end?: string;
    payment_mode?: string;
    entitlement_source?: string;
    cancel_at_period_end?: boolean;
    paid?: number | boolean;
    amount?: number;
    provider?: string;
    payment_method?: string | null;
    bank_name?: string | null;
    simulation_scenario?: string | null;
    verified_reference?: string;
    submitted_reference?: string;
    verified_at?: string;
    review_note?: string;
    subscription_id?: string;
    invoice_id?: string;
    invoice_number?: string;
    number?: string;
    issued_at?: string;
    user_code?: string | null;
    purchase_type?: string;
    purchase_kind?: 'plan' | 'extra_seats' | 'renewal';
    parent_subscription_id?: string | null;
    extra_seats?: number | null;
    payment_status?: string | null;
    paid_at?: string | null;
    activated_at?: string | null;
};
export type RecordsProps = {
    section: string;
    rows: ManagementRow[];
    stats: Record<string, number>;
    filters: Filters;
    page: number;
    total: number;
    hasMore: boolean;
};
function mode(row: ManagementRow) {
    return row.provider === 'dummy' || row.payment_mode === 'dummy'
        ? 'Dummy / Test'
        : row.entitlement_source === 'internal_test'
          ? 'Internal test'
          : 'Live / historical';
}

const purchaseLabels = {
    plan: 'Plan',
    extra_seats: 'Extra Seats',
    renewal: 'Renewal',
} as const;

const purchaseIcons = {
    plan: Package,
    extra_seats: UserPlus,
    renewal: RefreshCw,
} as const;

function PurchaseBadge({
    kind = 'plan',
}: {
    kind?: ManagementRow['purchase_kind'];
}) {
    const Icon = purchaseIcons[kind];
    return (
        <span className={`platform-purchase is-${kind}`}>
            <Icon size={11} aria-hidden="true" />
            {purchaseLabels[kind]}
        </span>
    );
}

/** UUIDv7 IDs start with a timestamp, so the random tail tells purchases apart. Search still matches it. */
function shortId(id: string) {
    return `SUB-${id.replace(/-/g, '').slice(-8).toUpperCase()}`;
}

function isFuture(value?: string | null) {
    if (!value) return false;
    return (
        new Date(
            value.includes('T') ? value : value.replace(' ', 'T') + 'Z',
        ).getTime() > Date.now()
    );
}

function Facts({ entries }: { entries: Record<string, unknown> }) {
    return (
        <dl className="platform-record-facts">
            {Object.entries(entries)
                .filter(([, value]) => value !== undefined && value !== null)
                .map(([key, value]) => (
                    <div key={key}>
                        <dt>{key}</dt>
                        <dd>{String(value)}</dd>
                    </div>
                ))}
        </dl>
    );
}

function SubscriptionsTable({
    rows,
    filters,
    onSelect,
}: {
    rows: ManagementRow[];
    filters: Filters;
    onSelect: (id: string) => void;
}) {
    return (
        <table className="hq-table platform-table">
            <caption className="sr-only">
                Subscription purchases and billing records
            </caption>
            <thead>
                <tr>
                    <th>Subscription ID</th>
                    <th>Purchase type</th>
                    <th>Plan / billing cycle</th>
                    <th>
                        <SortHeading
                            label="Amount · MYR"
                            field="amount"
                            filters={filters}
                        />
                    </th>
                    <th>
                        <SortHeading
                            label="Subscription period"
                            field="period_end"
                            filters={filters}
                        />
                    </th>
                    <th>
                        <SortHeading
                            label="Status"
                            field="status"
                            filters={filters}
                        />
                    </th>
                    <th>Payment</th>
                    <th>Workspace / buyer</th>
                    <th>Actions</th>
                </tr>
            </thead>
            <tbody>
                {rows.map((row) => (
                    <tr key={row.id}>
                        <td>
                            <strong
                                className="platform-record-id"
                                title={row.id}
                            >
                                {shortId(row.id)}
                            </strong>
                            <small>Purchased {timestamp(row.created_at)}</small>
                        </td>
                        <td>
                            <PurchaseBadge kind={row.purchase_kind} />
                        </td>
                        <td>
                            <strong>{row.plan}</strong>
                            <small className="platform-capitalize">
                                {row.cycle}
                            </small>
                        </td>
                        <td>
                            <strong>{money(Number(row.amount ?? 0))}</strong>
                        </td>
                        <td>
                            {row.period_start || row.period_end ? (
                                <>
                                    <span>{timestamp(row.period_start)}</span>
                                    <small>
                                        to {timestamp(row.period_end)}
                                    </small>
                                </>
                            ) : (
                                <small>Starts after payment</small>
                            )}
                        </td>
                        <td>
                            <StatusBadge value={row.status} />
                            {row.cancel_at_period_end ? (
                                <small>Cancellation scheduled</small>
                            ) : null}
                        </td>
                        <td>
                            <StatusBadge
                                value={row.payment_status ?? 'no payment'}
                            />
                            <span className="platform-mode">{mode(row)}</span>
                        </td>
                        <td>
                            <span>{row.organization ?? 'Not provisioned'}</span>
                            <small>
                                {row.subscriber ?? 'Awaiting registration'}
                                {row.user_code ? ` · ${row.user_code}` : ''}
                            </small>
                        </td>
                        <td>
                            <Button
                                size="sm"
                                variant="outline"
                                title="View Details"
                                onClick={() => onSelect(row.id)}
                                aria-label={`View details for subscription ${row.id}`}
                            >
                                <Eye aria-hidden="true" />
                            </Button>
                        </td>
                    </tr>
                ))}
            </tbody>
        </table>
    );
}

function SubscriptionDetails({ record }: { record: ManagementRow }) {
    const kind = record.purchase_kind ?? 'plan';
    const dueAgain =
        kind !== 'extra_seats' &&
        record.status === 'active' &&
        !record.cancel_at_period_end &&
        isFuture(record.period_end);
    return (
        <>
            <h3 className="platform-section-subtitle">Purchase information</h3>
            <Facts
                entries={{
                    'Purchase type': purchaseLabels[kind],
                    'Subscription ID': record.id,
                    'Plan name': record.plan,
                    'Billing cycle': record.cycle,
                    'Purchase amount':
                        record.amount == null
                            ? undefined
                            : money(Number(record.amount)),
                    'Extra seats': record.extra_seats || undefined,
                }}
            />
            <h3 className="platform-section-subtitle">Workspace information</h3>
            <Facts
                entries={{
                    'Workspace / company':
                        record.organization ?? 'Not provisioned',
                    Subscriber: record.subscriber ?? 'Awaiting registration',
                    'User code': record.user_code ?? '—',
                }}
            />
            <h3 className="platform-section-subtitle">Billing information</h3>
            <Facts
                entries={{
                    'Payment mode': mode(record),
                    'Payment status':
                        record.payment_status ?? 'No payment recorded',
                    'Payment date': record.paid_at
                        ? timestamp(record.paid_at, true)
                        : 'Not paid',
                    'Next billing date': dueAgain
                        ? `${timestamp(record.period_end)} · manual renewal`
                        : kind === 'extra_seats'
                          ? 'Added to the parent plan renewal'
                          : undefined,
                }}
            />
            <h3 className="platform-section-subtitle">Subscription period</h3>
            <Facts
                entries={{
                    Status: record.status,
                    'Start date': timestamp(record.period_start),
                    'End date': timestamp(record.period_end),
                    'Renewal information':
                        kind === 'renewal'
                            ? 'Renews an earlier plan for this workspace'
                            : kind === 'extra_seats'
                              ? `Extra seats for subscription ${record.parent_subscription_id ?? '—'}, ending with that plan's period`
                              : 'Initial plan purchase for this workspace',
                    'Cancellation information': record.cancel_at_period_end
                        ? `Scheduled · access ends ${timestamp(record.period_end)}`
                        : record.status === 'cancelled'
                          ? 'Cancelled'
                          : undefined,
                }}
            />
        </>
    );
}

const modeOptions = [
    { value: 'dummy', label: 'Dummy / Test' },
    { value: 'live', label: 'Live / historical' },
];
const words = (value: string) =>
    value.replace(/_/g, ' ').replace(/^./, (c) => c.toUpperCase());

/** The extra filters, shown only after the toggle is opened. */
const moreFilters: {
    key: string;
    label: string;
    all: string;
    options: Option[];
}[] = [
    {
        key: 'cycle',
        label: 'Billing cycle',
        all: 'All billing cycles',
        options: [
            { value: 'monthly', label: 'Monthly' },
            { value: 'yearly', label: 'Yearly' },
        ],
    },
    {
        key: 'mode',
        label: 'Payment mode',
        all: 'All payment modes',
        options: modeOptions,
    },
    {
        key: 'payment',
        label: 'Payment status',
        all: 'All payment statuses',
        options: [
            ...statusOptions([
                'paid',
                'pending',
                'processing',
                'failed',
                'cancelled',
                'refunded',
            ]),
            { value: 'none', label: 'No payment recorded' },
        ],
    },
    {
        key: 'ending',
        label: 'Billing period',
        all: 'Any billing period',
        options: [
            { value: '7', label: 'Ends within 7 days' },
            { value: '30', label: 'Ends within 30 days' },
        ],
    },
];

/** Filter bar in the same design as the Users page, with the less used filters folded away. */
function SubscriptionFilters({
    filters,
    total,
    statuses,
}: {
    filters: Filters;
    total: number;
    statuses: string[];
}) {
    const path = usePage().url.split('?')[0];
    const current = (key: string) => String(filters[key] ?? '');
    const [search, setSearch] = useState(current('search'));
    const [loading, setLoading] = useState(false);
    const [open, setOpen] = useState(false);
    const typed = useRef(false);
    const apply = (next: Filters) => {
        const merged: Filters = { ...filters, search, ...next, page: '' };
        router.get(
            path,
            Object.fromEntries(
                Object.entries(merged).filter(
                    ([key, value]) =>
                        key !== 'cursor' && value !== '' && value != null,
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

    const label = (key: string, value: string) =>
        moreFilters
            .find((f) => f.key === key)
            ?.options.find((o) => o.value === value)?.label ?? words(value);
    const hiddenActive =
        moreFilters.filter((f) => current(f.key)).length +
        (current('from') ? 1 : 0) +
        (current('to') ? 1 : 0);
    const chips = [
        current('search') && {
            key: { search: '' },
            label: `Search: “${current('search')}”`,
        },
        current('purchase') && {
            key: { purchase: '' },
            label: `Purchase: ${purchaseLabels[current('purchase') as keyof typeof purchaseLabels] ?? words(current('purchase'))}`,
        },
        current('status') && {
            key: { status: '' },
            label: `Status: ${words(current('status'))}`,
        },
        ...moreFilters.map(
            (f) =>
                current(f.key) && {
                    key: { [f.key]: '' },
                    label: `${f.label}: ${label(f.key, current(f.key))}`,
                },
        ),
        current('from') && {
            key: { from: '' },
            label: `Purchased from: ${current('from')}`,
        },
        current('to') && {
            key: { to: '' },
            label: `Purchased to: ${current('to')}`,
        },
    ].filter(Boolean) as { key: Filters; label: string }[];
    const select = (
        key: string,
        aria: string,
        all: string,
        options: Option[],
    ) => (
        <select
            key={key}
            aria-label={aria}
            value={current(key)}
            data-active={current(key) !== ''}
            onChange={(e) => apply({ [key]: e.target.value })}
        >
            <option value="">{all}</option>
            {options.map((o) => (
                <option key={o.value} value={o.value}>
                    {o.label}
                </option>
            ))}
        </select>
    );
    return (
        <div>
            <div
                className="hq-catalog-toolbar hq-customer-filters"
                role="search"
                aria-label="Filter subscriptions"
            >
                <span className="hq-toolbar-label">
                    <SlidersHorizontal size={14} aria-hidden="true" />
                    Filter
                </span>
                <label className="hq-search">
                    <Search size={14} aria-hidden="true" />
                    <span className="sr-only">Search subscriptions</span>
                    <input
                        type="search"
                        placeholder="Search subscription ID, plan, workspace or user code"
                        maxLength={150}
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
                {select(
                    'purchase',
                    'Filter purchase type',
                    'All purchase types',
                    Object.entries(purchaseLabels).map(([value, label]) => ({
                        value,
                        label,
                    })),
                )}
                {select(
                    'status',
                    'Filter status',
                    'All subscription statuses',
                    statuses.map((value) => ({ value, label: words(value) })),
                )}
                <button
                    type="button"
                    className="hq-toolbar-button platform-filter-toggle"
                    aria-expanded={open}
                    aria-controls="subscription-more-filters"
                    data-active={hiddenActive > 0}
                    onClick={() => setOpen(!open)}
                >
                    {open ? 'Fewer Filters' : 'More Filters'}
                    {hiddenActive > 0 && (
                        <span className="platform-filter-count">
                            {hiddenActive}
                            <span className="sr-only"> active</span>
                        </span>
                    )}
                    <ChevronDown size={14} aria-hidden="true" />
                </button>
                <div
                    id="subscription-more-filters"
                    className="platform-filter-more"
                    hidden={!open}
                >
                    {moreFilters.map((f) =>
                        select(
                            f.key,
                            `Filter ${f.label.toLowerCase()}`,
                            f.all,
                            f.options,
                        ),
                    )}
                    {(['from', 'to'] as const).map((key) => (
                        <label key={key} className="hq-date-filter">
                            <span>
                                {key === 'from' ? 'Purchased from' : 'To'}
                            </span>
                            <input
                                type="date"
                                value={current(key)}
                                min={key === 'to' ? current('from') : undefined}
                                max={key === 'from' ? current('to') : undefined}
                                onChange={(e) =>
                                    apply({ [key]: e.target.value })
                                }
                            />
                        </label>
                    ))}
                </div>
            </div>
            <div className="platform-directory-bar">
                <FilterSummary
                    chips={chips.map((chip) => ({
                        label: chip.label,
                        onRemove: () => {
                            if ('search' in chip.key) {
                                typed.current = false;
                                setSearch('');
                            }
                            apply(chip.key);
                        },
                    }))}
                    onClear={() => {
                        typed.current = false;
                        setSearch('');
                        apply(
                            Object.fromEntries(
                                [
                                    'search',
                                    'purchase',
                                    'status',
                                    'from',
                                    'to',
                                    ...moreFilters.map((f) => f.key),
                                ].map((k) => [k, '']),
                            ),
                        );
                    }}
                >
                    {loading ? (
                        'Updating…'
                    ) : (
                        <>
                            <strong>{total.toLocaleString()}</strong>{' '}
                            subscription record{total === 1 ? '' : 's'}
                        </>
                    )}
                </FilterSummary>
            </div>
        </div>
    );
}

const organizationSorts: Record<string, string> = {
    'created_at:desc': 'Newest created',
    'created_at:asc': 'Oldest created',
    'name:asc': 'Name A–Z',
    'name:desc': 'Name Z–A',
    'status:asc': 'Status A–Z',
    'status:desc': 'Status Z–A',
};

export default function RecordsView(props: RecordsProps) {
    const [selected, setSelected] = useState<string | null>(null);
    const [deleting, setDeleting] = useState<ManagementRow | null>(null);
    const record = props.rows.find((row) => row.id === selected);
    const { section, filters } = props;
    const organization = section === 'Organizations';
    const subscriptions = section === 'Subscriptions';
    const invoices = section === 'Invoices';
    const payments = section === 'Payments';
    const statuses = organization
        ? ['ready', 'pending', 'provisioning', 'suspended']
        : subscriptions
          ? [
                'active',
                'expired',
                'pending_payment',
                'pending_registration',
                'pending_verification',
                'completed',
                'past_due',
                'suspended',
                'cancelled',
            ]
          : ['pending', 'paid', 'failed', 'cancelled', 'refunded'];
    const records = (
        <>
            <div className="hq-table-wrap">
                {props.rows.length && subscriptions ? (
                    <SubscriptionsTable
                        rows={props.rows}
                        filters={filters}
                        onSelect={setSelected}
                    />
                ) : props.rows.length ? (
                    <table className="hq-table platform-table">
                        <caption className="sr-only">
                            {section} management records
                        </caption>
                        <thead>
                            <tr>
                                <th>
                                    {organization ? (
                                        <SortHeading
                                            label="Organization"
                                            field="name"
                                            filters={filters}
                                        />
                                    ) : invoices ? (
                                        'Invoice number'
                                    ) : subscriptions ? (
                                        'Subscriber'
                                    ) : (
                                        'Transaction reference'
                                    )}
                                </th>
                                <th>
                                    {organization
                                        ? 'Assigned subscriber'
                                        : 'Organization'}
                                </th>
                                <th>
                                    {organization ? (
                                        'Subscription'
                                    ) : subscriptions ? (
                                        'Plan / interval'
                                    ) : (
                                        <SortHeading
                                            label="Amount · MYR"
                                            field="amount"
                                            filters={filters}
                                        />
                                    )}
                                </th>
                                <th>
                                    <SortHeading
                                        label="Status"
                                        field="status"
                                        filters={filters}
                                    />
                                </th>
                                <th>
                                    {organization ? (
                                        'Created'
                                    ) : subscriptions ? (
                                        'Paid period'
                                    ) : invoices ? (
                                        <SortHeading
                                            label="Issue date"
                                            field="issued_at"
                                            filters={filters}
                                        />
                                    ) : (
                                        'Transaction date'
                                    )}
                                </th>
                                {!organization && (
                                    <th>
                                        {subscriptions
                                            ? 'Payment mode'
                                            : 'Method / mode'}
                                    </th>
                                )}
                                <th>Actions</th>
                            </tr>
                        </thead>
                        <tbody>
                            {props.rows.map((row) => (
                                <tr key={row.id}>
                                    <td>
                                        {organization ? (
                                            <>
                                                <strong>{row.name}</strong>
                                                <small>{row.id}</small>
                                            </>
                                        ) : invoices ? (
                                            <>
                                                <strong>{row.number}</strong>
                                                <small>{row.plan}</small>
                                            </>
                                        ) : subscriptions ? (
                                            <>
                                                <strong>
                                                    {row.subscriber ??
                                                        'Awaiting registration'}
                                                </strong>
                                                <small>{row.email}</small>
                                            </>
                                        ) : (
                                            <>
                                                <strong className="platform-record-id">
                                                    {row.verified_reference ??
                                                        row.submitted_reference}
                                                </strong>
                                                <small>
                                                    {row.subscriber ??
                                                        row.email ??
                                                        'Awaiting registration'}
                                                </small>
                                            </>
                                        )}
                                    </td>
                                    <td>
                                        {organization ? (
                                            <>
                                                <strong>
                                                    {row.subscriber ??
                                                        'No linked subscriber'}
                                                </strong>
                                                <small>{row.email}</small>
                                            </>
                                        ) : (
                                            <>
                                                <strong>
                                                    {row.organization ??
                                                        'Not provisioned'}
                                                </strong>
                                                {invoices && (
                                                    <small>{row.email}</small>
                                                )}
                                            </>
                                        )}
                                    </td>
                                    <td>
                                        {organization ? (
                                            <StatusBadge
                                                value={
                                                    row.subscription_status ??
                                                    'not recorded'
                                                }
                                            />
                                        ) : subscriptions ? (
                                            <>
                                                <strong>{row.plan}</strong>
                                                <small>{row.cycle}</small>
                                            </>
                                        ) : (
                                            <>
                                                <strong>
                                                    {money(
                                                        Number(row.amount ?? 0),
                                                    )}
                                                </strong>
                                                {payments && (
                                                    <small>
                                                        {row.plan} · {row.cycle}
                                                    </small>
                                                )}
                                            </>
                                        )}
                                    </td>
                                    <td>
                                        <StatusBadge value={row.status} />
                                        {subscriptions &&
                                        row.cancel_at_period_end ? (
                                            <small>
                                                Cancellation scheduled
                                            </small>
                                        ) : null}
                                    </td>
                                    <td>
                                        {subscriptions ? (
                                            <>
                                                <span>
                                                    {timestamp(
                                                        row.period_start,
                                                    )}
                                                </span>
                                                <small>
                                                    to{' '}
                                                    {timestamp(row.period_end)}
                                                </small>
                                            </>
                                        ) : (
                                            timestamp(
                                                invoices
                                                    ? row.issued_at
                                                    : (row.verified_at ??
                                                          row.created_at),
                                            )
                                        )}
                                    </td>
                                    {!organization && (
                                        <td>
                                            <span className="platform-mode">
                                                {mode(row)}
                                            </span>
                                            {payments && (
                                                <>
                                                    <small>
                                                        {row.payment_method ===
                                                        'dummy_card'
                                                            ? 'Dummy Card'
                                                            : row.payment_method ===
                                                                'dummy_fpx'
                                                              ? 'Dummy FPX'
                                                              : row.provider}
                                                    </small>
                                                    {row.bank_name && (
                                                        <small>
                                                            {row.bank_name}
                                                        </small>
                                                    )}
                                                    {row.simulation_scenario ===
                                                        'declined' && (
                                                        <small>
                                                            Card declined
                                                        </small>
                                                    )}
                                                </>
                                            )}
                                        </td>
                                    )}
                                    <td>
                                        <div className="hq-actions flex-nowrap">
                                            <Button
                                                size="sm"
                                                variant="outline"
                                                title="View Details"
                                                onClick={() =>
                                                    setSelected(row.id)
                                                }
                                                aria-label={`View details for ${row.number ?? row.name ?? row.verified_reference ?? row.id}`}
                                            >
                                                <Eye aria-hidden="true" />
                                            </Button>
                                            {organization && (
                                                <Button
                                                    size="sm"
                                                    variant="destructive"
                                                    title="Delete"
                                                    onClick={() =>
                                                        setDeleting(row)
                                                    }
                                                    aria-label={`Delete ${row.name}`}
                                                >
                                                    <Trash2 aria-hidden="true" />
                                                </Button>
                                            )}
                                            {invoices && (
                                                <>
                                                    <Button
                                                        asChild
                                                        size="sm"
                                                        variant="outline"
                                                    >
                                                        <a
                                                            title="View invoice PDF"
                                                            aria-label={`View invoice ${row.number}`}
                                                            href={`/platform/billing/invoices/${row.id}?view=1`}
                                                            target="_blank"
                                                            rel="noreferrer"
                                                        >
                                                            <Eye size={14} />
                                                        </a>
                                                    </Button>
                                                    <Button
                                                        asChild
                                                        size="sm"
                                                        variant="outline"
                                                    >
                                                        <a
                                                            title="Download invoice PDF"
                                                            aria-label={`Download invoice ${row.number}`}
                                                            href={`/platform/billing/invoices/${row.id}`}
                                                        >
                                                            <Download
                                                                size={14}
                                                            />
                                                        </a>
                                                    </Button>
                                                </>
                                            )}
                                        </div>
                                    </td>
                                </tr>
                            ))}
                        </tbody>
                    </table>
                ) : (
                    <EmptyState
                        title={`No matching ${section.toLowerCase()}`}
                        description="Adjust the filters or search terms. Only real records from the platform database are shown."
                    />
                )}
            </div>
            <Pagination
                page={props.page}
                total={props.total}
                count={props.rows.length}
                hasMore={props.hasMore}
                filters={filters}
            />
        </>
    );
    return (
        <>
            <MetricCards stats={props.stats} />
            <Panel className="hq-users-panel">
                {organization ? (
                    <DirectoryFilters
                        filters={filters}
                        total={props.total}
                        statuses={statuses}
                        statusLabel="workspace statuses"
                        roles={null}
                        noun="organization"
                        searchLabel="Search organization, subscriber or email"
                        sortOptions={organizationSorts}
                        defaultSort="created_at:desc"
                    />
                ) : subscriptions ? (
                    <SubscriptionFilters
                        filters={filters}
                        total={props.total}
                        statuses={statuses}
                    />
                ) : (
                    <FiltersToolbar
                        showDates
                        filters={filters}
                        total={props.total}
                        noun={section.slice(0, -1).toLowerCase()}
                        searchLabel={
                            invoices
                                ? 'Search invoice or customer'
                                : 'Search subscriber, organization or reference'
                        }
                        fields={[
                            ...(payments
                                ? [
                                      {
                                          key: 'method',
                                          label: 'Payment method',
                                          options: [
                                              {
                                                  value: 'dummy_card',
                                                  label: 'Dummy Card',
                                              },
                                              {
                                                  value: 'dummy_fpx',
                                                  label: 'Dummy FPX',
                                              },
                                          ],
                                      },
                                  ]
                                : []),
                            {
                                key: 'status',
                                label: 'Status',
                                options: statusOptions(statuses),
                            },
                            {
                                key: 'mode',
                                label: 'Payment mode',
                                options: modeOptions,
                            },
                        ]}
                    />
                )}
                {records}
            </Panel>
            <DeleteOrganizationDialog
                organization={deleting}
                onClose={() => setDeleting(null)}
            />
            {record && (
                <RecordDialog
                    title={
                        organization
                            ? (record.name ?? 'Organization details')
                            : invoices
                              ? `Invoice ${record.number}`
                              : subscriptions
                                ? `${purchaseLabels[record.purchase_kind ?? 'plan']} purchase · ${shortId(record.id)}`
                                : `${section.slice(0, -1)} details`
                    }
                    open
                    onClose={() => setSelected(null)}
                >
                    {subscriptions ? (
                        <SubscriptionDetails record={record} />
                    ) : (
                        <dl className="platform-record-facts">
                            {Object.entries(
                                organization
                                    ? {
                                          'Organization ID': record.id,
                                          Name: record.name,
                                          Subscriber:
                                              record.subscriber ??
                                              'No linked subscriber',
                                          Email: record.email,
                                          'Workspace status': record.status,
                                          'Subscription status':
                                              record.subscription_status ??
                                              'Not recorded',
                                          Created: timestamp(
                                              record.created_at,
                                              true,
                                          ),
                                      }
                                    : {
                                          'Record ID': record.id,
                                          Subscriber:
                                              record.subscriber ??
                                              record.email ??
                                              'Awaiting registration',
                                          Organization:
                                              record.organization ??
                                              'Not provisioned',
                                          Plan: record.plan,
                                          Interval: record.cycle,
                                          Status: record.status,
                                          'Payment mode': mode(record),
                                          Amount:
                                              record.amount === undefined
                                                  ? undefined
                                                  : money(record.amount),
                                          'Start date': record.period_start
                                              ? timestamp(record.period_start)
                                              : undefined,
                                          'Expiry date': record.period_end
                                              ? timestamp(record.period_end)
                                              : undefined,
                                          'Transaction reference':
                                              record.verified_reference ??
                                              record.submitted_reference,
                                          'Transaction date': timestamp(
                                              record.verified_at ??
                                                  record.issued_at ??
                                                  record.created_at,
                                              true,
                                          ),
                                          'Subscription ID':
                                              record.subscription_id,
                                          'Review note': record.review_note,
                                          'Payment method':
                                              record.payment_method,
                                          'Fictional bank': record.bank_name,
                                          'Test scenario':
                                              record.simulation_scenario,
                                      },
                            )
                                .filter(
                                    ([, value]) =>
                                        value !== undefined && value !== null,
                                )
                                .map(([key, value]) => (
                                    <div key={key}>
                                        <dt>{key}</dt>
                                        <dd>{String(value)}</dd>
                                    </div>
                                ))}
                        </dl>
                    )}
                    {record.invoice_id && (
                        <Button asChild size="sm" variant="outline">
                            <a
                                href={`/platform/billing/invoices/${record.invoice_id}?view=1`}
                                target="_blank"
                                rel="noreferrer"
                            >
                                <Eye size={14} />
                                View Invoice {record.invoice_number}
                            </a>
                        </Button>
                    )}
                    {record.invoice_id && (
                        <Button asChild size="sm" variant="outline">
                            <a
                                href={`/platform/billing/invoices/${record.invoice_id}?type=receipt`}
                            >
                                <Download size={14} aria-hidden="true" />
                                Download Receipt
                            </a>
                        </Button>
                    )}
                    {invoices && (
                        <div className="platform-dialog-actions">
                            <Button asChild size="sm" variant="outline">
                                <a
                                    href={`/platform/billing/invoices/${record.id}?view=1`}
                                    target="_blank"
                                    rel="noreferrer"
                                >
                                    <Eye size={14} />
                                    View PDF
                                </a>
                            </Button>
                            <Button asChild size="sm" variant="outline">
                                <a
                                    href={`/platform/billing/invoices/${record.id}`}
                                >
                                    <Download size={14} />
                                    Download PDF
                                </a>
                            </Button>
                        </div>
                    )}
                    {organization && (
                        <ConfirmedEditor
                            key={`${record.id}-${record.status}`}
                            action={`/platform/billing/organisations/${record.id}`}
                            confirmation="This changes workspace availability. Subscription and membership checks remain in place."
                            initial={{
                                status:
                                    record.status === 'suspended'
                                        ? 'ready'
                                        : 'suspended',
                                reason: '',
                            }}
                            fields={[
                                {
                                    name: 'status',
                                    label: 'Workspace availability',
                                    type: 'select',
                                    options: [
                                        {
                                            value: 'ready',
                                            label: 'Ready · retain subscription checks',
                                        },
                                        {
                                            value: 'suspended',
                                            label: 'Suspend workspace',
                                        },
                                    ],
                                },
                                {
                                    name: 'reason',
                                    label: 'Reason for change',
                                    type: 'textarea',
                                    required: true,
                                },
                            ]}
                            submit="Save Changes"
                        />
                    )}
                    {subscriptions &&
                        Boolean(record.paid) &&
                        record.period_end &&
                        new Date(
                            record.period_end.includes('T')
                                ? record.period_end
                                : record.period_end.replace(' ', 'T') + 'Z',
                        ).getTime() > Date.now() &&
                        ['active', 'suspended', 'past_due'].includes(
                            record.status,
                        ) && (
                            <ConfirmedEditor
                                key={`${record.id}-${record.status}`}
                                action={`/platform/subscriptions/${record.id}/state`}
                                confirmation="This changes subscription availability or schedules cancellation at the prepaid period end. No customer data will be deleted."
                                initial={{ action: '', reason: '' }}
                                fields={[
                                    {
                                        name: 'action',
                                        label: 'Subscription action',
                                        type: 'select',
                                        required: true,
                                        options: [
                                            {
                                                value: '',
                                                label: 'Choose an action',
                                            },
                                            {
                                                value: 'suspend',
                                                label: 'Suspend subscription access',
                                            },
                                            {
                                                value: 'reactivate',
                                                label: 'Reactivate unexpired paid access',
                                            },
                                            {
                                                value: 'cancel',
                                                label: 'Cancel at paid period end',
                                            },
                                        ],
                                    },
                                    {
                                        name: 'reason',
                                        label: 'Reason for change',
                                        type: 'textarea',
                                        required: true,
                                    },
                                ]}
                                submit="Save Changes"
                            />
                        )}
                    {payments &&
                        record.provider !== 'dummy' &&
                        ['pending', 'processing'].includes(record.status) && (
                            <ConfirmedEditor
                                key={`review-${record.id}`}
                                action={`/platform/billing/payments/${record.id}/review`}
                                confirmation="Confirm that you have independently verified the payment evidence. Only an exact verified amount and unique settlement reference may activate access."
                                initial={{
                                    decision: '',
                                    amount: record.amount ?? null,
                                    currency: 'MYR',
                                    reference: '',
                                    note: '',
                                }}
                                fields={[
                                    {
                                        name: 'decision',
                                        label: 'Payment decision',
                                        type: 'select',
                                        required: true,
                                        options: [
                                            {
                                                value: '',
                                                label: 'Select decision',
                                            },
                                            {
                                                value: 'paid',
                                                label: 'Independently verified paid',
                                            },
                                            {
                                                value: 'failed',
                                                label: 'Payment not verified / failed',
                                            },
                                        ],
                                    },
                                    {
                                        name: 'amount',
                                        label: 'Verified amount · MYR cents',
                                        type: 'number',
                                        min: 1,
                                    },
                                    {
                                        name: 'reference',
                                        label: 'Unique verified settlement reference',
                                    },
                                    {
                                        name: 'note',
                                        label: 'Verification evidence / reason',
                                        type: 'textarea',
                                        required: true,
                                    },
                                ]}
                                submit="Record Payment Review"
                            />
                        )}
                    {payments && record.status === 'paid' && (
                        <ConfirmedEditor
                            key={`refund-${record.id}`}
                            action={`/platform/billing/payments/${record.id}/refund`}
                            confirmation={
                                record.provider === 'dummy'
                                    ? 'Record a test refund and cancel this test entitlement. No money will move.'
                                    : 'Only record a refund already completed externally. This cancels the associated subscription and does not transfer funds.'
                            }
                            initial={{ reason: '' }}
                            fields={[
                                {
                                    name: 'reason',
                                    label: 'Refund evidence / reason',
                                    type: 'textarea',
                                    required: true,
                                },
                            ]}
                            submit={
                                record.provider === 'dummy'
                                    ? 'Record test refund'
                                    : 'Record external refund'
                            }
                        />
                    )}
                    {payments &&
                        record.provider === 'dummy' &&
                        record.status !== 'paid' && (
                            <p className="platform-footnote">
                                Dummy outcomes are controlled by the authorized
                                development checkout. This screen does not
                                simulate a bank settlement.
                            </p>
                        )}
                </RecordDialog>
            )}
        </>
    );
}
