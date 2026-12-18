import { Head, router, usePage } from '@inertiajs/react';
import { ChartColumn, FileSpreadsheet, FileText } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { KpiCardGrid } from '@/components/kpi-card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import {
    Empty,
    Pagination,
    Panel,
    useWorkspace,
    type Paginated,
} from '@/components/workspace';
import { useWorkspaceClock } from '@/hooks/use-workspace-clock';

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
    agent: string;
    customer: string;
    deleted: boolean;
    activity: string;
    from: string | null;
    to: string | null;
};
type Filters = { from: string; to: string; agent: string };

function query(filters: Filters) {
    return new URLSearchParams(
        Object.entries(filters).filter(([, value]) => value !== ''),
    ).toString();
}

export default function Reports({
    filters,
    managesTeam,
    agents,
    outcomes,
    performance,
    totals,
    records,
}: {
    filters: Filters;
    managesTeam: boolean;
    agents: { id: number; name: string; active: number }[];
    outcomes: Record<string, string>;
    performance: AgentRow[];
    totals: Counts;
    records: Paginated<WorkRecord>;
}) {
    const { workspace } = useWorkspace();
    const { errors } = usePage().props;
    const clock = useWorkspaceClock();
    const [from, setFrom] = useState(filters.from);
    const [to, setTo] = useState(filters.to);
    const [agent, setAgent] = useState(filters.agent);
    const [busy, setBusy] = useState(false);

    function show(next: Filters) {
        setBusy(true);
        router.get('/reports', next, {
            preserveState: true,
            preserveScroll: true,
            onFinish: () => setBusy(false),
        });
    }
    // Dates apply on their own once complete, after typing pauses (typing a year passes 0002, 0020…).
    const timer = useRef<number | undefined>(undefined);
    useEffect(() => () => window.clearTimeout(timer.current), []);
    function change(nextFrom: string, nextTo: string) {
        window.clearTimeout(timer.current);
        const complete = (v: string) =>
            v === '' || /^(19|20)\d\d-\d\d-\d\d$/.test(v);
        if (!complete(nextFrom) || !complete(nextTo)) return;
        if (nextFrom && nextTo && nextTo < nextFrom) return;
        timer.current = window.setTimeout(
            () => show({ ...filters, from: nextFrom, to: nextTo, agent }),
            600,
        );
    }

    // Downloads always match the results on screen, not unsaved filter edits.
    const work = query(filters);
    const period = `${clock.date(filters.from)} – ${clock.date(filters.to)}`;

    return (
        <>
            <Head title="Reports & Analytics" />
            <Panel>
                <div className="hq-report-head">
                    <h2>Reports &amp; Analytics</h2>
                    <p>
                        {managesTeam
                            ? `Filter by agent and dates, then download work records or performance for ${workspace?.branch ?? 'this branch'}.`
                            : 'Your own work. Only you and your managers can see it.'}
                    </p>
                </div>
                <div className="hq-report-filters" aria-busy={busy}>
                    {managesTeam && (
                        <div>
                            <label htmlFor="agent">Report for</label>
                            <select
                                id="agent"
                                value={agent}
                                onChange={(e) => {
                                    setAgent(e.target.value);
                                    show({ ...filters, agent: e.target.value });
                                }}
                            >
                                <option value="">All agents</option>
                                {agents.map((a) => (
                                    <option key={a.id} value={a.id}>
                                        {a.name}
                                        {a.active ? '' : ' (inactive)'}
                                    </option>
                                ))}
                            </select>
                        </div>
                    )}
                    <div>
                        <label htmlFor="from">From</label>
                        <Input
                            id="from"
                            type="date"
                            value={from}
                            max={to || undefined}
                            onChange={(e) => {
                                setFrom(e.target.value);
                                change(e.target.value, to);
                            }}
                        />
                    </div>
                    <div>
                        <label htmlFor="to">To</label>
                        <Input
                            id="to"
                            type="date"
                            min={from || undefined}
                            value={to}
                            onChange={(e) => {
                                setTo(e.target.value);
                                change(from, e.target.value);
                            }}
                        />
                    </div>
                    {busy && <span className="hq-muted">Updating…</span>}
                </div>
                {(errors.agent || errors.from || errors.to) && (
                    <p className="hq-error mt-2" role="alert">
                        {errors.agent || errors.from || errors.to}
                    </p>
                )}
                <div className="hq-report-cards">
                    <article className="hq-report-card is-csv">
                        <FileSpreadsheet aria-hidden="true" />
                        <h3>Work Records CSV</h3>
                        <p>
                            Export customers, agents, activity, status and date.
                        </p>
                        <Button asChild className="hq-report-button">
                            <a href={`/reports/work.csv?${work}`}>
                                Download CSV
                            </a>
                        </Button>
                    </article>
                    <article className="hq-report-card is-performance">
                        <ChartColumn aria-hidden="true" />
                        <h3>Performance Summary</h3>
                        <p>Results per agent for the selected period.</p>
                        <Button asChild className="hq-report-button">
                            <a href={`/reports/performance.csv?${work}`}>
                                Export Performance
                            </a>
                        </Button>
                    </article>
                    <article className="hq-report-card is-pdf">
                        <FileText aria-hidden="true" />
                        <h3>PDF Report</h3>
                        <p>
                            Printable report for {period}: agent performance and
                            work records.
                        </p>
                        <Button asChild className="hq-report-button">
                            <a href={`/reports/work.pdf?${work}`}>
                                Download PDF
                            </a>
                        </Button>
                    </article>
                </div>
            </Panel>

            <KpiCardGrid
                metrics={[
                    {
                        label: 'Customers worked on',
                        value: totals.customers,
                        description: 'Added, updated or followed up',
                    },
                    {
                        label: 'Interested',
                        value: totals.results.interested ?? 0,
                        description: 'Latest result in this period',
                    },
                    {
                        label: 'Follow Up / Call Back',
                        value:
                            (totals.results.follow_up ?? 0) +
                            (totals.results.callback ?? 0),
                        description: 'Latest result in this period',
                    },
                    {
                        label: 'Closed',
                        value: totals.results.closed ?? 0,
                        description: 'Latest result in this period',
                    },
                ]}
            />

            <Panel title={managesTeam ? 'Agent Performance' : 'My Performance'}>
                <div
                    className="hq-table-wrap"
                    role="region"
                    aria-label="Agent performance"
                    tabIndex={0}
                >
                    <table className="hq-table hq-report-table">
                        <thead>
                            <tr>
                                <th scope="col">Agent</th>
                                <th scope="col">Customers</th>
                                {Object.entries(outcomes).map(
                                    ([key, label]) => (
                                        <th key={key} scope="col">
                                            {label}
                                        </th>
                                    ),
                                )}
                                <th scope="col">Open follow-ups</th>
                                <th scope="col">Overdue</th>
                            </tr>
                        </thead>
                        <tbody>
                            {performance.map((row) => (
                                <tr key={row.id}>
                                    <td>
                                        <span className="hq-name">
                                            {row.name}
                                        </span>
                                        {!row.active && (
                                            <span className="hq-muted">
                                                Inactive
                                            </span>
                                        )}
                                    </td>
                                    <td>{row.customers}</td>
                                    {Object.keys(outcomes).map((key) => (
                                        <td key={key}>
                                            {row.results[key] ?? 0}
                                        </td>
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
                    Each customer counts once per agent, under the last result
                    that agent set in the period. Follow-ups are as of today.
                    Spreadsheet imports are not counted. Call counts will be
                    available once the phone system is connected.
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
                                        {managesTeam && (
                                            <th scope="col">Agent</th>
                                        )}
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
                                            {managesTeam && (
                                                <td>{row.agent}</td>
                                            )}
                                            <td
                                                className={
                                                    row.deleted
                                                        ? 'hq-muted'
                                                        : 'font-semibold'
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
                                                    : '—'}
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
                        No work recorded for {period}. Adding or updating a
                        customer will show here.
                    </Empty>
                )}
            </Panel>
        </>
    );
}
