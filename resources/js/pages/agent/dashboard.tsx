import { Head, Link, router, usePage } from "@inertiajs/react";
import { BarChart3, Bell, BellRing, Check, ContactRound, MessageCircle, Phone, PhoneCall } from "lucide-react";
import "../../../css/agent-dashboard.css";
import { DashboardWelcome, today, type CallQueueInfo } from "@/components/dashboard-parts";
import { Button } from "@/components/ui/button";
import { Panel, Empty } from "@/components/workspace";
import type { TaskRecord } from "@/pages/shared/catalogue-template";

type ManagerReminder = {
    id: string;
    topic: string;
    message: string;
    due_on: string | null;
    sender: string | null;
};

/** A follow-up task with the customer's contact details, for the Call Now and WhatsApp buttons. */
type AgentTask = Omit<TaskRecord, "lead"> & {
    lead: { customer: { display_name: string; phone: string; do_not_call: boolean } | null };
};

/** Agent dashboard: key figures, a shortcut into auto dialing, status summary, Admin reminders and follow-ups. */
export default function AgentDashboard({
    metrics,
    outcomes,
    reminders,
    outcomeLabels,
    callQueue,
    managerReminders,
}: {
    metrics: { customers: number; follow_up: number; completed_follow_up: number };
    outcomes: Record<string, number>;
    reminders: AgentTask[];
    outcomeLabels: Record<string, string>;
    callQueue: CallQueueInfo;
    managerReminders: ManagerReminder[];
}) {
    const user = usePage<{ auth: { user: { name: string } } }>().props.auth.user;
    const closed = outcomes.closed ?? 0;
    return (
        <>
            <Head title="Dashboard" />
            <DashboardWelcome
                name={user.name}
                subtitle="Smart calling and customer follow-up."
                actions={
                    <>
                        <span className="adb-line" data-connected={callQueue.connected}>
                            <i aria-hidden="true" />
                            Phone line: {callQueue.connected ? "Available" : "Not connected"}
                        </span>
                        <Button asChild variant="outline">
                            <Link href="/customers">
                                <ContactRound size={16} /> My customers
                            </Link>
                        </Button>
                    </>
                }
            />

            <div className="adb-kpis">
                <Stat label="Total leads" value={metrics.customers} note="Assigned to you" href="/customers" />
                <Stat label="Leads closed" value={closed} note="Status closed" accent />
                <Stat label="Ready to call" value={callQueue.ready} note="In your call queue" accent href="/auto-dialing" />
                <Stat label="Follow-up" value={metrics.follow_up} note="Needs follow-up action" accent strong />
            </div>

            <div className="adb-row">
                <AutoDialHero ready={callQueue.ready} />
                <StatusSummary outcomes={outcomes} outcomeLabels={outcomeLabels} />
            </div>

            <AgentReminders reminders={managerReminders} />
            <CustomerReminders reminders={reminders} />
        </>
    );
}

function Stat({
    label,
    value,
    note,
    href,
    accent = false,
    strong = false,
}: {
    label: string;
    value: number;
    note: string;
    href?: string;
    accent?: boolean;
    strong?: boolean;
}) {
    const body = (
        <>
            <span className="adb-kpi-label">{label}</span>
            <b className="adb-kpi-value" data-accent={accent}>
                {value}
            </b>
            <span className="adb-kpi-note" data-accent={strong}>
                {note}
            </span>
        </>
    );
    return href ? (
        <Link href={href} className="adb-kpi">
            {body}
        </Link>
    ) : (
        <div className="adb-kpi">{body}</div>
    );
}

/** The large call-to-action into the auto dialer. */
function AutoDialHero({ ready }: { ready: number }) {
    return (
        <section className="adb-hero">
            <span className="adb-hero-badge">
                <i aria-hidden="true" /> Auto dialing mode
            </span>
            <h2>Start automatic calling</h2>
            <p>
                Run auto dialing with an adjustable ring time (30 seconds by default), see the customer's details on screen
                throughout, and send a WhatsApp follow-up straight after.
            </p>
            <div className="adb-hero-foot">
                <Link href="/auto-dialing" className="adb-hero-button">
                    <PhoneCall size={18} /> Open auto dialing now →
                </Link>
                <span>
                    {ready} customer{ready === 1 ? "" : "s"} ready in your queue
                </span>
            </div>
        </section>
    );
}

/** The agent's leads by status, with a link to the full report. */
function StatusSummary({
    outcomes,
    outcomeLabels,
}: {
    outcomes: Record<string, number>;
    outcomeLabels: Record<string, string>;
}) {
    const rows = Object.entries(outcomeLabels).filter(([key]) => key !== "new" && key !== "not_interested");
    return (
        <section className="adb-summary">
            <header>
                <h2>Status summary</h2>
                <BarChart3 size={18} className="hq-brand-text" aria-hidden="true" />
            </header>
            <ul>
                {rows.map(([key, label]) => (
                    <li key={key}>
                        <span>{label}</span>
                        <b data-closed={key === "closed"}>{outcomes[key] ?? 0}</b>
                    </li>
                ))}
            </ul>
            <Link href="/reports" className="adb-summary-link">
                View full report →
            </Link>
        </section>
    );
}

/** Agent: reminders from their Admin, to mark done once handled. */
function AgentReminders({ reminders }: { reminders: ManagerReminder[] }) {
    return (
        <Panel title="Reminders from your Admin" action={<BellRing size={17} className="hq-brand-text" />}>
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
                                            <span className={late ? "text-(--error-text)" : ""}>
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
                                        router.post(`/dashboard/reminders/${n.id}/done`, {}, { preserveScroll: true })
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

/** Open follow-up tasks with quick Call Now and WhatsApp buttons. */
function CustomerReminders({ reminders }: { reminders: AgentTask[] }) {
    return (
        <Panel
            title="Customer Activity Reminders"
            action={<Bell size={17} className="hq-brand-text" />}
            className="adb-tasks"
        >
            <div className="hq-table-wrap">
                <table className="hq-table">
                    <thead>
                        <tr>
                            <th>Customer</th>
                            <th>Status</th>
                            <th>Reminder note</th>
                            <th>Date</th>
                            <th>Action</th>
                        </tr>
                    </thead>
                    <tbody>
                        {reminders.map((task) => {
                            const customer = task.lead.customer;
                            const late = task.due_on < today();
                            return (
                                <tr key={task.id}>
                                    <td className="font-semibold">{customer?.display_name ?? "Archived customer"}</td>
                                    <td>
                                        <span className="hq-badge">{task.title}</span>
                                    </td>
                                    <td className="adb-note">{task.description || "—"}</td>
                                    <td className={late ? "text-(--error-text)" : ""}>{formatDate(task.due_on)}</td>
                                    <td>
                                        {!customer ? (
                                            <span className="hq-muted text-xs">Customer archived</span>
                                        ) : customer.do_not_call ? (
                                            <span className="hq-muted text-xs">Calls &amp; messages blocked</span>
                                        ) : (
                                            <div className="hq-actions hq-quick-actions">
                                                <a className="hq-quick-action" href={`tel:${customer.phone}`}>
                                                    <Phone size={13} /> Call Now
                                                </a>
                                                <a
                                                    className="hq-quick-action"
                                                    href={`https://wa.me/${customer.phone.replace(/\D/g, "")}`}
                                                    target="_blank"
                                                    rel="noopener noreferrer"
                                                >
                                                    <MessageCircle size={13} /> WhatsApp
                                                </a>
                                            </div>
                                        )}
                                    </td>
                                </tr>
                            );
                        })}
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

function formatDate(date: string) {
    const parsed = new Date(`${date}T00:00:00`);
    return Number.isNaN(parsed.getTime())
        ? date
        : parsed.toLocaleDateString([], { day: "numeric", month: "short", year: "numeric" });
}
