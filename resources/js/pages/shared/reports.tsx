import { Head, Link, router, usePage } from "@inertiajs/react";
import {
    ArrowDown,
    ArrowRight,
    ArrowUp,
    CalendarDays,
    ChevronDown,
    CircleCheck,
    Download,
    FileSpreadsheet,
    FileText,
    Minus,
    PhoneOff,
    SlidersHorizontal,
    Table2,
    TrendingUp,
} from "lucide-react";
import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { FilterSummary } from "@/components/filter-bar";
import { KpiCardGrid } from "@/components/kpi-card";
import { ReportTrendChart, trendLabel, type TrendPoint } from "@/components/report-trend-chart";
import { Button } from "@/components/ui/button";
import {
    DropdownMenu,
    DropdownMenuContent,
    DropdownMenuItem,
    DropdownMenuLabel,
    DropdownMenuSeparator,
    DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Empty, Pagination, Panel, type Paginated } from "@/components/workspace";
import { useWorkspaceClock } from "@/hooks/use-workspace-clock";
import "../../../css/reports.css";

type Counts = {
    customers: number;
    results: Record<string, number>;
    open: number;
    overdue: number;
    due_today: number;
};
type AgentRow = Counts & { id: number; name: string; active: boolean };
type Summary = {
    worked: number;
    contacted: number;
    positive: number;
    closed: number;
    contact_rate: number | null;
    conversion_rate: number | null;
};
type Overdue = {
    id: string;
    title: string;
    customer: string;
    assignee: string;
    due_on: string;
    days: number;
};
type WorkRecord = {
    id: string;
    at: string;
    customer: string;
    deleted: boolean;
    agent: string;
    activity: string;
    from: string | null;
    to: string | null;
};
type Filters = { from: string; to: string; agent?: string | number | null; group?: string | null };

/** Results that mean the customer was reached, and those that show interest. Same as WorkReport. */
const CONTACTED = ["callback", "follow_up", "interested", "change_package", "not_interested", "closed"];
const POSITIVE = ["interested", "change_package", "closed"];

function query(filters: Filters) {
    return new URLSearchParams(
        Object.entries(filters)
            .filter(([, value]) => value !== "" && value != null)
            .map(([key, value]) => [key, String(value)]),
    ).toString();
}

/** Calendar arithmetic on YYYY-MM-DD strings, free of local time zone shifts. */
function shift(date: string, days: number) {
    const d = new Date(`${date}T00:00:00Z`);
    d.setUTCDate(d.getUTCDate() + days);
    return d.toISOString().slice(0, 10);
}
function todayIn(timezone: string) {
    return new Intl.DateTimeFormat("en-CA", { timeZone: timezone }).format(new Date());
}
function presets(today: string): Record<string, { label: string; from: string; to: string }> {
    const monthStart = `${today.slice(0, 8)}01`;
    const lastMonthEnd = shift(monthStart, -1);
    return {
        today: { label: "Today", from: today, to: today },
        "7d": { label: "Last 7 days", from: shift(today, -6), to: today },
        "30d": { label: "Last 30 days", from: shift(today, -29), to: today },
        month: { label: "This month", from: monthStart, to: today },
        last_month: { label: "Last month", from: `${lastMonthEnd.slice(0, 8)}01`, to: lastMonthEnd },
    };
}

const percent = (value: number | null) => (value === null ? "—" : `${value.toLocaleString()}%`);
const share = (part: number, whole: number) => (whole > 0 ? Math.round((part / whole) * 1000) / 10 : null);

/** Change from the previous period, with an arrow and words so it never relies on color. */
function Delta({ now, before, unit = "", period }: { now: number | null; before: number | null; unit?: string; period: string }) {
    if (now === null || before === null) return <span className="hq-delta">No comparison for {period}</span>;
    const diff = Math.round((now - before) * 10) / 10;
    const Icon = diff > 0 ? ArrowUp : diff < 0 ? ArrowDown : Minus;
    const tone = diff > 0 ? "up" : diff < 0 ? "down" : "flat";
    return (
        <span className="hq-delta" data-tone={tone}>
            <Icon size={12} aria-hidden="true" />
            {diff === 0 ? "No change" : `${diff > 0 ? "+" : ""}${diff.toLocaleString()}${unit}`}
            <span className="hq-muted"> vs {period}</span>
        </span>
    );
}

/** One horizontal bar per row, scaled to the largest value, with the count at the bar's end. */
function BarList({ rows, max, label }: { rows: { key: string; label: string; value: number; note?: string }[]; max: number; label: string }) {
    return (
        <ul className="hq-bar-list" aria-label={label}>
            {rows.map((row) => (
                <li key={row.key}>
                    <span className="hq-bar-label">
                        {row.label}
                        {row.note && <small>{row.note}</small>}
                    </span>
                    <span className="hq-bar-track">
                        <span
                            className="hq-bar-fill"
                            style={{ width: max > 0 && row.value > 0 ? `max(4px, ${(row.value / max) * 100}%)` : 0 }}
                        />
                        <span className="hq-bar-value">{row.value.toLocaleString()}</span>
                    </span>
                </li>
            ))}
        </ul>
    );
}

type SortKey = "name" | "customers" | "contacted" | "contact" | "positive" | "closed" | "conversion" | "due_today";

function leaderboardRow(row: AgentRow) {
    const sum = (keys: string[]) => keys.reduce((total, key) => total + (row.results[key] ?? 0), 0);
    const contacted = sum(CONTACTED);
    const closed = row.results.closed ?? 0;
    return {
        ...row,
        contacted,
        positive: sum(POSITIVE),
        closed,
        contact: share(contacted, row.customers),
        conversion: share(closed, contacted),
    };
}

/** Admins compare agents here; selecting a name filters the whole report to that agent. */
function Leaderboard({ rows, onAgent }: { rows: AgentRow[]; onAgent: (id: number) => void }) {
    const [sort, setSort] = useState<{ key: SortKey; desc: boolean }>({ key: "closed", desc: true });
    const sorted = useMemo(() => {
        const list = rows.map(leaderboardRow);
        return list.sort((a, b) => {
            const av = a[sort.key] ?? -1;
            const bv = b[sort.key] ?? -1;
            const order = typeof av === "string" ? av.localeCompare(String(bv)) : Number(av) - Number(bv);
            return (sort.desc ? -order : order) || a.name.localeCompare(b.name);
        });
    }, [rows, sort]);
    const columns: [SortKey, string][] = [
        ["name", "Agent"],
        ["customers", "Worked"],
        ["contacted", "Contacted"],
        ["contact", "Contact rate"],
        ["positive", "Interested+"],
        ["closed", "Closed"],
        ["conversion", "Conversion"],
        ["due_today", "Due today"],
    ];
    return (
        <div className="hq-table-wrap" role="region" aria-label="Agent leaderboard" tabIndex={0}>
            <table className="hq-table hq-report-table">
                <thead>
                    <tr>
                        {columns.map(([key, label]) => (
                            <th
                                key={key}
                                scope="col"
                                aria-sort={sort.key === key ? (sort.desc ? "descending" : "ascending") : "none"}
                            >
                                <button
                                    type="button"
                                    className="hq-sort-button"
                                    onClick={() =>
                                        setSort((s) => ({ key, desc: s.key === key ? !s.desc : key !== "name" }))
                                    }
                                >
                                    {label}
                                    {sort.key === key &&
                                        (sort.desc ? <ArrowDown size={11} aria-hidden="true" /> : <ArrowUp size={11} aria-hidden="true" />)}
                                </button>
                            </th>
                        ))}
                    </tr>
                </thead>
                <tbody>
                    {sorted.map((row) => (
                        <tr key={row.id}>
                            <td>
                                <button
                                    type="button"
                                    className="hq-link-button font-semibold"
                                    onClick={() => onAgent(row.id)}
                                    title={`Show the report for ${row.name}`}
                                >
                                    {row.name}
                                </button>
                                {!row.active && <span className="hq-muted"> (former)</span>}
                            </td>
                            <td>{row.customers}</td>
                            <td>{row.contacted}</td>
                            <td>{percent(row.contact)}</td>
                            <td>{row.positive}</td>
                            <td className="font-semibold">{row.closed}</td>
                            <td>{percent(row.conversion)}</td>
                            <td>{row.due_today}</td>
                        </tr>
                    ))}
                </tbody>
            </table>
        </div>
    );
}

export default function Reports({
    filters,
    isAdmin = false,
    team = false,
    outcomes,
    performance,
    totals,
    summary,
    previous,
    trend,
    overdue = [],
    records,
    agentOptions = [],
    groupOptions = [],
}: {
    filters: Filters;
    isAdmin?: boolean;
    /** The report covers the whole team, so rows name their agent. */
    team?: boolean;
    agentOptions?: { id: number; name: string; active?: boolean }[];
    groupOptions?: { id: string; name: string }[];
    outcomes: Record<string, string>;
    performance: AgentRow[];
    totals: Counts;
    summary: Summary;
    previous: Summary & { period: { from: string; to: string } };
    trend: { unit: "day" | "month"; points: TrendPoint[] };
    /** Agents only. */
    overdue?: Overdue[];
    records: Paginated<WorkRecord>;
}) {
    const { errors, workspace } = usePage<{
        errors: Record<string, string>;
        workspace?: { regional?: { timezone?: string } };
    }>().props;
    const clock = useWorkspaceClock();
    const [from, setFrom] = useState(filters.from);
    const [to, setTo] = useState(filters.to);
    const [busy, setBusy] = useState(false);
    const [table, setTable] = useState(false);
    const agent = String(filters.agent ?? "");
    const group = filters.group ?? "";
    const today = todayIn(workspace?.regional?.timezone ?? "Asia/Kuala_Lumpur");
    const ranges = presets(today);
    const preset =
        Object.entries(ranges).find(([, r]) => r.from === filters.from && r.to === filters.to)?.[0] ?? "custom";

    useEffect(() => {
        setFrom(filters.from);
        setTo(filters.to);
    }, [filters.from, filters.to]);

    function show(next: Partial<Filters>) {
        setBusy(true);
        router.get(
            "/reports",
            Object.fromEntries(
                Object.entries({ from: filters.from, to: filters.to, group, agent, ...next }).filter(
                    ([, v]) => v !== "" && v != null,
                ),
            ),
            { preserveState: true, preserveScroll: true, onFinish: () => setBusy(false) },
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
    const work = query({ from: filters.from, to: filters.to, group, agent });
    const period = `${clock.date(filters.from)} – ${clock.date(filters.to)}`;
    const before = `previous ${Math.round((Date.parse(filters.to) - Date.parse(filters.from)) / 86400000) + 1} days`;
    const agentName = agentOptions.find((a) => String(a.id) === agent)?.name;
    const groupName = groupOptions.find((g) => g.id === group)?.name;
    const whose = !isAdmin ? "Your" : agentName ? `${agentName}’s` : groupName ? `${groupName}’s` : "Your team’s";
    const hasTrend = trend.points.some((p) => p.worked > 0 || p.closed > 0);
    const outcomeRows = Object.entries(outcomes).map(([key, label]) => ({
        key,
        label,
        value: totals.results[key] ?? 0,
    }));
    const funnel = [
        { key: "worked", label: "Customers worked", value: summary.worked },
        { key: "contacted", label: "Contacted", value: summary.contacted, note: "Reached: any result except New or No Answer" },
        { key: "positive", label: "Interested or better", value: summary.positive, note: "Interested, Change Package or Closed" },
        { key: "closed", label: "Closed", value: summary.closed },
    ].map((row) => ({
        ...row,
        note: [row.note, row.key !== "worked" && summary.worked > 0 ? `${percent(share(row.value, summary.worked))} of worked` : null]
            .filter(Boolean)
            .join(" · "),
    }));

    const exportItems: { href: string; label: string; hint: string; icon: ReactNode }[] = [
        { href: `/reports/work.xlsx?${work}`, label: "Work records (Excel)", hint: "Every activity in the period", icon: <FileSpreadsheet size={15} /> },
        { href: `/reports/work.csv?${work}`, label: "Work records (CSV)", hint: "The same records as plain CSV", icon: <FileSpreadsheet size={15} /> },
        { href: `/reports/performance.csv?${work}`, label: "Performance summary (CSV)", hint: "Results per agent", icon: <TrendingUp size={15} /> },
        { href: `/reports/work.pdf?${work}`, label: "PDF report", hint: "Printable results and records", icon: <FileText size={15} /> },
    ];

    return (
        <>
            <Head title="Reports & Analytics" />
            <Panel className="hq-report-header">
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
                    <select
                        aria-label="Date range"
                        value={preset}
                        onChange={(e) => {
                            const range = ranges[e.target.value];
                            if (range) show({ from: range.from, to: range.to });
                        }}
                    >
                        {Object.entries(ranges).map(([key, r]) => (
                            <option key={key} value={key}>
                                {r.label}
                            </option>
                        ))}
                        <option value="custom" disabled={preset !== "custom"}>
                            Custom dates
                        </option>
                    </select>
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
                    {isAdmin && (
                        <select
                            aria-label="Filter by group"
                            value={group}
                            data-active={group !== ""}
                            disabled={groupOptions.length === 0}
                            // The chosen agent may not be in the new group.
                            onChange={(e) => show({ group: e.target.value, agent: "" })}
                        >
                            <option value="">{groupOptions.length > 0 ? "All groups" : "No groups"}</option>
                            {groupOptions.map((g) => (
                                <option key={g.id} value={g.id}>
                                    {g.name}
                                </option>
                            ))}
                        </select>
                    )}
                    {isAdmin && (agentOptions.length > 0 || group !== "") && (
                        <select
                            aria-label="Filter by agent"
                            value={agent}
                            data-active={agent !== ""}
                            onChange={(e) => show({ agent: e.target.value })}
                        >
                            <option value="">All agents</option>
                            {agentOptions.map((a) => (
                                <option key={a.id} value={a.id}>
                                    {a.name}
                                    {a.active === false ? " (former)" : ""}
                                </option>
                            ))}
                        </select>
                    )}
                    <DropdownMenu>
                        <DropdownMenuTrigger asChild>
                            <Button className="hq-gold-button hq-report-export">
                                <Download size={14} />
                                Export
                                <ChevronDown size={13} />
                            </Button>
                        </DropdownMenuTrigger>
                        <DropdownMenuContent align="end" className="hq-view-menu w-64">
                            <DropdownMenuLabel>Export {period}</DropdownMenuLabel>
                            <DropdownMenuSeparator />
                            {exportItems.map((item) => (
                                <DropdownMenuItem key={item.href} asChild>
                                    <a href={item.href}>
                                        {item.icon}
                                        <span className="grid">
                                            <span>{item.label}</span>
                                            <small className="hq-muted">{item.hint}</small>
                                        </span>
                                    </a>
                                </DropdownMenuItem>
                            ))}
                        </DropdownMenuContent>
                    </DropdownMenu>
                </div>
                <FilterSummary
                    chips={[
                        ...(group
                            ? [
                                  {
                                      label: `Group: ${groupName ?? "Selected group"}`,
                                      onRemove: () => show({ group: "" }),
                                  },
                              ]
                            : []),
                        ...(agent
                            ? [
                                  {
                                      label: `Agent: ${agentName ?? "Selected agent"}`,
                                      onRemove: () => show({ agent: "" }),
                                  },
                              ]
                            : []),
                    ]}
                    onClear={() => show({ group: "", agent: "" })}
                >
                    {busy ? (
                        "Updating…"
                    ) : (
                        <>
                            Showing <strong>{period}</strong>
                        </>
                    )}
                </FilterSummary>
                {(errors.from || errors.to) && (
                    <p className="hq-error mt-2" role="alert">
                        {errors.from || errors.to}
                    </p>
                )}
                <p className="hq-call-note">
                    <PhoneOff size={14} aria-hidden="true" />
                    <span>
                        Call metrics (calls made, connected calls, talk time) appear here once the phone system
                        is connected. Until then, these numbers come from the results agents set on customers.
                    </span>
                </p>
            </Panel>

            {!isAdmin && (
                <KpiCardGrid
                    className="hq-report-stats"
                    metrics={[
                        {
                            label: "Customers worked",
                            value: summary.worked.toLocaleString(),
                            delta: <Delta now={summary.worked} before={previous.worked} period={before} />,
                            description: "Added, updated or followed up",
                        },
                        {
                            label: "Contact rate",
                            value: percent(summary.contact_rate),
                            delta: (
                                <Delta now={summary.contact_rate} before={previous.contact_rate} unit=" pts" period={before} />
                            ),
                            description: `${summary.contacted.toLocaleString()} reached (not New or No Answer)`,
                        },
                        {
                            label: "Interested or better",
                            value: summary.positive.toLocaleString(),
                            delta: <Delta now={summary.positive} before={previous.positive} period={before} />,
                            description: "Interested, Change Package or Closed",
                        },
                        {
                            label: "Closed",
                            value: summary.closed.toLocaleString(),
                            delta: <Delta now={summary.closed} before={previous.closed} period={before} />,
                            description: `Conversion ${percent(summary.conversion_rate)} of contacted`,
                        },
                        {
                            label: "Follow-ups due today",
                            value: totals.due_today.toLocaleString(),
                            description: `${totals.open.toLocaleString()} open in total, as of today`,
                        },
                        {
                            label: "Overdue follow-ups",
                            value: totals.overdue.toLocaleString(),
                            description: totals.overdue > 0 ? "Past their due date: call these first" : "Nothing is overdue",
                        },
                    ]}
                />
            )}
            <details className="hq-report-rules">
                <summary>How these numbers are counted</summary>
                <p>
                    Each customer counts once per agent, under the last result set in the period. Contacted means
                    any result except New or No Answer. Conversion is Closed divided by Contacted.{" "}
                    {!isAdmin && (
                        <>
                            Changes compare with the {before} before this period ({clock.date(previous.period.from)} –{" "}
                            {clock.date(previous.period.to)}).{" "}
                        </>
                    )}
                    Follow-ups are as of today, whatever the period. Spreadsheet imports are not counted.
                </p>
            </details>

            <div className="hq-report-grid">
                <Panel title="Results funnel">
                    {summary.worked > 0 ? (
                        <BarList rows={funnel} max={summary.worked} label="Results funnel" />
                    ) : (
                        <Empty>No customers were worked on in {period}.</Empty>
                    )}
                </Panel>
                <Panel title="Results breakdown">
                    {outcomeRows.some((r) => r.value > 0) ? (
                        <BarList
                            rows={outcomeRows}
                            max={Math.max(...outcomeRows.map((r) => r.value))}
                            label="Customers by last result"
                        />
                    ) : (
                        <Empty>No results were set in {period}.</Empty>
                    )}
                </Panel>
            </div>

            <Panel
                title={`${whose} activity over time`}
                action={
                    hasTrend && (
                        <Button
                            variant="outline"
                            size="sm"
                            className="hq-toolbar-button"
                            aria-pressed={table}
                            onClick={() => setTable((v) => !v)}
                        >
                            {table ? <TrendingUp size={14} /> : <Table2 size={14} />}
                            {table ? "Show chart" : "Show table"}
                        </Button>
                    )
                }
            >
                {!hasTrend ? (
                    <Empty>No activity in {period}.</Empty>
                ) : table ? (
                    <div className="hq-table-wrap hq-trend-table" role="region" aria-label="Activity by date" tabIndex={0}>
                        <table className="hq-table">
                            <thead>
                                <tr>
                                    <th scope="col">{trend.unit === "month" ? "Month" : "Date"}</th>
                                    <th scope="col">Customers worked</th>
                                    <th scope="col">Closed</th>
                                </tr>
                            </thead>
                            <tbody>
                                {trend.points.map((p) => (
                                    <tr key={p.date}>
                                        <td>{trendLabel(p.date, trend.unit, true)}</td>
                                        <td>{p.worked}</td>
                                        <td>{p.closed}</td>
                                    </tr>
                                ))}
                            </tbody>
                        </table>
                    </div>
                ) : (
                    <ReportTrendChart points={trend.points} unit={trend.unit} />
                )}
            </Panel>

            {isAdmin ? (
                <Panel title="Agent leaderboard">
                    {performance.length > 0 ? (
                        <Leaderboard rows={performance} onAgent={(id) => show({ agent: String(id) })} />
                    ) : (
                        <Empty>No agents have work in {period}.</Empty>
                    )}
                </Panel>
            ) : (
                <Panel
                    title="Overdue follow-ups"
                    className="hq-overdue-panel"
                    action={
                        <Link href="/tasks" className="hq-panel-link">
                            View all
                            <ArrowRight size={13} aria-hidden="true" />
                        </Link>
                    }
                >
                    <dl className="hq-overdue-summary">
                        <div data-tone={totals.overdue > 0 ? "late" : undefined}>
                            <dt>Overdue</dt>
                            <dd>{totals.overdue.toLocaleString()}</dd>
                        </div>
                        <div>
                            <dt>Due today</dt>
                            <dd>{totals.due_today.toLocaleString()}</dd>
                        </div>
                        <div>
                            <dt>Open</dt>
                            <dd>{totals.open.toLocaleString()}</dd>
                        </div>
                    </dl>
                    {overdue.length > 0 ? (
                        <ol className="hq-overdue-list" aria-label="Most overdue first">
                            {overdue.map((task) => (
                                <li key={task.id} data-severity={task.days >= 7 ? "high" : "normal"}>
                                    <span className="hq-overdue-days" aria-label={`${task.days} days late`}>
                                        <strong>{task.days}</strong>
                                        <small>{task.days === 1 ? "day" : "days"}</small>
                                    </span>
                                    <div className="hq-overdue-copy">
                                        <strong title={task.customer}>{task.customer}</strong>
                                        <small title={task.title}>{task.title}</small>
                                        <small className="hq-overdue-meta">
                                            <CalendarDays size={11} aria-hidden="true" />
                                            Due {clock.date(task.due_on)}
                                        </small>
                                    </div>
                                </li>
                            ))}
                        </ol>
                    ) : (
                        <p className="hq-overdue-clear">
                            <CircleCheck size={18} aria-hidden="true" />
                            <span>
                                <strong>All caught up</strong>
                                <small>Follow-ups past their due date will show here.</small>
                            </span>
                        </p>
                    )}
                    {totals.overdue > overdue.length && (
                        <Link href="/tasks" className="hq-overdue-more">
                            {(totals.overdue - overdue.length).toLocaleString()} more overdue
                            <ArrowRight size={12} aria-hidden="true" />
                        </Link>
                    )}
                </Panel>
            )}

            <Panel title="Work records">
                {records.data.length > 0 ? (
                    <>
                        <div className="hq-table-wrap" role="region" aria-label="Work records" tabIndex={0}>
                            <table className="hq-table">
                                <thead>
                                    <tr>
                                        <th scope="col">Date</th>
                                        {team && <th scope="col">Agent</th>}
                                        <th scope="col">Customer</th>
                                        <th scope="col">Activity</th>
                                        <th scope="col">Status change</th>
                                    </tr>
                                </thead>
                                <tbody>
                                    {records.data.map((row) => (
                                        <tr key={row.id}>
                                            <td className="whitespace-nowrap">{clock.dateTime(row.at)}</td>
                                            {team && <td>{row.agent}</td>}
                                            <td className={row.deleted ? "hq-muted" : "font-semibold"}>
                                                {row.customer}
                                            </td>
                                            <td>{row.activity}</td>
                                            <td>
                                                {row.to ? (row.from ? `${row.from} → ${row.to}` : row.to) : "—"}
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
