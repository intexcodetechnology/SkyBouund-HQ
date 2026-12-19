import { Head, router, usePage } from "@inertiajs/react";
import {
    CalendarDays,
    ChartColumn,
    FileSpreadsheet,
    FileText,
    SlidersHorizontal,
} from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { KpiCardGrid } from "@/components/kpi-card";
import { Button } from "@/components/ui/button";
import { Empty, Pagination, Panel, type Paginated } from "@/components/workspace";
import { useWorkspaceClock } from "@/hooks/use-workspace-clock";

type Counts = {
    customers: number;
    results: Record<string, number>;
    open: number;
    overdue: number;
};
type AgentRow = Counts & { id: number; name: string; active: boolean };
type WorkRecord = {
    id: string;
    at: string;
    customer: string;
    deleted: boolean;
    activity: string;
    from: string | null;
    to: string | null;
};
type Filters = { from: string; to: string; agent?: string };

function query(filters: Filters) {
    return new URLSearchParams(
        Object.entries(filters)
            .filter(([, value]) => value !== "" && value != null)
            .map(([key, value]) => [key, String(value)]),
    ).toString();
}

export default function Reports({
    filters,
    outcomes,
    performance,
    totals,
    records,
    agentOptions = [],
}: {
    filters: Filters;
    agentOptions?: { id: number; name: string }[];
    outcomes: Record<string, string>;
    performance: AgentRow[];
    totals: Counts;
    records: Paginated<WorkRecord>;
}) {
    const { errors } = usePage().props;
    const clock = useWorkspaceClock();
    const [from, setFrom] = useState(filters.from);
    const [to, setTo] = useState(filters.to);
    const [busy, setBusy] = useState(false);
    const [agent, setAgent] = useState(String(filters.agent ?? ""));

    function show(next: Filters) {
        setBusy(true);
        router.get(
            "/reports",
            { ...next, agent },
            {
                preserveState: true,
                preserveScroll: true,
                onFinish: () => setBusy(false),
            },
        );
    }
    // Dates apply on their own once complete, after typing pauses (typing a year passes 0002, 0020…).
    const timer = useRef<number | undefined>(undefined);
    useEffect(() => () => window.clearTimeout(timer.current), []);
    function change(nextFrom: string, nextTo: string) {
        window.clearTimeout(timer.current);
        const complete = (v: string) => v === "" || /^(19|20)\d\d-\d\d-\d\d$/.test(v);
        if (!complete(nextFrom) || !complete(nextTo)) return;
        if (nextFrom && nextTo && nextTo < nextFrom) return;
        timer.current = window.setTimeout(() => show({ from: nextFrom, to: nextTo }), 600);
    }

    // Downloads always match the results on screen, not unsaved filter edits.
    const work = query(filters);
    const period = `${clock.date(filters.from)} – ${clock.date(filters.to)}`;

    return (
        <>
            <Head title="Reports & Analytics" />
            <Panel>
                <div className="mb-4 flex flex-wrap items-center gap-3">
                    {agentOptions.length > 0 && (
                        <label>
                            Agent{" "}
                            <select
                                className="hq-input"
                                value={agent}
                                onChange={(e) => {
                                    setAgent(e.target.value);
                                    router.get(
                                        "/reports",
                                        { from, to, agent: e.target.value },
                                        { preserveState: true },
                                    );
                                }}
                            >
                                <option value="">All authorized agents</option>
                                {agentOptions.map((a) => (
                                    <option key={a.id} value={a.id}>
                                        {a.name}
                                    </option>
                                ))}
                            </select>
                        </label>
                    )}
                    <a href={`/reports/work.xlsx?${new URLSearchParams({ from, to, agent })}`}>
                        Download Excel Report
                    </a>
                </div>
                <p className="hq-report-intro">
                    Track your performance and work records. Pick the dates, then download your
                    report.
                </p>
                <div
                    className="hq-catalog-toolbar hq-report-filters"
                    role="search"
                    aria-label="Filter report"
                    aria-busy={busy}
                >
                    <span className="hq-toolbar-label">
                        <SlidersHorizontal size={14} aria-hidden="true" />
                        Filter
                    </span>
                    <label className="hq-date-filter">
                        <CalendarDays size={14} aria-hidden="true" />
                        <span>From</span>
                        <input
                            type="date"
                            value={from}
                            max={to || undefined}
                            onChange={(e) => {
                                setFrom(e.target.value);
                                change(e.target.value, to);
                            }}
                        />
                    </label>
                    <label className="hq-date-filter">
                        <CalendarDays size={14} aria-hidden="true" />
                        <span>To</span>
                        <input
                            type="date"
                            min={from || undefined}
                            value={to}
                            onChange={(e) => {
                                setTo(e.target.value);
                                change(from, e.target.value);
                            }}
                        />
                    </label>
                    {busy && <span className="hq-muted">Updating…</span>}
                </div>
                {(errors.from || errors.to) && (
                    <p className="hq-error mt-2" role="alert">
                        {errors.from || errors.to}
                    </p>
                )}
                <div className="hq-report-cards">
                    <article className="hq-report-card is-csv">
                        <FileSpreadsheet aria-hidden="true" />
                        <h3>Work Records CSV</h3>
                        <p>Export your customers, activity, status and date.</p>
                        <Button asChild className="hq-report-button">
                            <a href={`/reports/work.csv?${work}`}>Download CSV</a>
                        </Button>
                    </article>
                    <article className="hq-report-card is-performance">
                        <ChartColumn aria-hidden="true" />
                        <h3>Performance Summary</h3>
                        <p>Your results for the selected period.</p>
                        <Button asChild className="hq-report-button">
                            <a href={`/reports/performance.csv?${work}`}>Export Performance</a>
                        </Button>
                    </article>
                    <article className="hq-report-card is-pdf">
                        <FileText aria-hidden="true" />
                        <h3>PDF Report</h3>
                        <p>Printable report for {period}: your results and work records.</p>
                        <Button asChild className="hq-report-button">
                            <a href={`/reports/work.pdf?${work}`}>Download PDF</a>
                        </Button>
                    </article>
                </div>
            </Panel>

            <KpiCardGrid
                metrics={[
                    {
                        label: "Customers worked on",
                        value: totals.customers,
                        description: "Added, updated or followed up",
                    },
                    {
                        label: "Interested",
                        value: totals.results.interested ?? 0,
                        description: "Latest result in this period",
                    },
                    {
                        label: "Follow Up / Call Back",
                        value: (totals.results.follow_up ?? 0) + (totals.results.callback ?? 0),
                        description: "Latest result in this period",
                    },
                    {
                        label: "Closed",
                        value: totals.results.closed ?? 0,
                        description: "Latest result in this period",
                    },
                ]}
            />

            <Panel title="My Results">
                <div className="hq-table-wrap" role="region" aria-label="My results" tabIndex={0}>
                    <table className="hq-table hq-report-table">
                        <thead>
                            <tr>
                                <th scope="col">Customers worked on</th>
                                {Object.entries(outcomes).map(([key, label]) => (
                                    <th key={key} scope="col">
                                        {label}
                                    </th>
                                ))}
                                <th scope="col">Open follow-ups</th>
                                <th scope="col">Overdue</th>
                            </tr>
                        </thead>
                        <tbody>
                            {performance.map((row) => (
                                <tr key={row.id}>
                                    <td>{row.customers}</td>
                                    {Object.keys(outcomes).map((key) => (
                                        <td key={key}>{row.results[key] ?? 0}</td>
                                    ))}
                                    <td>{row.open}</td>
                                    <td>
                                        {row.overdue > 0 ? (
                                            <span className="hq-badge hq-badge-danger">
                                                {row.overdue} overdue
                                            </span>
                                        ) : (
                                            0
                                        )}
                                    </td>
                                </tr>
                            ))}
                        </tbody>
                    </table>
                </div>
                <p className="hq-subtitle">
                    Each customer counts once, under the last result you set in the period.
                    Follow-ups are as of today. Spreadsheet imports are not counted. Call counts
                    will be available once the phone system is connected.
                </p>
            </Panel>

            <Panel title="Work Records">
                {records.data.length > 0 ? (
                    <>
                        <div
                            className="hq-table-wrap"
                            role="region"
                            aria-label="Work records"
                            tabIndex={0}
                        >
                            <table className="hq-table">
                                <thead>
                                    <tr>
                                        <th scope="col">Date</th>
                                        <th scope="col">Customer</th>
                                        <th scope="col">Activity</th>
                                        <th scope="col">Status change</th>
                                    </tr>
                                </thead>
                                <tbody>
                                    {records.data.map((row) => (
                                        <tr key={row.id}>
                                            <td className="whitespace-nowrap">
                                                {clock.dateTime(row.at)}
                                            </td>
                                            <td
                                                className={
                                                    row.deleted ? "hq-muted" : "font-semibold"
                                                }
                                            >
                                                {row.customer}
                                            </td>
                                            <td>{row.activity}</td>
                                            <td>
                                                {row.to
                                                    ? row.from
                                                        ? `${row.from} → ${row.to}`
                                                        : row.to
                                                    : "—"}
                                            </td>
                                        </tr>
                                    ))}
                                </tbody>
                            </table>
                        </div>
                        <Pagination page={records} />
                    </>
                ) : (
                    <Empty>
                        No work recorded for {period}. Adding or updating a customer will show here.
                    </Empty>
                )}
            </Panel>
        </>
    );
}
