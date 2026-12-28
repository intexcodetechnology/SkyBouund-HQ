import { Head, Link, usePoll } from "@inertiajs/react";
import {
    AlertTriangle,
    ArrowLeft,
    BellPlus,
    CheckCircle2,
    Contact,
    MessageSquareText,
    Package,
    PhoneCall,
} from "lucide-react";
import { useMemo, useState, type ReactNode } from "react";
import AgentRemindDialog, {
    REMINDER_TOPICS,
    type RemindTarget,
} from "@/components/agent-remind-dialog";
import { FilterBar, FilterSearch, FilterSummary } from "@/components/filter-bar";
import { KpiCardGrid } from "@/components/kpi-card";
import { Button } from "@/components/ui/button";
import { Empty, Panel } from "@/components/workspace";

type Profile = {
    id: number;
    name: string;
    email: string;
    agent_code: string;
    account_status: string;
    manager_code: string | null;
    manager_name: string | null;
    group_name: string | null;
    last_login_at: string | null;
};
type CustomerRow = {
    id: string;
    display_name: string;
    phone: string | null;
    status: string;
    outcome: string | null;
    do_not_call: boolean;
    updated_at: string | null;
    can_remind: boolean;
};
type CallingRow = {
    id: string;
    display_name: string;
    phone: string | null;
    outcome: string;
    last_touched: string | null;
    waiting_days: number | null;
    /** The agent's auto-dialer attempts; null when not called yet. */
    attempts: {
        count: number;
        no_answer: number;
        last_result: "answered" | "no_answer" | "skipped" | null;
        last_at: string;
    } | null;
};
type FollowUp = {
    id: string;
    title: string;
    due_on: string | null;
    status: string;
    customer: string | null;
    overdue: boolean;
};
type ProductRow = {
    id: string;
    name: string;
    model_code: string | null;
    category: string | null;
    price: string | null;
    active: boolean;
    action: string;
    at: string;
};
type Activity = { id: string; action: string; entity_type: string; at: string };
type Reminder = {
    id: string;
    topic: string;
    message: string;
    due_on: string | null;
    status: string;
    sender: string | null;
    created_at: string | null;
    completed_at: string | null;
};
type Attention = { topic: string; title: string; detail: string };

const TABS = {
    overview: "Overview",
    customers: "Customer Database",
    calling: "Auto Calling List",
    follow_ups: "Follow-ups",
    template: "Template & Catalogue",
    reminders: "Reminders Sent",
} as const;
type Tab = keyof typeof TABS;

const ACTIVITY: Record<string, string> = {
    "customer.created": "Added a customer",
    "customer.updated": "Updated a customer",
    "customer.deleted": "Deleted a customer",
    "customer.outcome_updated": "Recorded a call outcome",
    "customer.assigned": "Reassigned a customer",
    "customer_import.completed": "Imported customers",
    "customer_import.previewed": "Previewed a customer import",
    "customer_import.cancelled": "Cancelled a customer import",
    "task.created": "Created a follow-up task",
    "task.status_changed": "Updated a follow-up task",
    "product.created": "Added a product",
    "product.updated": "Updated a product",
    "product.deleted": "Deleted a product",
    "product.image_updated": "Changed a product image",
    "product_import.completed": "Imported products",
    "whatsapp_template.edited": "Edited the WhatsApp template",
    "report.exported": "Exported a report",
    "agent_reminder.completed": "Completed a reminder",
};

const PRODUCT_ACTION: Record<string, string> = {
    "product.created": "Added",
    "product.updated": "Updated",
    "product.deleted": "Deleted",
    "product.image_updated": "Image changed",
};

const STATUS: Record<string, string> = {
    open: "Open",
    in_progress: "In progress",
    completed: "Completed",
    cancelled: "Cancelled",
    done: "Done",
};

function when(iso: string | null, empty = "—") {
    if (!iso) return empty;
    const d = new Date(iso);
    const days = Math.floor((Date.now() - d.getTime()) / 86400000);
    if (days <= 0)
        return `Today, ${d.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })}`;
    if (days === 1) return "Yesterday";
    if (days < 7) return `${days} days ago`;
    return d.toLocaleDateString();
}

function Table({ head, children }: { head: string[]; children: ReactNode }) {
    return (
        <div className="hq-table-wrap">
            <table className="hq-table">
                <thead>
                    <tr>
                        {head.map((h) => (
                            <th key={h}>{h}</th>
                        ))}
                    </tr>
                </thead>
                <tbody>{children}</tbody>
            </table>
        </div>
    );
}

export default function AgentWork({
    agent,
    stats,
    attention,
    customers,
    calling,
    followUps,
    template,
    products,
    activity,
    reminders,
    outcomeLabels,
}: {
    agent: Profile;
    stats: {
        customers: number;
        calling: number;
        follow_ups: number;
        overdue: number;
        closed: number;
        reminders: number;
    };
    attention: Attention[];
    customers: CustomerRow[];
    calling: CallingRow[];
    followUps: FollowUp[];
    template: {
        body: string;
        can_edit: boolean;
        updated_at: string | null;
        agent_edited_at: string | null;
    };
    products: ProductRow[];
    activity: Activity[];
    reminders: Reminder[];
    outcomeLabels: Record<string, string>;
}) {
    // Live view: what the agent does (calls, outcomes, reminders done) appears here without a reload.
    usePoll(10_000, {
        only: ["agent", "stats", "attention", "customers", "calling", "followUps", "template", "products", "activity", "reminders"],
    });
    const [tab, setTab] = useState<Tab>("overview");
    const [remind, setRemind] = useState<RemindTarget | null>(null);
    const [search, setSearch] = useState("");
    const active = agent.account_status === "active";
    const nudge = (topic: string) => setRemind({ agent, topic });
    const followUp = (customer: string) => setRemind({ agent, customer });
    const outcome = (key: string | null) =>
        key ? (outcomeLabels[key] ?? key) : "—";
    const shown = useMemo(() => {
        const q = search.trim().toLowerCase();
        return q
            ? customers.filter(
                  (c) =>
                      c.display_name.toLowerCase().includes(q) ||
                      (c.phone ?? "").includes(q),
              )
            : customers;
    }, [customers, search]);
    const counts: Partial<Record<Tab, number>> = {
        customers: stats.customers,
        calling: stats.calling,
        follow_ups: stats.follow_ups,
        reminders: stats.reminders,
    };

    return (
        <>
            <Head title={`${agent.name} · Agent Work`} />
            <div className="space-y-6">
                <section className="hq-panel">
                    <Link
                        href="/agents"
                        className="hq-muted inline-flex items-center gap-1 text-xs hover:underline"
                    >
                        <ArrowLeft size={14} /> My Team
                    </Link>
                    <div className="mt-3 flex flex-wrap items-start justify-between gap-4">
                        <div>
                            <div className="flex flex-wrap items-center gap-2">
                                <h1 className="text-2xl font-bold">
                                    {agent.name}
                                </h1>
                                <span className="hq-badge">
                                    {agent.agent_code}
                                </span>
                                <span
                                    className={`hq-badge ${active ? "" : "hq-badge-danger"}`}
                                >
                                    {active ? "Active" : "Suspended"}
                                </span>
                            </div>
                            <p className="hq-muted mt-1 text-sm">
                                {agent.email} · Manager ID{" "}
                                <strong>
                                    {agent.manager_code ?? "Unassigned"}
                                </strong>
                                {agent.manager_name &&
                                    ` (${agent.manager_name})`}
                                {agent.group_name && ` · ${agent.group_name}`} ·
                                Last sign-in{" "}
                                {when(agent.last_login_at, "never")}
                            </p>
                        </div>
                        <Button
                            onClick={() => nudge("calling")}
                            disabled={!active}
                        >
                            <BellPlus size={16} /> Remind Agent
                        </Button>
                    </div>
                </section>

                <KpiCardGrid
                    metrics={[
                        {
                            label: "Customers",
                            value: stats.customers,
                            description: `${stats.closed} closed`,
                        },
                        {
                            label: "To Call",
                            value: stats.calling,
                            description: "On the auto calling list",
                        },
                        {
                            label: "Follow-ups",
                            value: stats.follow_ups,
                            description: stats.overdue
                                ? `${stats.overdue} overdue`
                                : "None overdue",
                        },
                        {
                            label: "Open Reminders",
                            value: stats.reminders,
                            description: "Sent by you, not done yet",
                        },
                    ]}
                />

                <div
                    className="hq-chip-list"
                    role="group"
                    aria-label="Agent work"
                >
                    {(Object.keys(TABS) as Tab[]).map((key) => (
                        <button
                            key={key}
                            type="button"
                            className="hq-chip"
                            aria-pressed={tab === key}
                            onClick={() => setTab(key)}
                        >
                            {TABS[key]}
                            {counts[key] !== undefined && (
                                <span className="hq-muted">{counts[key]}</span>
                            )}
                        </button>
                    ))}
                </div>

                {tab === "overview" && (
                    <div className="grid gap-6 lg:grid-cols-2">
                        <Panel title="Needs attention">
                            {attention.length ? (
                                <ul className="grid gap-3">
                                    {attention.map((a) => (
                                        <li
                                            key={a.title}
                                            className="hq-customer-card"
                                        >
                                            <div className="flex items-start gap-3">
                                                <AlertTriangle
                                                    size={18}
                                                    className="mt-0.5 shrink-0 text-amber-500"
                                                />
                                                <div>
                                                    <b className="text-foreground">
                                                        {a.title}
                                                    </b>
                                                    <p>{a.detail}</p>
                                                </div>
                                            </div>
                                            <Button
                                                size="sm"
                                                variant="outline"
                                                disabled={!active}
                                                onClick={() => nudge(a.topic)}
                                            >
                                                Remind
                                            </Button>
                                        </li>
                                    ))}
                                </ul>
                            ) : (
                                <Empty>
                                    <CheckCircle2 className="mx-auto mb-3 text-emerald-500" />
                                    Everything is on track.
                                </Empty>
                            )}
                        </Panel>
                        <Panel title="Recent work">
                            {activity.length ? (
                                <ul className="grid gap-2 text-sm">
                                    {activity.slice(0, 12).map((e) => (
                                        <li
                                            key={e.id}
                                            className="flex justify-between gap-3 border-b border-[var(--border)] pb-2 last:border-0"
                                        >
                                            <span>
                                                {ACTIVITY[e.action] ?? e.action}
                                            </span>
                                            <span className="hq-muted shrink-0 text-xs">
                                                {when(e.at)}
                                            </span>
                                        </li>
                                    ))}
                                </ul>
                            ) : (
                                <Empty>No work recorded yet.</Empty>
                            )}
                        </Panel>
                    </div>
                )}

                {tab === "customers" && (
                    <Panel title="Customer Database">
                        <FilterBar label="Filter customers">
                            <FilterSearch
                                label="Search customers"
                                placeholder="Search name or phone"
                                value={search}
                                onChange={setSearch}
                            />
                        </FilterBar>
                        <FilterSummary
                            chips={
                                search.trim()
                                    ? [
                                          {
                                              label: `Search: “${search.trim()}”`,
                                              onRemove: () => setSearch(""),
                                          },
                                      ]
                                    : []
                            }
                            onClear={() => setSearch("")}
                        >
                            <strong>{shown.length}</strong> customer
                            {shown.length === 1 ? "" : "s"}
                        </FilterSummary>
                        {shown.length ? (
                            <Table
                                head={[
                                    "Customer",
                                    "Phone",
                                    "Status",
                                    "Latest outcome",
                                    "Last updated",
                                    "",
                                ]}
                            >
                                {shown.map((c) => (
                                    <tr key={c.id}>
                                        <td>
                                            <span className="hq-name">
                                                {c.display_name}
                                            </span>
                                            {c.do_not_call && (
                                                <span className="hq-badge hq-badge-danger mt-1">
                                                    Do not call
                                                </span>
                                            )}
                                        </td>
                                        <td>{c.phone ?? "—"}</td>
                                        <td>{c.status}</td>
                                        <td>{outcome(c.outcome)}</td>
                                        <td>{when(c.updated_at)}</td>
                                        <td className="text-right">
                                            <Button
                                                size="sm"
                                                variant="outline"
                                                disabled={
                                                    !active || !c.can_remind
                                                }
                                                onClick={() => followUp(c.id)}
                                            >
                                                <BellPlus size={14} /> Follow-up
                                            </Button>
                                        </td>
                                    </tr>
                                ))}
                            </Table>
                        ) : (
                            <Empty>
                                <Contact className="mx-auto mb-3" />
                                {customers.length
                                    ? "No customer matches your search."
                                    : "No customers are assigned to this agent."}
                            </Empty>
                        )}
                    </Panel>
                )}

                {tab === "calling" && (
                    <Panel
                        title="Auto Calling List"
                        action={
                            <Button
                                size="sm"
                                variant="outline"
                                disabled={!active || !calling.length}
                                onClick={() => nudge("calling")}
                            >
                                <BellPlus size={14} /> Remind to call
                            </Button>
                        }
                    >
                        <p className="hq-muted mb-3 text-sm">
                            Customers still to call: New, No Answer, Call Back
                            or Follow Up, excluding Do Not Call. Longest waiting
                            first. Call attempts come from the agent's Auto
                            Dialling screen.
                        </p>
                        {calling.length > 0 && (
                            <ul className="hq-attempt-summary">
                                <li data-tone="idle">
                                    <b>{calling.filter((c) => !c.attempts).length}</b>{" "}
                                    not called yet
                                </li>
                                <li data-tone="miss">
                                    <b>
                                        {
                                            calling.filter(
                                                (c) =>
                                                    c.attempts &&
                                                    c.attempts.last_result !== "answered",
                                            ).length
                                        }
                                    </b>{" "}
                                    called, no answer
                                </li>
                                <li data-tone="ok">
                                    <b>
                                        {
                                            calling.filter(
                                                (c) => c.attempts?.last_result === "answered",
                                            ).length
                                        }
                                    </b>{" "}
                                    answered
                                </li>
                            </ul>
                        )}
                        {calling.length ? (
                            <Table
                                head={[
                                    "Customer",
                                    "Phone",
                                    "Outcome",
                                    "Call attempts",
                                    "Last touched",
                                    "Waiting",
                                    "",
                                ]}
                            >
                                {calling.map((c) => (
                                    <tr key={c.id}>
                                        <td className="font-semibold">
                                            {c.display_name}
                                        </td>
                                        <td>{c.phone ?? "—"}</td>
                                        <td>{outcome(c.outcome)}</td>
                                        <td>
                                            <CallAttempts attempts={c.attempts} />
                                        </td>
                                        <td>{when(c.last_touched)}</td>
                                        <td>
                                            <span
                                                className={`hq-badge ${(c.waiting_days ?? 0) >= 3 ? "hq-badge-danger" : ""}`}
                                            >
                                                {c.waiting_days === null
                                                    ? "—"
                                                    : c.waiting_days === 0
                                                      ? "Today"
                                                      : `${c.waiting_days} days`}
                                            </span>
                                        </td>
                                        <td className="text-right">
                                            <Button
                                                size="sm"
                                                variant="outline"
                                                disabled={!active}
                                                onClick={() => followUp(c.id)}
                                            >
                                                <BellPlus size={14} /> Follow-up
                                            </Button>
                                        </td>
                                    </tr>
                                ))}
                            </Table>
                        ) : (
                            <Empty>
                                <PhoneCall className="mx-auto mb-3" />
                                The calling list is clear.
                            </Empty>
                        )}
                    </Panel>
                )}

                {tab === "follow_ups" && (
                    <Panel
                        title="Follow-up Tasks"
                        action={
                            <Button
                                size="sm"
                                variant="outline"
                                disabled={!active}
                                onClick={() =>
                                    setRemind({ agent, customer: "" })
                                }
                            >
                                <BellPlus size={14} /> New follow-up
                            </Button>
                        }
                    >
                        {followUps.length ? (
                            <Table head={["Task", "Customer", "Due", "Status"]}>
                                {followUps.map((t) => (
                                    <tr key={t.id}>
                                        <td className="font-semibold">
                                            {t.title}
                                        </td>
                                        <td>{t.customer ?? "—"}</td>
                                        <td>{t.due_on ?? "—"}</td>
                                        <td>
                                            <span
                                                className={`hq-badge ${t.overdue ? "hq-badge-danger" : ""}`}
                                            >
                                                {t.overdue
                                                    ? "Overdue"
                                                    : (STATUS[t.status] ??
                                                      t.status)}
                                            </span>
                                        </td>
                                    </tr>
                                ))}
                            </Table>
                        ) : (
                            <Empty>No follow-up tasks.</Empty>
                        )}
                    </Panel>
                )}

                {tab === "template" && (
                    <div className="grid gap-6 lg:grid-cols-2">
                        <Panel
                            title="WhatsApp Template"
                            action={
                                <Button
                                    size="sm"
                                    variant="outline"
                                    disabled={!active}
                                    onClick={() => nudge("template")}
                                >
                                    <BellPlus size={14} /> Remind
                                </Button>
                            }
                        >
                            <div className="hq-chip-list mb-3">
                                <span className="hq-badge">
                                    {template.can_edit
                                        ? "Can edit"
                                        : "View only"}
                                </span>
                                <span className="hq-muted text-xs">
                                    Agent last edited:{" "}
                                    {when(template.agent_edited_at, "never")} ·
                                    Template updated:{" "}
                                    {when(template.updated_at, "never")}
                                </span>
                            </div>
                            <blockquote className="flex gap-3 rounded-lg border border-[var(--border)] p-4 text-sm whitespace-pre-line">
                                <MessageSquareText
                                    size={18}
                                    className="hq-muted shrink-0"
                                />
                                {template.body}
                            </blockquote>
                        </Panel>
                        <Panel
                            title="Product Catalogue Work"
                            action={
                                <Button
                                    size="sm"
                                    variant="outline"
                                    disabled={!active}
                                    onClick={() => nudge("catalogue")}
                                >
                                    <BellPlus size={14} /> Remind
                                </Button>
                            }
                        >
                            {products.length ? (
                                <ul className="grid gap-2">
                                    {products.map((p) => (
                                        <li
                                            key={p.id}
                                            className="hq-customer-card"
                                        >
                                            <div>
                                                <b className="text-foreground">
                                                    {p.name}
                                                </b>
                                                <p>
                                                    {[
                                                        p.model_code,
                                                        p.category,
                                                        p.price &&
                                                            `RM ${p.price}`,
                                                    ]
                                                        .filter(Boolean)
                                                        .join(" · ")}
                                                </p>
                                            </div>
                                            <div className="text-right">
                                                <span className="hq-badge">
                                                    {PRODUCT_ACTION[p.action] ??
                                                        "Changed"}
                                                </span>
                                                <p className="mt-1 text-xs">
                                                    {when(p.at)}
                                                </p>
                                            </div>
                                        </li>
                                    ))}
                                </ul>
                            ) : (
                                <Empty>
                                    <Package className="mx-auto mb-3" />
                                    This agent has not added or changed any
                                    products.
                                </Empty>
                            )}
                            <Link
                                href="/products"
                                className="hq-muted mt-4 inline-block text-xs hover:underline"
                            >
                                Open the full product catalogue
                            </Link>
                        </Panel>
                    </div>
                )}

                {tab === "reminders" && (
                    <Panel
                        title="Reminders Sent"
                        action={
                            <Button
                                size="sm"
                                disabled={!active}
                                onClick={() => nudge("other")}
                            >
                                <BellPlus size={14} /> New reminder
                            </Button>
                        }
                    >
                        {reminders.length ? (
                            <Table
                                head={[
                                    "Topic",
                                    "Message",
                                    "Due",
                                    "Sent",
                                    "Status",
                                ]}
                            >
                                {reminders.map((n) => (
                                    <tr key={n.id}>
                                        <td className="font-semibold whitespace-nowrap">
                                            {REMINDER_TOPICS[n.topic] ??
                                                n.topic}
                                        </td>
                                        <td>{n.message}</td>
                                        <td>{n.due_on ?? "—"}</td>
                                        <td className="whitespace-nowrap">
                                            {when(n.created_at)}
                                            {n.sender && (
                                                <span className="hq-muted block text-xs">
                                                    by {n.sender}
                                                </span>
                                            )}
                                        </td>
                                        <td>
                                            <span className="hq-badge">
                                                {n.status === "done"
                                                    ? `Done ${when(n.completed_at)}`
                                                    : "Open"}
                                            </span>
                                        </td>
                                    </tr>
                                ))}
                            </Table>
                        ) : (
                            <Empty>No reminders sent to this agent yet.</Empty>
                        )}
                    </Panel>
                )}
            </div>
            {remind && (
                <AgentRemindDialog
                    target={remind}
                    customers={customers}
                    onClose={() => setRemind(null)}
                />
            )}
        </>
    );
}

/** How the agent's auto-dialer attempts on one customer went. */
function CallAttempts({ attempts }: { attempts: CallingRow["attempts"] }) {
    if (!attempts)
        return (
            <span className="hq-attempt" data-tone="idle">
                Not called yet
            </span>
        );
    const answered = attempts.last_result === "answered";
    const label = answered
        ? "Answered"
        : `No answer${attempts.no_answer > 1 ? ` ×${attempts.no_answer}` : ""}`;
    return (
        <span className="grid gap-0.5">
            <span className="hq-attempt" data-tone={answered ? "ok" : "miss"}>
                {label}
            </span>
            <small className="hq-muted text-xs">
                {attempts.count} {attempts.count === 1 ? "call" : "calls"} · last{" "}
                {new Date(attempts.last_at).toLocaleString([], {
                    day: "numeric",
                    month: "short",
                    hour: "numeric",
                    minute: "2-digit",
                })}
            </small>
        </span>
    );
}
