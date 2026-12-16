import type { ReactNode } from 'react';

export type KpiMetric = {
    label: string;
    value: ReactNode;
    description?: string;
};

/** One presentation contract for dashboard statistics in both portals. */
export function KpiCard({ label, value, description }: KpiMetric) {
    return (
        <section className="hq-panel hq-stat" data-kpi-card>
            <div className="hq-stat-label">{label}</div>
            <div className="hq-stat-value">{value}</div>
            {description && <p className="hq-stat-note">{description}</p>}
        </section>
    );
}

export function KpiCardGrid({ metrics }: { metrics: KpiMetric[] }) {
    return (
        <div className="hq-stats">
            {metrics.map((metric) => (
                <KpiCard key={metric.label} {...metric} />
            ))}
        </div>
    );
}
