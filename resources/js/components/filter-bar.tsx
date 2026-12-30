import {
    CalendarDays,
    Check,
    ChevronDown,
    Search,
    SlidersHorizontal,
    X,
    type LucideIcon,
} from 'lucide-react';
import type { ReactNode } from 'react';
import { Button } from '@/components/ui/button';
import {
    DropdownMenu,
    DropdownMenuContent,
    DropdownMenuItem,
    DropdownMenuLabel,
    DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';

/** The filter bar shared by every Super Admin, Admin and Agent page. Styles: workspace.css. */
export function FilterBar({
    label,
    busy,
    className = '',
    children,
}: {
    /** Read by screen readers, such as "Filter customers". */
    label: string;
    busy?: boolean;
    className?: string;
    children: ReactNode;
}) {
    return (
        <div
            className={`hq-catalog-toolbar ${className}`}
            role="search"
            aria-label={label}
            aria-busy={busy}
        >
            <span className="hq-toolbar-label">
                <SlidersHorizontal size={14} aria-hidden="true" />
                Filter
            </span>
            {children}
        </div>
    );
}

/** Controls after this start the bar's second row and share its width. */
export function FilterBreak() {
    return <span className="hq-toolbar-break" aria-hidden="true" />;
}

export function FilterSearch({
    label,
    placeholder,
    value,
    maxLength,
    onChange,
    onEnter,
}: {
    label: string;
    placeholder: string;
    value: string;
    maxLength?: number;
    onChange: (value: string) => void;
    /** Applies the search now instead of waiting for a pause in typing. */
    onEnter?: () => void;
}) {
    return (
        <label className="hq-search">
            <Search size={14} aria-hidden="true" />
            <span className="sr-only">{label}</span>
            <input
                type="search"
                placeholder={placeholder}
                value={value}
                maxLength={maxLength}
                onChange={(e) => onChange(e.target.value)}
                onKeyDown={(e) => {
                    if (e.key === 'Enter') onEnter?.();
                }}
            />
        </label>
    );
}

export function FilterDate({
    label,
    value,
    min,
    max,
    onChange,
}: {
    label: string;
    value: string;
    min?: string;
    max?: string;
    onChange: (value: string) => void;
}) {
    return (
        <label className="hq-date-filter">
            <CalendarDays size={14} aria-hidden="true" />
            <span>{label}</span>
            <input
                type="date"
                value={value}
                min={min || undefined}
                max={max || undefined}
                onChange={(e) => onChange(e.target.value)}
            />
        </label>
    );
}

export type ViewOption<T extends string> = {
    value: T;
    label: string;
    hint: string;
    icon: LucideIcon;
};

/** Switches between cards, compact rows and the table, at the end of the filter bar. */
export function ViewMenu<T extends string>({
    options,
    value,
    onChange,
}: {
    options: ViewOption<T>[];
    value: T;
    onChange: (value: T) => void;
}) {
    const current = options.find((o) => o.value === value) ?? options[0];
    return (
        <DropdownMenu>
            <DropdownMenuTrigger asChild>
                <Button variant="outline" className="hq-toolbar-button">
                    <current.icon aria-hidden="true" />
                    View: {current.label}
                    <ChevronDown aria-hidden="true" />
                </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end" className="hq-view-menu w-56">
                <DropdownMenuLabel>Layout</DropdownMenuLabel>
                {options.map((option) => (
                    <DropdownMenuItem
                        key={option.value}
                        onSelect={() => onChange(option.value)}
                        data-active={value === option.value}
                    >
                        <option.icon aria-hidden="true" />
                        <span className="grid">
                            <span>{option.label}</span>
                            <small className="hq-muted">{option.hint}</small>
                        </span>
                        {value === option.value && (
                            <Check className="ml-auto" aria-hidden="true" />
                        )}
                    </DropdownMenuItem>
                ))}
            </DropdownMenuContent>
        </DropdownMenu>
    );
}

/** A complete year-month-day. Typing a year passes through 0002, 0020 and so on. */
export const completeDate = (value: string) =>
    value === '' || /^(19|20)\d\d-\d\d-\d\d$/.test(value);

export type FilterChip = { label: string; onRemove: () => void };

/** The result count, with a removable chip for each filter in use. */
export function FilterSummary({
    children,
    chips,
    onClear,
}: {
    children: ReactNode;
    chips: FilterChip[];
    onClear: () => void;
}) {
    return (
        <div className="hq-filter-summary" aria-live="polite">
            <span>{children}</span>
            {chips.map((chip) => (
                <button
                    key={chip.label}
                    type="button"
                    className="hq-filter-chip"
                    aria-label={`Remove filter ${chip.label}`}
                    onClick={chip.onRemove}
                >
                    {chip.label}
                    <X size={12} aria-hidden="true" />
                </button>
            ))}
            {chips.length > 1 && (
                <button
                    type="button"
                    className="hq-filter-clear"
                    onClick={onClear}
                >
                    <X size={12} aria-hidden="true" /> Clear Filters
                </button>
            )}
        </div>
    );
}
