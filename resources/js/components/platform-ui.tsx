import { KpiCard } from '@/components/kpi-card';
import { Head, Link, router, usePage } from '@inertiajs/react';
import {
    ArrowDownUp,
    ArrowRight,
    Check,
    ChevronLeft,
    ChevronRight,
    Circle,
    RefreshCw,
    Search,
    ChevronsLeft,
    X,
} from 'lucide-react';
import {
    useEffect,
    useRef,
    useState,
    type ComponentProps,
    type PropsWithChildren,
    type ReactNode,
} from 'react';
import { Editor } from '@/components/billing-ui';
import {
    FilterBar,
    FilterBreak,
    FilterDate,
    FilterSearch,
    FilterSummary,
    completeDate,
    type FilterChip,
} from '@/components/filter-bar';
import { Button } from '@/components/ui/button';
import {
    Dialog,
    DialogContent,
    DialogDescription,
    DialogHeader,
    DialogTitle,
} from '@/components/ui/dialog';
import '../../css/platform.css';
import '../../css/platform-management.css';

export type Filters = Record<string, string | number | undefined>;
export type Option = { value: string; label: string };
export type FilterField = {
    key: string;
    label: string;
    options?: Option[];
    type?: 'date';
};
export const statusOptions = (values: string[]): Option[] =>
    values.map((value) => ({
        value,
        label: value.replaceAll('_', ' ').replace(/^./, (c) => c.toUpperCase()),
    }));
export function timestamp(value?: string | null, time = false) {
    if (!value) return '—';
    const date = new Date(
        value.includes('T') ? value : value.replace(' ', 'T') + 'Z',
    );
    if (Number.isNaN(date.getTime())) return value;
    return new Intl.DateTimeFormat('en-MY', {
        timeZone: 'Asia/Kuala_Lumpur',
        day: 'numeric',
        month: 'short',
        year: 'numeric',
        ...(time ? { hour: '2-digit', minute: '2-digit' } : {}),
    }).format(date);
}

export function StatusBadge({ value = 'pending' }: { value?: string | null }) {
    const label = value || 'pending';
    const good = ['active', 'ready', 'paid', 'sent'].includes(label);
    const negative = [
        'suspended',
        'failed',
        'expired',
        'cancelled',
        'uncertain',
        'refunded',
    ].includes(label);
    return (
        <span
            className={`platform-status ${good ? 'is-positive' : negative ? 'is-muted' : ''}`}
        >
            <span aria-hidden="true">
                {good ? (
                    <Check size={11} />
                ) : (
                    <Circle size={7} fill="currentColor" />
                )}
            </span>
            {label.replaceAll('_', ' ')}
        </span>
    );
}

export function PlatformShell({
    title,
    description,
    action,
    children,
}: PropsWithChildren<{
    title: string;
    description: string;
    action?: ReactNode;
}>) {
    const root = useRef<HTMLDivElement>(null);
    const page = usePage();
    const path = page.url.split('?')[0];
    const sections = [
        [{ title: 'Subscriptions', url: '/platform/subscriptions' }, { title: 'Plans', url: '/platform/plans' }],
        [{ title: 'Payments', url: '/platform/payments' }, { title: 'Invoices', url: '/platform/invoices' }],
    ].find(group => group.some(section => section.url === path));
    useEffect(() => {
        const element = root.current;
        if (
            !element ||
            !('IntersectionObserver' in window) ||
            window.matchMedia('(prefers-reduced-motion: reduce)').matches
        )
            return;
        const observer = new IntersectionObserver(
            (entries) =>
                entries.forEach((entry) => {
                    if (!entry.isIntersecting) return;
                    entry.target.classList.add('platform-entered');
                    observer.unobserve(entry.target);
                }),
            { threshold: 0.06 },
        );
        const nodes = element.querySelectorAll<HTMLElement>(
            '[data-platform-reveal]',
        );
        nodes.forEach((node, index) => {
            node.classList.add('platform-reveal-ready');
            node.style.setProperty(
                '--platform-delay',
                `${Math.min(index, 4) * 80}ms`,
            );
            observer.observe(node);
        });
        const showFocused = (event: FocusEvent) => {
            if (event.target instanceof Element)
                event.target
                    .closest('[data-platform-reveal]')
                    ?.classList.add('platform-entered');
        };
        element.addEventListener('focusin', showFocused);
        return () => {
            observer.disconnect();
            element.removeEventListener('focusin', showFocused);
            nodes.forEach((n) => n.classList.remove('platform-reveal-ready'));
        };
    }, [page.url]);
    return (
        <div className="platform-portal" ref={root}>
            <Head title={title} />
            <div className="platform-intro">
                <div>
                    <p>{description}</p>
                </div>
                {action}
            </div>
            {sections && (
                <nav className="platform-section-tabs" aria-label="Section navigation">
                    {sections.map(section => (
                        <Link key={section.url} href={section.url}
                            aria-current={section.url === path ? 'page' : undefined}>
                            {section.title}
                        </Link>
                    ))}
                </nav>
            )}
            {children}
        </div>
    );
}

export function MetricCards({ stats }: { stats: Record<string, ReactNode> }) {
    return (
        <div
            className="platform-metrics"
            data-metric-count={Object.keys(stats).length}
        >
            {Object.entries(stats).map(([label, value]) => (
                <KpiCard
                    key={label}
                    label={label}
                    value={value}
                    description="Recorded platform data"
                />
            ))}
        </div>
    );
}
/** Filter bar for the audit, payment, invoice and subscription records. Filters apply on their own. */
export function FiltersToolbar({
    filters,
    fields = [],
    total,
    noun,
    searchLabel = 'Search records',
    showDates = false,
}: {
    filters: Filters;
    fields?: FilterField[];
    total: number;
    noun: string;
    searchLabel?: string;
    showDates?: boolean;
}) {
    const path = usePage().url.split('?')[0];
    const current = (key: string) => String(filters[key] ?? '');
    const [search, setSearch] = useState(current('search'));
    const [from, setFrom] = useState(current('from'));
    const [to, setTo] = useState(current('to'));
    const [busy, setBusy] = useState(false);
    const timer = useRef<number | undefined>(undefined);
    const progress = {
        onStart: () => setBusy(true),
        onFinish: () => setBusy(false),
    };
    const datesReady = (a: string, b: string) =>
        completeDate(a) && completeDate(b) && !(a && b && b < a);
    const cancelPending = () => {
        window.clearTimeout(timer.current);
        timer.current = undefined;
    };
    const apply = (next: Filters) => {
        cancelPending();
        const merged: Filters = {
            ...filters,
            search: search.trim(),
            ...(datesReady(from, to) ? { from, to } : {}),
            ...next,
            page: '',
            cursor: '',
        };
        router.get(
            path,
            Object.fromEntries(
                Object.entries(merged).filter(
                    ([, value]) => value !== '' && value != null,
                ),
            ),
            {
                preserveScroll: true,
                preserveState: true,
                replace: true,
                ...progress,
            },
        );
    };
    // Typing applies after a short pause, without a request per keystroke.
    const applySoon = (next: Filters, delay: number) => {
        cancelPending();
        timer.current = window.setTimeout(() => apply(next), delay);
    };
    const changeDates = (nextFrom: string, nextTo: string) => {
        setFrom(nextFrom);
        setTo(nextTo);
        cancelPending();
        if (datesReady(nextFrom, nextTo))
            applySoon({ from: nextFrom, to: nextTo }, 600);
    };
    useEffect(() => () => window.clearTimeout(timer.current), []);
    // Follow the address bar (Back, links), but never overwrite what is being typed.
    useEffect(() => {
        if (timer.current === undefined) setSearch(current('search'));
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [filters.search]);
    useEffect(() => {
        if (timer.current !== undefined) return;
        setFrom(current('from'));
        setTo(current('to'));
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [filters.from, filters.to]);

    const chips: FilterChip[] = [
        ...(current('search')
            ? [
                  {
                      label: `Search: “${current('search')}”`,
                      onRemove: () => {
                          setSearch('');
                          apply({ search: '' });
                      },
                  },
              ]
            : []),
        ...fields
            .filter((field) => current(field.key))
            .map((field) => ({
                label: `${field.label}: ${field.options?.find((o) => o.value === current(field.key))?.label ?? current(field.key)}`,
                onRemove: () => apply({ [field.key]: '' }),
            })),
        ...(showDates
            ? (['from', 'to'] as const)
                  .filter((key) => current(key))
                  .map((key) => ({
                      label: `${key === 'from' ? 'From' : 'To'}: ${timestamp(`${current(key)}T00:00:00+08:00`)}`,
                      onRemove: () => {
                          (key === 'from' ? setFrom : setTo)('');
                          apply({ [key]: '' });
                      },
                  }))
            : []),
    ];
    const select = (field: FilterField) => (
        <select
            key={field.key}
            aria-label={`Filter ${field.label.toLowerCase()}`}
            value={current(field.key)}
            data-active={current(field.key) !== ''}
            onChange={(e) => apply({ [field.key]: e.target.value })}
        >
            <option value="">{field.label}: all</option>
            {field.options?.map((o) => (
                <option key={o.value} value={o.value}>
                    {o.label}
                </option>
            ))}
        </select>
    );
    return (
        <div>
            <FilterBar label={`Filter ${noun}s`} busy={busy}>
                <FilterSearch
                    label={`Search ${noun}s`}
                    placeholder={searchLabel}
                    maxLength={150}
                    value={search}
                    onChange={(value) => {
                        setSearch(value);
                        applySoon({ search: value.trim() }, 350);
                    }}
                    onEnter={() => apply({ search: search.trim() })}
                />
                {fields.slice(0, 2).map(select)}
                <FilterBreak />
                {fields.slice(2).map(select)}
                {showDates && (
                    <>
                        <FilterDate
                            label="From"
                            value={from}
                            max={to}
                            onChange={(value) => changeDates(value, to)}
                        />
                        <FilterDate
                            label="To"
                            value={to}
                            min={from}
                            onChange={(value) => changeDates(from, value)}
                        />
                    </>
                )}
                <Button
                    type="button"
                    variant="outline"
                    className="hq-toolbar-button"
                    onClick={() => router.reload(progress)}
                    disabled={busy}
                    title="Refresh records"
                >
                    <RefreshCw
                        size={14}
                        className={busy ? 'animate-spin' : ''}
                    />
                    Refresh
                </Button>
            </FilterBar>
            <FilterSummary
                chips={chips}
                onClear={() => {
                    cancelPending();
                    setSearch('');
                    setFrom('');
                    setTo('');
                    router.get(
                        path,
                        {},
                        {
                            preserveScroll: true,
                            preserveState: true,
                            replace: true,
                            ...progress,
                        },
                    );
                }}
            >
                {busy ? (
                    'Updating…'
                ) : (
                    <>
                        <strong>{total.toLocaleString()}</strong> {noun}
                        {total === 1 ? '' : 's'}
                    </>
                )}
            </FilterSummary>
        </div>
    );
}

export function Pagination({
    page = 1,
    total,
    count,
    hasMore,
    filters,
    nextCursor,
}: {
    page?: number;
    total: number;
    count: number;
    hasMore?: boolean;
    filters: Filters;
    nextCursor?: string | null;
}) {
    const path = usePage().url.split('?')[0];
    const go = (n: number, cursor?: string) =>
        router.get(
            path,
            { ...filters, page: n, ...(cursor ? { cursor } : { cursor: '' }) },
            { preserveScroll: true },
        );
    return (
        <nav className="platform-pagination" aria-label="Records pagination">
            <span>
                {total.toLocaleString()} matching records · {count} shown
                {nextCursor === undefined ? ` · Page ${page}` : ''}
            </span>
            <div>
                {nextCursor !== undefined ? (
                    <>
                        <Button
                            variant="outline"
                            disabled={!filters.cursor}
                            onClick={() => go(1)}
                        >
                            <ChevronsLeft aria-hidden="true" />
                            Latest Activities
                        </Button>
                        <Button
                            variant="outline"
                            disabled={!nextCursor}
                            onClick={() => go(page + 1, nextCursor!)}
                        >
                            Older Activities
                            <ChevronRight size={14} />
                        </Button>
                    </>
                ) : (
                    <>
                        <Button
                            variant="outline"
                            disabled={page <= 1}
                            onClick={() => go(page - 1)}
                        >
                            <ChevronLeft size={14} />
                            Previous
                        </Button>
                        <Button
                            variant="outline"
                            disabled={!hasMore}
                            onClick={() => go(page + 1)}
                        >
                            Next
                            <ChevronRight size={14} />
                        </Button>
                    </>
                )}
            </div>
        </nav>
    );
}

export function SortHeading({
    label,
    field,
    filters,
}: {
    label: string;
    field: string;
    filters: Filters;
}) {
    const path = usePage().url.split('?')[0];
    return (
        <button
            className="platform-sort"
            onClick={() =>
                router.get(
                    path,
                    {
                        ...filters,
                        page: 1,
                        sort: field,
                        direction:
                            filters.sort === field &&
                            filters.direction !== 'desc'
                                ? 'desc'
                                : 'asc',
                    },
                    { preserveScroll: true },
                )
            }
        >
            {label}
            <ArrowDownUp size={12} aria-hidden="true" />
        </button>
    );
}

export function EmptyState({
    title = 'No matching records',
    description = 'Try adjusting your filters. New activity will appear here when it is recorded.',
}: {
    title?: string;
    description?: string;
}) {
    return (
        <div className="platform-empty">
            <Search size={26} aria-hidden="true" />
            <h3>{title}</h3>
            <p>{description}</p>
        </div>
    );
}

export function RecordDialog({
    title,
    children,
    open,
    onClose,
}: PropsWithChildren<{ title: string; open: boolean; onClose: () => void }>) {
    return (
        <Dialog
            open={open}
            onOpenChange={(v) => {
                if (!v) onClose();
            }}
        >
            <DialogContent className="platform-record-dialog">
                <DialogHeader>
                    <DialogTitle>{title}</DialogTitle>
                    <DialogDescription>
                        Review the recorded details and available administrative
                        actions.
                    </DialogDescription>
                </DialogHeader>
                {children}
            </DialogContent>
        </Dialog>
    );
}

export function ConfirmedEditor(
    props: ComponentProps<typeof Editor> & { confirmation: string },
) {
    const [open, setOpen] = useState(false);
    const form = useRef<HTMLFormElement | null>(null);
    const confirmed = useRef(false);
    const { confirmation, ...editor } = props;
    return (
        <>
            <div
                onSubmitCapture={(e) => {
                    if (confirmed.current) {
                        confirmed.current = false;
                        return;
                    }
                    e.preventDefault();
                    e.stopPropagation();
                    form.current = e.target as HTMLFormElement;
                    setOpen(true);
                }}
            >
                <Editor {...editor} />
            </div>
            <Dialog open={open} onOpenChange={setOpen}>
                <DialogContent>
                    <DialogHeader>
                        <DialogTitle>Confirm administrative change</DialogTitle>
                        <DialogDescription>{confirmation}</DialogDescription>
                    </DialogHeader>
                    <div className="platform-dialog-actions">
                        <Button
                            variant="outline"
                            onClick={() => setOpen(false)}
                        >
                            <X aria-hidden="true" />
                            Cancel
                        </Button>
                        <Button
                            onClick={() => {
                                confirmed.current = true;
                                setOpen(false);
                                form.current?.requestSubmit();
                            }}
                        >
                            Confirm Change
                            <ArrowRight size={14} />
                        </Button>
                    </div>
                </DialogContent>
            </Dialog>
        </>
    );
}
