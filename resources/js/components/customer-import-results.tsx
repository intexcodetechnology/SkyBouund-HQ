import {
    CircleAlert,
    CircleCheck,
    FileDown,
    FileSpreadsheet,
    FileText,
    RefreshCw,
    Rows3,
    SkipForward,
    Trash2,
    UserPlus,
    type LucideIcon,
} from 'lucide-react';
import { useEffect, useState, type CSSProperties } from 'react';

type Tone = 'neutral' | 'ok' | 'info' | 'warn' | 'muted' | 'bad';

// Captions avoid the other labels' words: browser tests find cards by label text.
const metrics: {
    key: string;
    label: string;
    caption: string;
    icon: LucideIcon;
    tone: Tone;
}[] = [
    {
        key: 'total',
        label: 'Rows in file',
        caption: 'Customer rows read from the upload',
        icon: Rows3,
        tone: 'neutral',
    },
    {
        key: 'imported',
        label: 'Imported',
        caption: 'New customers created',
        icon: UserPlus,
        tone: 'ok',
    },
    {
        key: 'updated',
        label: 'Updated',
        caption: 'Existing customers refreshed',
        icon: RefreshCw,
        tone: 'info',
    },
    {
        key: 'skipped',
        label: 'Skipped',
        caption: 'Duplicates left unchanged',
        icon: SkipForward,
        tone: 'warn',
    },
    {
        key: 'removed',
        label: 'Removed',
        caption: 'Taken out during review',
        icon: Trash2,
        tone: 'muted',
    },
    {
        key: 'failed',
        label: 'Failed',
        caption: 'Invalid data, see the report',
        icon: CircleAlert,
        tone: 'bad',
    },
];

const formats = [
    { format: 'pdf', label: 'PDF', hint: 'Print-ready', icon: FileText },
    {
        format: 'xlsx',
        label: 'Excel',
        hint: '.xlsx',
        icon: FileSpreadsheet,
    },
    { format: 'csv', label: 'CSV', hint: 'Plain data', icon: FileDown },
];

/** Counts up from 0 to the target; jumps straight there when motion is reduced. */
function useCountUp(target: number, duration = 700): number {
    const [value, setValue] = useState(0);
    useEffect(() => {
        if (
            target === 0 ||
            window.matchMedia('(prefers-reduced-motion: reduce)').matches
        ) {
            setValue(target);
            return;
        }
        let frame = 0;
        const start = performance.now();
        const tick = (now: number) => {
            const progress = Math.min(1, (now - start) / duration);
            setValue(Math.round(target * (1 - Math.pow(1 - progress, 3))));
            if (progress < 1) frame = requestAnimationFrame(tick);
        };
        frame = requestAnimationFrame(tick);
        return () => cancelAnimationFrame(frame);
    }, [target, duration]);
    return value;
}

function MetricCard({
    metric,
    count,
    index,
}: {
    metric: (typeof metrics)[number];
    count: number;
    index: number;
}) {
    const value = useCountUp(count);
    const Icon = metric.icon;
    return (
        <div
            className="hq-result-card"
            data-tone={metric.tone}
            data-empty={count === 0}
            style={{ '--i': index } as CSSProperties}
        >
            <span className="hq-result-icon" aria-hidden="true">
                <Icon size={16} />
            </span>
            <strong>{value}</strong>
            <span className="hq-result-label">{metric.label}</span>
            <small>{metric.caption}</small>
        </div>
    );
}

export default function ImportResults({
    summary,
    reportUrl,
}: {
    summary: Record<string, number>;
    reportUrl: string;
}) {
    const total = summary.total ?? 0;
    const attention =
        (summary.skipped ?? 0) + (summary.removed ?? 0) + (summary.failed ?? 0);
    const saved = (summary.imported ?? 0) + (summary.updated ?? 0);
    const shown = metrics.filter(
        (metric) => metric.key in summary || metric.key === 'total',
    );

    return (
        <div className="hq-import-results">
            <div
                className="hq-result-banner"
                data-tone={summary.failed ? 'warn' : 'ok'}
            >
                {summary.failed ? (
                    <CircleAlert size={24} aria-hidden="true" />
                ) : (
                    <CircleCheck size={24} aria-hidden="true" />
                )}
                <div>
                    <strong>
                        {saved} of {total} customer
                        {total === 1 ? '' : 's'} saved
                    </strong>
                    <p>
                        Your Customer Database has refreshed automatically.
                        Imported and updated records can now be searched, viewed
                        and edited.
                    </p>
                </div>
            </div>

            {total > 0 && (
                <div
                    className="hq-result-bar"
                    role="img"
                    aria-label={`Of ${total} rows: ${shown
                        .filter((metric) => metric.key !== 'total')
                        .map(
                            (metric) =>
                                `${summary[metric.key] ?? 0} ${metric.label.toLowerCase()}`,
                        )
                        .join(', ')}`}
                >
                    {shown
                        .filter(
                            (metric) =>
                                metric.key !== 'total' &&
                                (summary[metric.key] ?? 0) > 0,
                        )
                        .map((metric) => (
                            <span
                                key={metric.key}
                                data-tone={metric.tone}
                                title={`${metric.label}: ${summary[metric.key]}`}
                                style={{
                                    width: `${((summary[metric.key] ?? 0) / total) * 100}%`,
                                }}
                            />
                        ))}
                </div>
            )}

            <div
                className="customer-import-counts hq-result-cards"
                role="status"
            >
                {shown.map((metric, index) => (
                    <MetricCard
                        key={metric.key}
                        metric={metric}
                        count={summary[metric.key] ?? 0}
                        index={index}
                    />
                ))}
            </div>

            <section
                className="hq-report-download"
                aria-labelledby="import-report-heading"
            >
                <div className="hq-report-copy">
                    <FileText size={20} aria-hidden="true" />
                    <div>
                        <strong id="import-report-heading">Error report</strong>
                        <p>
                            {attention > 0
                                ? `${attention} row${attention === 1 ? '' : 's'} need${attention === 1 ? 's' : ''} attention. The report lists spreadsheet row numbers, statuses and reasons only, with no customer details.`
                                : 'No errors. Every selected row was saved. You can still download the summary for your records.'}
                        </p>
                    </div>
                </div>
                <div
                    className="hq-report-formats"
                    role="group"
                    aria-label="Choose a report format"
                >
                    {formats.map(({ format, label, hint, icon: Icon }) => (
                        <a
                            key={format}
                            href={`${reportUrl}?format=${format}`}
                            className="hq-report-format"
                            data-format={format}
                            aria-label={`Download error report as ${label}`}
                            download
                        >
                            <Icon size={18} aria-hidden="true" />
                            <span>
                                <strong>{label}</strong>
                                <small>{hint}</small>
                            </span>
                        </a>
                    ))}
                </div>
            </section>
        </div>
    );
}
