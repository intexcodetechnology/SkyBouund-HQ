import type { ReactNode } from 'react';

export type KpiMetric = {
    label: string;
    value: ReactNode;
    description?: string;
    /** Optional comparison line, such as the change from the previous period. */
    delta?: ReactNode;
};

/** One presentation contract for dashboard statistics in both portals. */
export function KpiCard({ label, value, description, delta }: KpiMetric) {
    return (
        <section className="hq-panel hq-stat" data-kpi-card>
            <div className="hq-stat-label">{label}</div>
            <div className="hq-stat-value">{value}</div>
            {delta && <div className="hq-stat-delta">{delta}</div>}
            {description && <p className="hq-stat-note">{description}</p>}
        </section>
    );
}

export function KpiCardGrid({
    metrics,
    className = '',
}: {
    metrics: KpiMetric[];
    className?: string;
}) {
    return (
        <div className={`hq-stats ${className}`.trim()}>
            {metrics.map((metric) => (
                <KpiCard key={metric.label} {...metric} />
            ))}
        </div>
    );
}
