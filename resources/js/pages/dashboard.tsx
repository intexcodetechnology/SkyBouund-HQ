import { Head, Link, router, usePage, usePoll } from "@inertiajs/react";
import { Bell, BellRing, Check, ContactRound } from "lucide-react";
import { useEffect } from "react";
import { Button } from "@/components/ui/button";
import { Panel, Empty } from "@/components/workspace";
import { KpiCardGrid } from "@/components/kpi-card";
import type { TaskRecord } from "@/pages/tasks";
export default function Dashboard({
    metrics,
    outcomes,
    reminders,
    outcomeLabels,
    callQueue,
    managerReminders = [],
    sentReminders = null,
}: {
    metrics: {
        customers: number;
        closed: number;
        agents: number;
        follow_up: number;
        completed_follow_up: number;
        available_slots: number;
        active_agents: number;
        total_agents: number;
    };
    outcomes: Record<string, number>;
    reminders: TaskRecord[];
    outcomeLabels: Record<string, string>;
    callQueue: { ready: number; connected: boolean };
    managerReminders?: {
        id: string;
        topic: string;
        message: string;
        due_on: string | null;
        sender: string | null;
    }[];
    sentReminders?: SentReminder[] | null;
}) {
    const pipeline = Object.entries(outcomeLabels).map(([key, label]) => ({
        key,
        label,
        total: outcomes[key] ?? 0,
    }));
    const pipelineTotal = pipeline.reduce((sum, item) => sum + item.total, 0);
    const role = usePage<{ auth: { portalRole?: string } }>().props.auth
        .portalRole;
    // Admins watch their agents' work arrive live: figures, lead statuses and reminder follow-up.
    const { start, stop } = usePoll(
        15_000,
        { only: ["metrics", "outcomes", "reminders", "sentReminders"] },
        { autoStart: false },
    );
    useEffect(() => {
        if (sentReminders) start();
        else stop();
        return stop;
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [Boolean(sentReminders)]);
    const stats: [string, number | string, string][] = [
        [
            "Total Customers",
            metrics.customers,
            "Company records in this branch",
        ],
        ["Closed Leads", metrics.closed, "Current lead outcome"],
        ["Branch Members", metrics.agents, "Active branch memberships"],
        ["Follow-up Tasks", metrics.follow_up, "Open or in progress"],
    ];
    stats.push(
        [
            "Total Calls",
            "Not connected",
            "Telephony provider is not configured",
        ],
        ["Successful Calls", "Not connected", "No simulated call counts"],
    );
    if (role === "admin")
        stats.push(
            ["Total Agents", metrics.total_agents, "Agents in this branch"],
            ["Active Agents", metrics.active_agents, "Active agent accounts"],
            [
                "Available Slots",
                metrics.available_slots,
                "Purchased user capacity remaining",
            ],
            [
                "Conversion Rate",
                `${metrics.customers ? ((metrics.closed / metrics.customers) * 100).toFixed(1) : "0"}%`,
                "Closed leads divided by customers",
            ],
        );
    else
        stats.push([
            "Completed Follow-ups",
            metrics.completed_follow_up,
            "Completed tasks assigned to you",
        ]);
    return (
        <>
            <Head title="Dashboard" />
            <KpiCardGrid
                metrics={stats.map(([label, value, description]) => ({
                    label,
                    value,
                    description,
                }))}
            />
            <div className="hq-dashboard-pipeline hq-dashboard-status">
                <Panel title="Lead Status Summary">
                    <div className="hq-summary">
                        {Object.entries(outcomeLabels).map(([key, label]) => (
                            <div key={key}>
                                <span>{label}</span>
                                <b>{outcomes[key] ?? 0}</b>
                            </div>
                        ))}
                    </div>
                </Panel>
                {sentReminders ? (
                    <SentReminders reminders={sentReminders} />
                ) : (
                    <AgentReminders reminders={managerReminders} />
                )}
            </div>
            <div className="hq-dashboard-pipeline">
                <Panel title="Lead pipeline">
                    <div
                        className="hq-pipeline-bar"
                        role="img"
                        aria-label={pipeline
                            .map((item) => `${item.label} ${item.total}`)
                            .join(", ")}
                    >
                        {pipeline
                            .filter((item) => item.total > 0)
                            .map((item) => (
                                <span
                                    key={item.key}
                                    className={`hq-outcome-${item.key}`}
                                    style={{
                                        width: `${(item.total / pipelineTotal) * 100}%`,
                                    }}
                                    title={`${item.label}: ${item.total}`}
                                />
                            ))}
                    </div>
                    <ul className="hq-pipeline-legend">
                        {pipeline.map((item) => (
                            <li key={item.key}>
                                <i className={`hq-outcome-${item.key}`} />
                                {item.label} <b>{item.total}</b>
                            </li>
                        ))}
                    </ul>
                </Panel>
                <Panel
                    title="Today's call queue"
                    action={
                        <span className="hq-queue-state">
                            {callQueue.connected ? "Running" : "Not connected"}
                        </span>
                    }
                >
                    <div className="hq-pipeline-bar" aria-hidden="true" />
                    <p className="hq-queue-note">
                        <b>{callQueue.ready}</b>{" "}
                        {callQueue.ready === 1
                            ? "customer is"
                            : "customers are"}{" "}
                        ready to call (New, No Answer, Call Back or Follow Up,
                        excluding Do Not Call). Call progress appears here once
                        the dialer is connected.
                    </p>
                </Panel>
            </div>
            <Panel
                title="Customer Activity Reminders"
                action={<Bell size={17} className="hq-brand-text" />}
            >
                <div className="hq-table-wrap">
                    <table className="hq-table">
                        <thead>
                            <tr>
                                <th>Customer</th>
                                <th>Task</th>
                                <th>Due Date</th>
                                <th>Status</th>
                                <th>Action</th>
                            </tr>
                        </thead>
                        <tbody>
                            {reminders.map((task) => (
                                <tr key={task.id}>
                                    <td className="font-semibold">
                                        {task.lead.customer?.display_name ??
                                            "Archived customer"}
                                    </td>
                                    <td>{task.title}</td>
                                    <td>{task.due_on}</td>
                                    <td>
                                        <span className="hq-badge">
                                            {task.status === "in_progress"
                                                ? "In Progress"
                                                : "Open"}
                                        </span>
                                    </td>
                                    <td>
                                        <Button
                                            asChild
                                            size="sm"
                                            variant="outline"
                                        >
                                            <Link
                                                href={
                                                    task.lead.customer
                                                        ? `/customers?search=${encodeURIComponent(task.lead.customer.display_name)}`
                                                        : "/customers"
                                                }
                                            >
                                                View Customer
                                            </Link>
                                        </Button>
                                    </td>
                                </tr>
                            ))}
                        </tbody>
                    </table>
                </div>
                {reminders.length === 0 && (
                    <Empty>
                        <ContactRound className="mx-auto mb-3" />
                        No outstanding follow-up tasks.
                    </Empty>
                )}
            </Panel>
        </>
    );
}

type SentReminder = {
    id: string;
    agent_id: number;
    agent: string | null;
    topic: string;
    message: string;
    due_on: string | null;
    status: string;
    sender: string | null;
    completed_at: string | null;
};

const today = () => new Date().toISOString().slice(0, 10);

/** Admin: reminders sent to their agents, so they can follow up on the ones still open. */
function SentReminders({ reminders }: { reminders: SentReminder[] }) {
    const open = reminders.filter((n) => n.status === "open");
    const overdue = open.filter((n) => n.due_on && n.due_on < today()).length;
    return (
        <Panel
            title="Reminder Follow-up"
            action={
                <span className="hq-reminder-tally">
                    <b>{open.length}</b> open
                    {overdue > 0 && (
                        <span className="text-[var(--error-text)]">
                            {" "}
                            · <b>{overdue}</b> overdue
                        </span>
                    )}
                </span>
            }
        >
            {reminders.length === 0 ? (
                <Empty>
                    No reminders sent yet. Send one from an agent's page in
                    Agent Management.
                </Empty>
            ) : (
                <ul className="hq-reminder-list">
                    {reminders.map((n) => {
                        const late =
                            n.status === "open" && !!n.due_on && n.due_on < today();
                        return (
                            <li key={n.id} data-done={n.status !== "open"}>
                                <div className="min-w-0">
                                    <p className="hq-reminder-who">
                                        <strong>{n.agent ?? "Removed agent"}</strong>
                                        <span className="hq-badge">{n.topic}</span>
                                    </p>
                                    <p className="hq-reminder-msg" title={n.message}>
                                        {n.message}
                                    </p>
                                    <p className="hq-reminder-meta">
                                        {n.sender && <>From {n.sender}</>}
                                        {n.status === "open" ? (
                                            n.due_on && (
                                                <span
                                                    className={
                                                        late ? "text-[var(--error-text)]" : ""
                                                    }
                                                >
                                                    {" "}
                                                    · {late ? "Overdue since" : "Due"} {n.due_on}
                                                </span>
                                            )
                                        ) : (
                                            n.completed_at && (
                                                <>
                                                    {" "}
                                                    · Done{" "}
                                                    {new Date(n.completed_at).toLocaleDateString()}
                                                </>
                                            )
                                        )}
                                    </p>
                                </div>
                                <span
                                    className="hq-reminder-state"
                                    data-state={
                                        n.status !== "open" ? "done" : late ? "late" : "open"
                                    }
                                >
                                    {n.status !== "open" ? "Done" : late ? "Overdue" : "Open"}
                                </span>
                                <Button asChild size="sm" variant="outline">
                                    <Link href={`/agents/${n.agent_id}`}>Follow up</Link>
                                </Button>
                            </li>
                        );
                    })}
                </ul>
            )}
        </Panel>
    );
}

/** Agent: reminders from their Admin, to mark done once handled. */
function AgentReminders({
    reminders,
}: {
    reminders: {
        id: string;
        topic: string;
        message: string;
        due_on: string | null;
        sender: string | null;
    }[];
}) {
    return (
        <Panel
            title="Reminders from your Admin"
            action={<BellRing size={17} className="hq-brand-text" />}
        >
            {reminders.length === 0 ? (
                <Empty>No reminders right now. You're all caught up.</Empty>
            ) : (
                <ul className="hq-reminder-list">
                    {reminders.map((n) => {
                        const late = !!n.due_on && n.due_on < today();
                        return (
                            <li key={n.id}>
                                <div className="min-w-0">
                                    <p className="hq-reminder-who">
                                        <span className="hq-badge">{n.topic}</span>
                                    </p>
                                    <p className="hq-reminder-msg">{n.message}</p>
                                    <p className="hq-reminder-meta">
                                        {n.sender && <>From {n.sender}</>}
                                        {n.due_on && (
                                            <span
                                                className={
                                                    late ? "text-[var(--error-text)]" : ""
                                                }
                                            >
                                                {" "}
                                                · {late ? "Overdue since" : "Due"} {n.due_on}
                                            </span>
                                        )}
                                    </p>
                                </div>
                                <Button
                                    size="sm"
                                    variant="outline"
                                    onClick={() =>
                                        router.post(
                                            `/dashboard/reminders/${n.id}/done`,
                                            {},
                                            { preserveScroll: true },
                                        )
                                    }
                                >
                                    <Check size={14} /> Mark done
                                </Button>
                            </li>
                        );
                    })}
                </ul>
            )}
        </Panel>
    );
}
