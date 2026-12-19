import { KpiCard } from '@/components/kpi-card';
import { Head, Link, router, usePage } from '@inertiajs/react';
import {
    ArrowDownUp,
    ArrowRight,
    Check,
    ChevronLeft,
    ChevronRight,
    Circle,
    Filter,
    RefreshCw,
    Search,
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
    values.map((value) => ({ value, label: value.replaceAll('_', ' ') }));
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
export function FiltersToolbar({
    filters,
    fields = [],
    searchLabel = 'Search records',
    showDates = false,
}: {
    filters: Filters;
    fields?: FilterField[];
    searchLabel?: string;
    showDates?: boolean;
}) {
    const { url } = usePage();
    const path = url.split('?')[0];
    const [values, setValues] = useState<Filters>(filters);
    const [busy, setBusy] = useState(false);
    useEffect(() => {
        setValues(filters);
    }, [JSON.stringify(filters)]);
    useEffect(() => {
        const start = router.on('start', () => setBusy(true));
        const end = router.on('finish', () => setBusy(false));
        return () => {
            start();
            end();
        };
    }, []);
    const submit = () =>
        router.get(
            path,
            Object.fromEntries(
                Object.entries(values).filter(
                    ([key, value]) =>
                        !['page', 'cursor'].includes(key) &&
                        value !== '' &&
                        value != null,
                ),
            ),
            { preserveScroll: true, preserveState: true },
        );
    return (
        <form
            className="platform-toolbar"
            aria-label="Record filters"
            aria-busy={busy}
            onSubmit={(e) => {
                e.preventDefault();
                submit();
            }}
        >
            <label className="platform-search-field">
                <span>
                    <Search size={14} />
                    {searchLabel}
                </span>
                <input
                    type="search"
                    value={values.search ?? ''}
                    maxLength={150}
                    placeholder="Search…"
                    onChange={(e) =>
                        setValues({ ...values, search: e.target.value })
                    }
                />
            </label>
            {fields.map((field) => (
                <label key={field.key}>
                    <span>{field.label}</span>
                    <select
                        aria-label={field.label}
                        value={values[field.key] ?? ''}
                        onChange={(e) =>
                            setValues({
                                ...values,
                                [field.key]: e.target.value,
                            })
                        }
                    >
                        <option value="">
                            All {field.label.toLowerCase()}
                        </option>
                        {field.options?.map((o) => (
                            <option key={o.value} value={o.value}>
                                {o.label}
                            </option>
                        ))}
                    </select>
                </label>
            ))}
            {showDates &&
                ['from', 'to'].map((key) => (
                    <label key={key}>
                        <span>
                            {key === 'from' ? 'From date' : 'To date'} · MYT
                        </span>
                        <input
                            type="date"
                            value={values[key] ?? ''}
                            onChange={(e) =>
                                setValues({ ...values, [key]: e.target.value })
                            }
                        />
                    </label>
                ))}
            <div className="platform-toolbar-actions">
                <Button type="submit" disabled={busy}>
                    <Filter size={14} />
                    {busy ? 'Loading…' : 'Apply filters'}
                </Button>
                <Button
                    type="button"
                    variant="outline"
                    onClick={() =>
                        router.get(path, {}, { preserveScroll: true })
                    }
                >
                    <X size={14} />
                    Reset
                </Button>
                <Button
                    type="button"
                    variant="ghost"
                    onClick={() => router.reload()}
                    disabled={busy}
                    title="Refresh records"
                >
                    <RefreshCw
                        size={14}
                        className={busy ? 'animate-spin' : ''}
                    />
                    Refresh
                </Button>
            </div>
        </form>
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
                            Latest activities
                        </Button>
                        <Button
                            variant="outline"
                            disabled={!nextCursor}
                            onClick={() => go(page + 1, nextCursor!)}
                        >
                            Older activities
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
                            Keep current settings
                        </Button>
                        <Button
                            onClick={() => {
                                confirmed.current = true;
                                setOpen(false);
                                form.current?.requestSubmit();
                            }}
                        >
                            Confirm change
                            <ArrowRight size={14} />
                        </Button>
                    </div>
                </DialogContent>
            </Dialog>
        </>
    );
}
