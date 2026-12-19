import { Head, Link, usePage } from "@inertiajs/react";
import { Headset, Bell, ArrowRight, ContactRound } from "lucide-react";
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
}) {
    const pipeline = Object.entries(outcomeLabels).map(([key, label]) => ({
        key,
        label,
        total: outcomes[key] ?? 0,
    }));
    const pipelineTotal = pipeline.reduce((sum, item) => sum + item.total, 0);
    const role = usePage<{ auth: { portalRole?: string } }>().props.auth.portalRole;
    const stats: [string, number | string, string][] = [
        ["Total Customers", metrics.customers, "Company records in this branch"],
        ["Closed Leads", metrics.closed, "Current lead outcome"],
        ["Branch Members", metrics.agents, "Active branch memberships"],
        ["Follow-up Tasks", metrics.follow_up, "Open or in progress"],
    ];
    stats.push(
        ["Total Calls", "Not connected", "Telephony provider is not configured"],
        ["Successful Calls", "Not connected", "No simulated call counts"],
    );
    if (role === "admin")
        stats.push(
            ["Total Agents", metrics.total_agents, "Agents in this branch"],
            ["Active Agents", metrics.active_agents, "Active agent accounts"],
            ["Available Slots", metrics.available_slots, "Purchased user capacity remaining"],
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
            <div className="hq-dashboard-middle">
                <Panel className="hq-banner interactive-card">
                    <div className="hq-banner-signal" aria-hidden="true">
                        <i />
                        <i />
                        <i />
                        <Headset />
                    </div>
                    <span className="hq-badge">SMART CALLING & CRM</span>
                    <h2>Make every customer conversation count.</h2>
                    <p>
                        Open customer profiles, review their latest outcome and prepare your next
                        action from one connected workspace.
                    </p>
                    <Button asChild className="hq-gold-button">
                        <Link href="/auto-dialing">
                            <Headset size={18} />
                            Open Calling Workspace
                            <ArrowRight size={15} />
                        </Link>
                    </Button>
                    <p>Telephony connection pending. Calls cannot be placed yet.</p>
                </Panel>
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
                        {callQueue.ready === 1 ? "customer is" : "customers are"} ready to call
                        (New, No Answer, Call Back or Follow Up, excluding Do Not Call). Call
                        progress appears here once the dialer is connected.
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
                                        {task.lead.customer?.display_name ?? "Archived customer"}
                                    </td>
                                    <td>{task.title}</td>
                                    <td>{task.due_on}</td>
                                    <td>
                                        <span className="hq-badge">
                                            {task.status === "in_progress" ? "In Progress" : "Open"}
                                        </span>
                                    </td>
                                    <td>
                                        <Button asChild size="sm" variant="outline">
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
