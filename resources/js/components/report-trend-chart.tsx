import { useEffect, useRef, useState, type KeyboardEvent, type PointerEvent } from 'react';

export type TrendPoint = { date: string; worked: number; closed: number };

/** The two series, in validated categorical order (blue, then orange). Colors live in reports.css. */
const SERIES = [
    { key: 'worked', label: 'Customers worked', className: 'is-worked' },
    { key: 'closed', label: 'Closed', className: 'is-closed' },
] as const;

const HEIGHT = 220;
const MARGIN = { top: 14, right: 132, bottom: 28, left: 40 };

const monthNames = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

/** Short axis and tooltip labels from a YYYY-MM-DD date, without time zone shifts. */
export function trendLabel(date: string, unit: 'day' | 'month', long = false) {
    const [year, month, day] = date.split('-').map(Number);
    const name = monthNames[month - 1];
    if (unit === 'month') return `${name} ${year}`;
    return long ? `${day} ${name} ${year}` : `${day} ${name}`;
}

/** A clean upper bound for the y axis, and its tick step. */
function scale(max: number) {
    if (max <= 4) return { top: 4, step: 1 };
    const raw = max / 4;
    const power = 10 ** Math.floor(Math.log10(raw));
    const step = [1, 2, 2.5, 5, 10].map((m) => m * power).find((s) => s >= raw) ?? raw;
    return { top: Math.ceil(max / step) * step, step };
}

function useWidth() {
    const ref = useRef<HTMLDivElement>(null);
    const [width, setWidth] = useState(640);
    useEffect(() => {
        if (!ref.current) return;
        const observer = new ResizeObserver(([entry]) => setWidth(entry.contentRect.width));
        observer.observe(ref.current);
        return () => observer.disconnect();
    }, []);
    return [ref, width] as const;
}

/** Customers worked and customers closed over the period, one point per day or month. */
export function ReportTrendChart({ points, unit }: { points: TrendPoint[]; unit: 'day' | 'month' }) {
    const [ref, width] = useWidth();
    const [active, setActive] = useState<number | null>(null);
    const plotWidth = Math.max(120, width - MARGIN.left - MARGIN.right);
    const plotHeight = HEIGHT - MARGIN.top - MARGIN.bottom;
    const { top, step } = scale(Math.max(1, ...points.map((p) => Math.max(p.worked, p.closed))));
    const x = (i: number) => MARGIN.left + (points.length === 1 ? plotWidth / 2 : (i / (points.length - 1)) * plotWidth);
    const y = (v: number) => MARGIN.top + plotHeight - (v / top) * plotHeight;
    const ticks = Array.from({ length: Math.round(top / step) + 1 }, (_, i) => i * step);
    // About six date labels, always including the first and last.
    const every = Math.max(1, Math.ceil(points.length / 6));
    const labelled = points.map((_, i) => i).filter((i) => i % every === 0 || i === points.length - 1)
        .filter((i, n, all) => i === points.length - 1 || all[n + 1] - i >= every * 0.6);
    const last = points.length - 1;
    const ends = SERIES.map((s) => ({ ...s, value: points[last]?.[s.key] ?? 0 }));
    // Keep the two end labels at least 16px apart when the lines finish close together.
    const endY = ends.map((e) => y(e.value));
    if (Math.abs(endY[0] - endY[1]) < 16) {
        const mid = (endY[0] + endY[1]) / 2;
        const upper = endY[0] <= endY[1] ? 0 : 1;
        endY[upper] = mid - 8;
        endY[1 - upper] = mid + 8;
    }

    const nearest = (event: PointerEvent<SVGRectElement>) => {
        const box = event.currentTarget.getBoundingClientRect();
        const at = ((event.clientX - box.left) / box.width) * plotWidth;
        setActive(points.length === 1 ? 0 : Math.round((at / plotWidth) * (points.length - 1)));
    };
    const keys = (event: KeyboardEvent<SVGSVGElement>) => {
        if (!['ArrowLeft', 'ArrowRight', 'Home', 'End'].includes(event.key)) return;
        event.preventDefault();
        setActive((current) => {
            if (event.key === 'Home') return 0;
            if (event.key === 'End') return last;
            const from = current ?? (event.key === 'ArrowLeft' ? last + 1 : -1);
            return Math.min(last, Math.max(0, from + (event.key === 'ArrowLeft' ? -1 : 1)));
        });
    };
    const point = active === null ? null : points[active];

    return (
        <div ref={ref} className="hq-trend">
            <ul className="hq-trend-legend" aria-label="Legend">
                {SERIES.map((s) => (
                    <li key={s.key}>
                        <span className={`hq-trend-key ${s.className}`} aria-hidden="true" />
                        {s.label}
                    </li>
                ))}
            </ul>
            <svg
                width={width}
                height={HEIGHT}
                role="img"
                tabIndex={0}
                aria-label={`Customers worked and closed by ${unit}. Use the left and right arrow keys to read each ${unit}.`}
                onKeyDown={keys}
                onBlur={() => setActive(null)}
            >
                {ticks.map((t) => (
                    <g key={t}>
                        <line className="hq-trend-grid" x1={MARGIN.left} x2={MARGIN.left + plotWidth} y1={y(t)} y2={y(t)} />
                        <text className="hq-trend-axis" x={MARGIN.left - 8} y={y(t)} dy="0.32em" textAnchor="end">
                            {t.toLocaleString()}
                        </text>
                    </g>
                ))}
                {labelled.map((i) => (
                    <text
                        key={i}
                        className="hq-trend-axis"
                        x={x(i)}
                        y={HEIGHT - 8}
                        textAnchor={points.length === 1 ? 'middle' : i === 0 ? 'start' : i === last ? 'end' : 'middle'}
                    >
                        {trendLabel(points[i].date, unit)}
                    </text>
                ))}
                {point && active !== null && (
                    <line className="hq-trend-crosshair" x1={x(active)} x2={x(active)} y1={MARGIN.top} y2={MARGIN.top + plotHeight} />
                )}
                {SERIES.map((s) => (
                    <polyline
                        key={s.key}
                        className={`hq-trend-line ${s.className}`}
                        points={points.map((p, i) => `${x(i)},${y(p[s.key])}`).join(' ')}
                    />
                ))}
                {ends.map((e, n) => (
                    <g key={e.key}>
                        <circle className={`hq-trend-dot ${e.className}`} cx={x(last)} cy={y(e.value)} r={4} />
                        <text className="hq-trend-end" x={x(last) + 10} y={endY[n]} dy="0.32em">
                            <tspan className="hq-trend-end-value">{e.value.toLocaleString()}</tspan> {e.label}
                        </text>
                    </g>
                ))}
                {point && active !== null &&
                    SERIES.map((s) => (
                        <circle key={s.key} className={`hq-trend-dot ${s.className}`} cx={x(active)} cy={y(point[s.key])} r={4} />
                    ))}
                <rect
                    className="hq-trend-hit"
                    x={MARGIN.left}
                    y={MARGIN.top}
                    width={plotWidth}
                    height={plotHeight}
                    onPointerMove={nearest}
                    onPointerDown={nearest}
                    onPointerLeave={() => setActive(null)}
                />
            </svg>
            {point && active !== null && (
                <div
                    className="hq-trend-tooltip"
                    role="status"
                    style={{
                        left: Math.min(x(active) + 12, width - 180),
                        top: MARGIN.top,
                    }}
                >
                    <strong className="hq-trend-tooltip-date">{trendLabel(point.date, unit, true)}</strong>
                    {SERIES.map((s) => (
                        <div key={s.key} className="hq-trend-tooltip-row">
                            <span className={`hq-trend-key ${s.className}`} aria-hidden="true" />
                            <strong>{point[s.key].toLocaleString()}</strong>
                            <span>{s.label}</span>
                        </div>
                    ))}
                </div>
            )}
        </div>
    );
}
