import { useWorkspaceClock } from '@/hooks/use-workspace-clock';
import { Head, router, useForm } from '@inertiajs/react';
import CustomerImportDialog from '@/components/customer-import-dialog';
import {
    Plus,
    Search,
    Pencil,
    Trash2,
    SlidersHorizontal,
    X,
    Upload,
    Phone,
    MessageCircle,
    UserPlus,
    UserRound,
    ClipboardList,
    Wrench,
    PhoneOff,
} from 'lucide-react';
import { useEffect, useRef, useState, type FormEvent } from 'react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { Checkbox } from '@/components/ui/checkbox';
import {
    Dialog,
    DialogContent,
    DialogHeader,
    DialogTitle,
    DialogDescription,
} from '@/components/ui/dialog';
import {
    Panel,
    PageIntro,
    Field,
    Pagination,
    Empty,
    useWorkspace,
    can,
    type Paginated,
} from '@/components/workspace';
import '../../../css/customer-dialogs.css';

export type Customer = {
    id: string;
    display_name: string;
    phone: string;
    masked_ic: string;
    address: string | null;
    legacy_hp_code: string | null;
    lifecycle_status: string;
    do_not_call: boolean;
    version: number;
    leads: { id: string; action_status: string; remark: string | null }[];
    installations: {
        legacy_product_name: string | null;
        installed_on: string | null;
        expires_on: string | null;
        contract_months: number | null;
    }[];
};
const defaults = {
    display_name: '',
    phone: '',
    ic: '',
    address: '',
    legacy_hp_code: '',
    lifecycle_status: 'pending',
    action_status: 'new',
    do_not_call: false,
    remark: '',
    existing_product: '',
    installed_on: '',
    expires_on: '',
    contract_months: '',
    version: 1,
};
/** "2021-01-15" → "Jan 2021", matching the prototype's Installation column. */
function monthYear(date: string | null | undefined): string {
    if (!date) {
        return '—';
    }
    const parsed = new Date(`${date.slice(0, 10)}T00:00:00Z`);

    return Number.isNaN(parsed.getTime())
        ? date
        : parsed.toLocaleDateString('en-GB', {
              month: 'short',
              year: 'numeric',
              timeZone: 'UTC',
          });
}
type Filters = {
    search: string;
    status: string;
    outcome: string;
    dnc: string;
    installed: string;
    sort: string;
    /** 'all', 'manual' (no list) or a customer list id: one upload per list. */
    list: string;
};
export type CustomerList = {
    id: string;
    name: string;
    created_at: string;
    count: number;
};
const EMPTY_FILTERS: Omit<Filters, 'sort' | 'list'> = {
    search: '',
    status: '',
    outcome: '',
    dnc: '',
    installed: '',
};
type Props = {
    catalogProducts?: {
        id: string;
        name: string;
        model_code: string;
        contract_months: number | null;
    }[];
    customers: Paginated<Customer>;
    filters: Filters;
    sorts: Record<string, string>;
    lifecycle: Record<string, string>;
    outcomes: Record<string, string>;
    lists: CustomerList[];
    manual_count: number;
};
export default function Customers({
    customers,
    filters,
    sorts,
    lifecycle,
    outcomes,
    lists,
    manual_count,
    catalogProducts = [],
}: Props) {
    const { workspace } = useWorkspace();
    const { date: uploadedOn } = useWorkspaceClock();
    const [open, setOpen] = useState(false);
    const [importOpen, setImportOpen] = useState(false);
    const [editing, setEditing] = useState<Customer | null>(null);
    const [removing, setRemoving] = useState<Customer | null>(null);
    const [removeError, setRemoveError] = useState('');
    const [deleting, setDeleting] = useState(false);
    const [search, setSearch] = useState(filters.search);
    const [loading, setLoading] = useState(false);
    const [savingOutcome, setSavingOutcome] = useState<string | null>(null);
    const form = useForm(defaults);
    const typed = useRef(false);
    const canDelete = can('customers.archive', workspace);
    const currentList = lists.find((list) => list.id === filters.list);
    const listLabel = currentList
        ? currentList.name
        : filters.list === 'manual'
          ? 'Added manually'
          : 'All customers';
    /** Switching tab keeps search and filters but starts at page 1. */
    function openList(list: string) {
        if (list !== filters.list) applyFilters({ list });
    }

    /** Filters live in the URL so links, refresh and Back/Forward all keep them. */
    function applyFilters(next: Partial<Filters>) {
        const merged = { ...filters, search, ...next };
        const query = Object.fromEntries(
            Object.entries(merged).filter(
                ([key, value]) =>
                    value !== '' && !(key === 'sort' && value === 'newest'),
            ),
        );
        router.get('/customers', query, {
            preserveState: true,
            preserveScroll: true,
            replace: true,
            onStart: () => setLoading(true),
            onFinish: () => setLoading(false),
        });
    }
    // Search as the user types, without a request per keystroke.
    useEffect(() => {
        if (!typed.current) return;
        const timer = setTimeout(() => {
            typed.current = false;
            if (search.trim() !== filters.search) {
                applyFilters({ search: search.trim() });
            }
        }, 350);
        return () => clearTimeout(timer);
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [search]);
    // Keep the box in sync when the URL changes elsewhere (Back, dashboard links).
    useEffect(() => {
        if (!typed.current) setSearch(filters.search);
    }, [filters.search]);
    const chips = [
        filters.search && {
            key: 'search',
            label: `Search: “${filters.search}”`,
        },
        filters.status && {
            key: 'status',
            label: `Lifecycle: ${lifecycle[filters.status] ?? filters.status}`,
        },
        filters.outcome && {
            key: 'outcome',
            label: `Action: ${outcomes[filters.outcome] ?? filters.outcome}`,
        },
        filters.dnc && {
            key: 'dnc',
            label: filters.dnc === 'yes' ? 'Do Not Call only' : 'Callable only',
        },
        filters.installed && {
            key: 'installed',
            label:
                filters.installed === 'yes'
                    ? 'Has installation date'
                    : 'No installation date',
        },
    ].filter(Boolean) as { key: keyof Filters; label: string }[];
    function clearFilters() {
        typed.current = false;
        setSearch('');
        applyFilters({ ...EMPTY_FILTERS });
    }
    function confirmDelete() {
        if (!removing) return;
        setDeleting(true);
        setRemoveError('');
        router.delete(`/customers/${removing.id}`, {
            data: { version: removing.version },
            preserveScroll: true,
            onSuccess: () => setRemoving(null),
            onError: (errors) =>
                setRemoveError(
                    Object.values(errors)[0] ??
                        'Delete failed. Reload the page and try again.',
                ),
            onFinish: () => setDeleting(false),
        });
    }
    function changeOutcome(customer: Customer, actionStatus: string) {
        setSavingOutcome(customer.id);
        router.patch(
            `/customers/${customer.id}/outcome`,
            { action_status: actionStatus, version: customer.version },
            {
                preserveScroll: true,
                preserveState: true,
                // Errors are shown by the system popup; no second toast.
                onFinish: () => setSavingOutcome(null),
            },
        );
    }
    function edit(customer: Customer | null) {
        setEditing(customer);
        form.clearErrors();
        const installation = customer?.installations[0];
        form.setData(
            customer
                ? {
                      ...defaults,
                      display_name: customer.display_name,
                      phone: customer.phone,
                      address: customer.address ?? '',
                      legacy_hp_code: customer.legacy_hp_code ?? '',
                      lifecycle_status: customer.lifecycle_status,
                      do_not_call: customer.do_not_call,
                      version: customer.version,
                      action_status: customer.leads[0]?.action_status ?? 'new',
                      remark: customer.leads[0]?.remark ?? '',
                      existing_product: installation?.legacy_product_name ?? '',
                      installed_on: installation?.installed_on ?? '',
                      expires_on: installation?.expires_on ?? '',
                      contract_months: String(
                          installation?.contract_months ?? '',
                      ),
                  }
                : defaults,
        );
        setOpen(true);
    }
    function submit(event: FormEvent) {
        event.preventDefault();
        const options = {
            preserveScroll: true,
            onSuccess: () => setOpen(false),
        };
        if (editing) {
            form.transform((data) => data);
            form.patch(`/customers/${editing.id}`, options);
            return;
        }
        // A new customer joins the upload list being viewed; otherwise "Added manually".
        form.transform((data) => ({
            ...data,
            customer_list_id: currentList?.id ?? null,
        }));
        form.post('/customers', options);
    }
    return (
        <>
            <Head title="Customer Database" />
            <Panel>
                <PageIntro
                    description="Company-owned customer records, installations and lead outcomes."
                    action={
                        can('customers.create', workspace) && (
                            <div className="flex flex-wrap gap-3">
                                <Button
                                    variant="outline"
                                    onClick={() => {
                                        setImportOpen(true);
                                    }}
                                >
                                    <Upload size={15} /> Import Customers
                                </Button>
                                <Button
                                    className="hq-gold-button"
                                    onClick={() => edit(null)}
                                >
                                    <Plus size={15} />
                                    Add Customer
                                </Button>
                            </div>
                        )
                    }
                />
                <div
                    className="hq-catalog-toolbar hq-customer-filters mt-6"
                    role="search"
                    aria-label="Filter customers"
                >
                    <span className="hq-toolbar-label">
                        <SlidersHorizontal size={14} aria-hidden="true" />
                        Filter
                    </span>
                    {/* One list per upload: pick which one to view. */}
                    <select
                        className="hq-list-select"
                        aria-label="Customer list"
                        value={filters.list}
                        onChange={(e) => openList(e.target.value)}
                    >
                        {lists.length > 0 && (
                            <optgroup label="Uploads (newest first)">
                                {lists.map((list) => (
                                    <option key={list.id} value={list.id}>
                                        {list.name} ·{' '}
                                        {uploadedOn(list.created_at)} (
                                        {list.count})
                                    </option>
                                ))}
                            </optgroup>
                        )}
                        {(manual_count > 0 || filters.list === 'manual') && (
                            <option value="manual">
                                Added manually ({manual_count})
                            </option>
                        )}
                        <option value="all">All customers</option>
                    </select>
                    <label className="hq-search">
                        <Search size={14} aria-hidden="true" />
                        <span className="sr-only">Search customers</span>
                        <input
                            type="search"
                            placeholder="Search name, phone or HP code"
                            value={search}
                            onChange={(e) => {
                                typed.current = true;
                                setSearch(e.target.value);
                            }}
                            onKeyDown={(e) => {
                                // Enter applies immediately instead of waiting for the pause.
                                if (e.key === 'Enter') {
                                    typed.current = false;
                                    applyFilters({ search: search.trim() });
                                }
                            }}
                        />
                    </label>
                    <select
                        aria-label="Filter lifecycle"
                        value={filters.status}
                        data-active={filters.status !== ''}
                        onChange={(e) =>
                            applyFilters({ status: e.target.value })
                        }
                    >
                        <option value="">All lifecycles</option>
                        {Object.entries(lifecycle).map(([key, label]) => (
                            <option key={key} value={key}>
                                {label}
                            </option>
                        ))}
                    </select>
                    <select
                        aria-label="Filter action status"
                        value={filters.outcome}
                        data-active={filters.outcome !== ''}
                        onChange={(e) =>
                            applyFilters({ outcome: e.target.value })
                        }
                    >
                        <option value="">All action statuses</option>
                        {Object.entries(outcomes).map(([key, label]) => (
                            <option key={key} value={key}>
                                {label}
                            </option>
                        ))}
                    </select>
                    <select
                        aria-label="Filter Do Not Call"
                        value={filters.dnc}
                        data-active={filters.dnc !== ''}
                        onChange={(e) => applyFilters({ dnc: e.target.value })}
                    >
                        <option value="">Calling: all</option>
                        <option value="no">Callable only</option>
                        <option value="yes">Do Not Call only</option>
                    </select>
                    <select
                        aria-label="Filter installation"
                        value={filters.installed}
                        data-active={filters.installed !== ''}
                        onChange={(e) =>
                            applyFilters({ installed: e.target.value })
                        }
                    >
                        <option value="">Installation: all</option>
                        <option value="yes">Has installation date</option>
                        <option value="no">No installation date</option>
                    </select>
                    <select
                        aria-label="Sort customers"
                        value={filters.sort}
                        onChange={(e) => applyFilters({ sort: e.target.value })}
                    >
                        {Object.entries(sorts).map(([value, label]) => (
                            <option key={value} value={value}>
                                Sort: {label}
                            </option>
                        ))}
                    </select>
                </div>
                <div className="hq-filter-summary" aria-live="polite">
                    <span>
                        {loading ? (
                            'Updating…'
                        ) : customers.total === 0 ? (
                            'No customers'
                        ) : (
                            <>
                                Showing{' '}
                                <strong>
                                    {customers.from}–{customers.to}
                                </strong>{' '}
                                of <strong>{customers.total}</strong> customer
                                {customers.total === 1 ? '' : 's'} in{' '}
                                <strong>{listLabel}</strong>
                            </>
                        )}
                    </span>
                    {chips.map((chip) => (
                        <button
                            key={chip.key}
                            type="button"
                            className="hq-filter-chip"
                            aria-label={`Remove filter ${chip.label}`}
                            onClick={() => {
                                if (chip.key === 'search') {
                                    typed.current = false;
                                    setSearch('');
                                }
                                applyFilters({ [chip.key]: '' });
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
                            onClick={clearFilters}
                        >
                            Clear all
                        </button>
                    )}
                </div>
                <div
                    className="hq-table-wrap"
                    role="region"
                    aria-label="Customer database table"
                    tabIndex={0}
                >
                    <table className="hq-table hq-customer-table">
                        <thead>
                            <tr>
                                {[
                                    'HP Code',
                                    'Customer Name',
                                    'Customer IC',
                                    'Product Name',
                                    'Address',
                                    'Status',
                                    'Installation',
                                    'Action Status',
                                    'Quick Actions',
                                ].map((label) => (
                                    <th key={label} scope="col">
                                        {label}
                                    </th>
                                ))}
                            </tr>
                        </thead>
                        <tbody>
                            {customers.data.map((customer) => {
                                const installation = customer.installations[0];
                                const outcome =
                                    customer.leads[0]?.action_status ?? 'new';
                                const canUpdate = can(
                                    'customers.update',
                                    workspace,
                                );

                                return (
                                    <tr key={customer.id}>
                                        <td className="font-mono whitespace-nowrap">
                                            {customer.legacy_hp_code || '—'}
                                        </td>
                                        <td>
                                            <span className="hq-name">
                                                {customer.display_name}
                                            </span>
                                            <small className="hq-muted whitespace-nowrap tabular-nums">
                                                {customer.phone}
                                            </small>
                                            {customer.do_not_call && (
                                                <div className="mt-2">
                                                    <span className="hq-badge hq-badge-danger">
                                                        Do Not Call
                                                    </span>
                                                </div>
                                            )}
                                        </td>
                                        <td className="whitespace-nowrap">
                                            {customer.masked_ic}
                                        </td>
                                        <td>
                                            {installation?.legacy_product_name ||
                                                '—'}
                                        </td>
                                        <td className="max-w-60 min-w-40">
                                            {customer.address || '—'}
                                        </td>
                                        <td>
                                            <span
                                                className={`hq-status hq-status-${customer.lifecycle_status}`}
                                            >
                                                {lifecycle[
                                                    customer.lifecycle_status
                                                ] ?? customer.lifecycle_status}
                                            </span>
                                        </td>
                                        <td className="whitespace-nowrap">
                                            {monthYear(
                                                installation?.installed_on,
                                            )}
                                        </td>
                                        <td>
                                            {canUpdate ? (
                                                <select
                                                    className="hq-inline-select"
                                                    aria-label={`Action status for ${customer.display_name}`}
                                                    value={outcome}
                                                    disabled={
                                                        savingOutcome ===
                                                        customer.id
                                                    }
                                                    onChange={(e) =>
                                                        changeOutcome(
                                                            customer,
                                                            e.target.value,
                                                        )
                                                    }
                                                >
                                                    {Object.entries(
                                                        outcomes,
                                                    ).map(([key, label]) => (
                                                        <option
                                                            key={key}
                                                            value={key}
                                                        >
                                                            {label}
                                                        </option>
                                                    ))}
                                                </select>
                                            ) : (
                                                (outcomes[outcome] ?? 'New')
                                            )}
                                        </td>
                                        <td>
                                            <div className="hq-actions hq-quick-actions">
                                                {customer.do_not_call ? (
                                                    <span className="hq-muted text-xs">
                                                        Calls &amp; messages
                                                        blocked
                                                    </span>
                                                ) : (
                                                    <>
                                                        <a
                                                            className="hq-quick-action"
                                                            href={`tel:${customer.phone}`}
                                                        >
                                                            <Phone size={13} />
                                                            Call now
                                                        </a>
                                                        <a
                                                            className="hq-quick-action"
                                                            href={`https://wa.me/${customer.phone.replace(/\D/g, '')}`}
                                                            target="_blank"
                                                            rel="noopener noreferrer"
                                                        >
                                                            <MessageCircle
                                                                size={13}
                                                            />
                                                            WhatsApp
                                                        </a>
                                                    </>
                                                )}
                                                {canUpdate && (
                                                    <Button
                                                        variant="ghost"
                                                        size="sm"
                                                        title="Edit"
                                                        aria-label={`Edit ${customer.display_name}`}
                                                        onClick={() =>
                                                            edit(customer)
                                                        }
                                                    >
                                                        <Pencil size={13} />
                                                    </Button>
                                                )}
                                                {canDelete && (
                                                    <Button
                                                        variant="ghost"
                                                        size="sm"
                                                        className="hq-row-delete"
                                                        title="Delete"
                                                        aria-label={`Delete ${customer.display_name}`}
                                                        onClick={() => {
                                                            setRemoveError('');
                                                            setRemoving(
                                                                customer,
                                                            );
                                                        }}
                                                    >
                                                        <Trash2 size={13} />
                                                    </Button>
                                                )}
                                            </div>
                                        </td>
                                    </tr>
                                );
                            })}
                        </tbody>
                    </table>
                </div>
                {customers.data.length === 0 &&
                    (chips.length > 0 ? (
                        <Empty>
                            No customers match these filters.{' '}
                            <button
                                type="button"
                                className="hq-filter-clear"
                                onClick={clearFilters}
                            >
                                Clear filters
                            </button>
                        </Empty>
                    ) : (
                        <Empty>
                            {currentList
                                ? `No customers left in “${currentList.name}”.`
                                : 'No customers found. Import a spreadsheet or add a customer to begin working with real records.'}
                        </Empty>
                    ))}
                <Pagination page={customers} />
            </Panel>
            <Dialog
                open={removing !== null}
                onOpenChange={(value) => {
                    if (!value && !deleting) setRemoving(null);
                }}
            >
                <DialogContent className="hq-dialog hq-delete-dialog">
                    <DialogHeader className="hq-dialog-head">
                        <span
                            className="hq-dialog-icon hq-dialog-icon-danger"
                            aria-hidden="true"
                        >
                            <Trash2 size={18} />
                        </span>
                        <div>
                            <DialogTitle>Delete customer?</DialogTitle>
                            <DialogDescription>
                                <strong>{removing?.display_name}</strong>
                                {removing?.phone
                                    ? ` (${removing.phone})`
                                    : ''}{' '}
                                will be permanently deleted.
                            </DialogDescription>
                        </div>
                    </DialogHeader>
                    <ul className="hq-delete-notes">
                        <li>
                            Their lead outcome and remarks, installation details
                            and follow-up tasks are deleted too.
                        </li>
                        <li>
                            <strong>This cannot be undone.</strong> Only an
                            audit entry (who deleted it and when) is kept.
                        </li>
                    </ul>
                    {removeError && (
                        <p role="alert" className="hq-error">
                            {removeError}
                        </p>
                    )}
                    <div className="hq-form-footer">
                        <Button
                            type="button"
                            variant="outline"
                            disabled={deleting}
                            onClick={() => setRemoving(null)}
                        >
                            Cancel
                        </Button>
                        <Button
                            type="button"
                            variant="destructive"
                            disabled={deleting}
                            onClick={confirmDelete}
                        >
                            <Trash2 size={14} />
                            {deleting ? 'Deleting…' : 'Delete customer'}
                        </Button>
                    </div>
                </DialogContent>
            </Dialog>
            <CustomerImportDialog
                open={importOpen}
                onOpenChange={setImportOpen}
                lists={lists}
                onImported={(listId) => {
                    // Open the list this upload went into, filters cleared, page 1.
                    typed.current = false;
                    setSearch('');
                    router.get('/customers', listId ? { list: listId } : {}, {
                        preserveState: true,
                        preserveScroll: true,
                    });
                }}
            />
            <Dialog
                open={open}
                onOpenChange={(value) => {
                    if (!form.processing) setOpen(value);
                }}
            >
                <DialogContent className="hq-dialog hq-customer-dialog">
                    <DialogHeader className="hq-dialog-head">
                        <span className="hq-dialog-icon" aria-hidden="true">
                            {editing ? (
                                <Pencil size={18} />
                            ) : (
                                <UserPlus size={18} />
                            )}
                        </span>
                        <div>
                            <DialogTitle>
                                {editing ? 'Edit Customer' : 'Add Customer'}
                            </DialogTitle>
                            <DialogDescription>
                                Customer details, current lead outcome and
                                primary installation. Fields marked * are
                                required.
                                {!editing && (
                                    <>
                                        {' '}
                                        Saved to{' '}
                                        <strong>
                                            {currentList?.name ??
                                                'Added manually'}
                                        </strong>
                                        .
                                    </>
                                )}
                            </DialogDescription>
                        </div>
                    </DialogHeader>
                    <form onSubmit={submit} className="hq-customer-form">
                        <section className="hq-form-section">
                            <header>
                                <UserRound size={15} aria-hidden="true" />
                                <h3>Customer details</h3>
                            </header>
                            <div className="hq-grid-form">
                                <Field
                                    name="display_name"
                                    label="Customer name"
                                    required
                                    error={form.errors.display_name}
                                >
                                    <Input
                                        id="display_name"
                                        required
                                        maxLength={150}
                                        placeholder="Full name"
                                        value={form.data.display_name}
                                        onChange={(e) =>
                                            form.setData(
                                                'display_name',
                                                e.target.value,
                                            )
                                        }
                                    />
                                </Field>
                                <Field
                                    name="phone"
                                    label="Phone (international format)"
                                    required
                                    error={form.errors.phone}
                                >
                                    <Input
                                        id="phone"
                                        type="tel"
                                        pattern="\+[1-9][0-9]{7,14}"
                                        maxLength={16}
                                        title="Use international format, for example +60123456789."
                                        placeholder="+60123456789"
                                        required
                                        value={form.data.phone}
                                        onChange={(e) =>
                                            form.setData(
                                                'phone',
                                                e.target.value,
                                            )
                                        }
                                    />
                                </Field>
                                <Field
                                    name="ic"
                                    label={
                                        editing
                                            ? 'Replace IC (leave blank to keep)'
                                            : 'IC number (optional)'
                                    }
                                    error={form.errors.ic}
                                >
                                    <Input
                                        id="ic"
                                        inputMode="numeric"
                                        autoComplete="off"
                                        maxLength={12}
                                        placeholder="12 digits · stored encrypted"
                                        value={form.data.ic}
                                        onChange={(e) =>
                                            form.setData('ic', e.target.value)
                                        }
                                    />
                                </Field>
                                <Field
                                    name="legacy_hp_code"
                                    label="HP Code / source reference (optional)"
                                    error={form.errors.legacy_hp_code}
                                >
                                    <Input
                                        id="legacy_hp_code"
                                        value={form.data.legacy_hp_code}
                                        onChange={(e) =>
                                            form.setData(
                                                'legacy_hp_code',
                                                e.target.value,
                                            )
                                        }
                                    />
                                </Field>
                                <div className="hq-span-2">
                                    <Field
                                        name="address"
                                        label="Customer address (optional)"
                                        error={form.errors.address}
                                    >
                                        <Textarea
                                            id="address"
                                            rows={2}
                                            placeholder="Street, area, postcode, city, state"
                                            value={form.data.address}
                                            onChange={(e) =>
                                                form.setData(
                                                    'address',
                                                    e.target.value,
                                                )
                                            }
                                        />
                                    </Field>
                                </div>
                            </div>
                        </section>
                        <section className="hq-form-section">
                            <header>
                                <ClipboardList size={15} aria-hidden="true" />
                                <h3>Status &amp; lead outcome</h3>
                            </header>
                            <div className="hq-grid-form">
                                <Field
                                    name="lifecycle_status"
                                    label="Customer lifecycle"
                                    required
                                    error={form.errors.lifecycle_status}
                                >
                                    <select
                                        id="lifecycle_status"
                                        required
                                        value={form.data.lifecycle_status}
                                        onChange={(e) =>
                                            form.setData(
                                                'lifecycle_status',
                                                e.target.value,
                                            )
                                        }
                                    >
                                        {Object.entries(lifecycle).map(
                                            ([key, label]) => (
                                                <option key={key} value={key}>
                                                    {label}
                                                </option>
                                            ),
                                        )}
                                    </select>
                                </Field>
                                <Field
                                    name="action_status"
                                    label="Lead outcome"
                                    required
                                    error={form.errors.action_status}
                                >
                                    <select
                                        id="action_status"
                                        required
                                        value={form.data.action_status}
                                        onChange={(e) =>
                                            form.setData(
                                                'action_status',
                                                e.target.value,
                                            )
                                        }
                                    >
                                        {Object.entries(outcomes).map(
                                            ([key, label]) => (
                                                <option key={key} value={key}>
                                                    {label}
                                                </option>
                                            ),
                                        )}
                                    </select>
                                </Field>
                                <div className="hq-span-2">
                                    <Field
                                        name="remark"
                                        label="Latest lead remark (optional)"
                                        error={form.errors.remark}
                                    >
                                        <Textarea
                                            id="remark"
                                            rows={2}
                                            placeholder="Notes from the latest call or visit"
                                            value={form.data.remark}
                                            onChange={(e) =>
                                                form.setData(
                                                    'remark',
                                                    e.target.value,
                                                )
                                            }
                                        />
                                    </Field>
                                </div>
                            </div>
                        </section>
                        <section className="hq-form-section">
                            <header>
                                <Wrench size={15} aria-hidden="true" />
                                <h3>Primary installation</h3>
                            </header>
                            <div className="hq-grid-form hq-grid-form-3">
                                <div className="hq-span-3">
                                    <Field
                                        name="existing_product"
                                        label="Existing product / model (optional)"
                                        error={form.errors.existing_product}
                                    >
                                        <Input
                                            id="existing_product"
                                            list="workspace-product-catalog"
                                            placeholder="e.g. CHP-18AR (VILLAEM 2)"
                                            value={form.data.existing_product}
                                            onChange={(e) =>
                                                form.setData((data) => ({
                                                    ...data,
                                                    existing_product:
                                                        e.target.value,
                                                    contract_months: String(
                                                        catalogProducts.find(
                                                            (p) =>
                                                                `${p.name} · ${p.model_code}` ===
                                                                e.target.value,
                                                        )?.contract_months ??
                                                            data.contract_months,
                                                    ),
                                                }))
                                            }
                                        />
                                        <datalist id="workspace-product-catalog">
                                            {catalogProducts.map((p) => (
                                                <option
                                                    key={p.id}
                                                    value={`${p.name} · ${p.model_code}`}
                                                />
                                            ))}
                                        </datalist>
                                    </Field>
                                </div>
                                <Field
                                    name="installed_on"
                                    label="Installation date (optional)"
                                    error={form.errors.installed_on}
                                >
                                    <Input
                                        id="installed_on"
                                        type="date"
                                        value={form.data.installed_on}
                                        onChange={(e) =>
                                            form.setData(
                                                'installed_on',
                                                e.target.value,
                                            )
                                        }
                                    />
                                </Field>
                                <Field
                                    name="expires_on"
                                    label="Expiry date (optional)"
                                    error={form.errors.expires_on}
                                >
                                    <Input
                                        id="expires_on"
                                        type="date"
                                        value={form.data.expires_on}
                                        onChange={(e) =>
                                            form.setData(
                                                'expires_on',
                                                e.target.value,
                                            )
                                        }
                                    />
                                </Field>
                                <Field
                                    name="contract_months"
                                    label="Contract (months, optional)"
                                    error={form.errors.contract_months}
                                >
                                    <Input
                                        id="contract_months"
                                        type="number"
                                        min={1}
                                        max={240}
                                        placeholder="e.g. 60"
                                        value={form.data.contract_months}
                                        onChange={(e) =>
                                            form.setData(
                                                'contract_months',
                                                e.target.value,
                                            )
                                        }
                                    />
                                </Field>
                            </div>
                        </section>
                        <label
                            htmlFor="do_not_call"
                            className="hq-dnc-card"
                            data-checked={form.data.do_not_call}
                        >
                            <PhoneOff size={16} aria-hidden="true" />
                            <span>
                                <strong>Do Not Call</strong>
                                <small>
                                    Keep this customer out of calling lists.
                                    Leaving this off does not mean the customer
                                    has agreed to be called.
                                </small>
                            </span>
                            <Checkbox
                                id="do_not_call"
                                checked={form.data.do_not_call}
                                onCheckedChange={(value) =>
                                    form.setData('do_not_call', value === true)
                                }
                            />
                        </label>
                        {form.errors.version && (
                            <p role="alert" className="hq-error">
                                {form.errors.version}
                            </p>
                        )}
                        <div className="hq-form-footer hq-sticky-footer">
                            {editing && canDelete && (
                                <Button
                                    type="button"
                                    variant="ghost"
                                    className="hq-row-delete mr-auto"
                                    disabled={form.processing}
                                    onClick={() => {
                                        setRemoveError('');
                                        setRemoving(editing);
                                        setOpen(false);
                                    }}
                                >
                                    <Trash2 size={14} />
                                    Delete customer
                                </Button>
                            )}
                            <Button
                                type="button"
                                variant="outline"
                                disabled={form.processing}
                                onClick={() => setOpen(false)}
                            >
                                Cancel
                            </Button>
                            <Button
                                className="hq-gold-button"
                                disabled={form.processing}
                            >
                                {form.processing ? 'Saving…' : 'Save Customer'}
                            </Button>
                        </div>
                    </form>
                </DialogContent>
            </Dialog>
        </>
    );
}
