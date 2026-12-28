import { Link } from "@inertiajs/react";
import { Bell, ContactRound, PhoneCall, type LucideIcon } from "lucide-react";
import type { ReactNode } from "react";
import "../../css/dashboard.css";
import { Button } from "@/components/ui/button";
import { Empty, Panel } from "@/components/workspace";
import type { TaskRecord } from "@/pages/shared/catalogue-template";

/* Building blocks shared by the Admin and Agent dashboards (pages/admin/dashboard.tsx, pages/agent/dashboard.tsx). */

export const today = () => new Date().toISOString().slice(0, 10);

function greeting() {
    const hour = new Date().getHours();
    return hour < 12 ? "Good morning" : hour < 18 ? "Good afternoon" : "Good evening";
}

/** "Good afternoon, Aisyah" with today's date, a line of context and quick actions. */
export function DashboardWelcome({ name, subtitle, actions }: { name: string; subtitle: string; actions: ReactNode }) {
    return (
        <section className="db-welcome">
            <div>
                <h2>
                    {greeting()}, {name.split(" ")[0]}
                </h2>
                <p>
                    {new Date().toLocaleDateString([], { weekday: "long", day: "numeric", month: "long", year: "numeric" })}
                    {" · "}
                    {subtitle}
                </p>
            </div>
            <div className="db-actions">{actions}</div>
        </section>
    );
}

export type Kpi = { label: string; value: ReactNode; note: string; Icon: LucideIcon; href?: string };

/** The four key figures; a figure with a page of its own links to it. */
export function DashboardKpis({ kpis }: { kpis: Kpi[] }) {
    return (
        <div className="db-kpis">
            {kpis.map(({ label, value, note, Icon, href }) => {
                const body = (
                    <>
                        <span className="db-kpi-icon" aria-hidden="true">
                            <Icon size={18} />
                        </span>
                        <span className="db-kpi-label">{label}</span>
                        <b className="db-kpi-value">{value}</b>
                        <span className="db-kpi-note">{note}</span>
                    </>
                );
                return href ? (
                    <Link key={label} href={href} className="db-kpi">
                        {body}
                    </Link>
                ) : (
                    <div key={label} className="db-kpi">
                        {body}
                    </div>
                );
            })}
        </div>
    );
}

/** Leads by status: one bar per status in a single hue, with count and share. */
export function LeadPipeline({
    title = "Lead pipeline",
    outcomes,
    outcomeLabels,
}: {
    title?: string;
    outcomes: Record<string, number>;
    outcomeLabels: Record<string, string>;
}) {
    const pipeline = Object.entries(outcomeLabels).map(([key, label]) => ({ key, label, total: outcomes[key] ?? 0 }));
    const total = pipeline.reduce((sum, item) => sum + item.total, 0);
    const largest = Math.max(1, ...pipeline.map((item) => item.total));
    return (
        <Panel
            title={title}
            action={
                <span className="db-muted">
                    <b>{total}</b> lead{total === 1 ? "" : "s"}
                </span>
            }
        >
            <ul className="db-bars" aria-label="Leads by status">
                {pipeline.map((item) => {
                    const share = total ? Math.round((item.total / total) * 100) : 0;
                    return (
                        <li key={item.key} title={`${item.label}: ${item.total} (${share}%)`}>
                            <span className="db-bar-label">{item.label}</span>
                            <span className="db-bar-track" aria-hidden="true">
                                {item.total > 0 && (
                                    <span className="db-bar-fill" style={{ width: `${(item.total / largest) * 100}%` }} />
                                )}
                            </span>
                            <b className="db-bar-value">{item.total}</b>
                            <span className="db-bar-share">{share}%</span>
                        </li>
                    );
                })}
            </ul>
        </Panel>
    );
}

export type CallQueueInfo = { ready: number; connected: boolean };

/** How many customers can be called now, and whether the phone line is connected. */
export function CallQueueCard({ queue, action }: { queue: CallQueueInfo; action?: ReactNode }) {
    return (
        <Panel title="Call queue" action={action}>
            <div className="db-queue">
                <b>{queue.ready}</b>
                <span>
                    customer{queue.ready === 1 ? "" : "s"} ready to call
                    <small>New, No Answer, Call Back or Follow Up · Do Not Call excluded</small>
                </span>
            </div>
            <p className="db-telephony" data-connected={queue.connected}>
                <i aria-hidden="true" />
                {queue.connected ? "Phone line connected" : "Phone line not connected yet: call counts appear here once it is."}
            </p>
        </Panel>
    );
}

/** Open follow-up tasks with a link to each customer. */
export function ActivityReminders({ reminders, title = "Customer Activity Reminders" }: { reminders: TaskRecord[]; title?: string }) {
    return (
        <Panel
            title={title}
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
    );
}

export function StartCallingButton() {
    return (
        <Button asChild className="hq-gold-button">
            <Link href="/auto-dialing">
                <PhoneCall size={16} /> Start calling
            </Link>
        </Button>
    );
}
