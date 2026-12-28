import { Head, Link, usePage, usePoll } from "@inertiajs/react";
import { ContactRound, ListChecks, TrendingUp, UserCheck, UserPlus, UsersRound } from "lucide-react";
import {
    ActivityReminders,
    CallQueueCard,
    DashboardKpis,
    DashboardWelcome,
    LeadPipeline,
    StartCallingButton,
    today,
    type CallQueueInfo,
} from "@/components/dashboard-parts";
import { Button } from "@/components/ui/button";
import { Panel, Empty } from "@/components/workspace";
import type { TaskRecord } from "@/pages/shared/catalogue-template";

/** Admin dashboard: the team's results, and follow-up on reminders sent to agents. */
export default function AdminDashboard({
    metrics,
    outcomes,
    reminders,
    outcomeLabels,
    callQueue,
    sentReminders,
}: {
    metrics: {
        customers: number;
        closed: number;
        follow_up: number;
        completed_follow_up: number;
        available_slots: number;
        active_agents: number;
        total_agents: number;
    };
    outcomes: Record<string, number>;
    reminders: TaskRecord[];
    outcomeLabels: Record<string, string>;
    callQueue: CallQueueInfo;
    sentReminders: SentReminder[];
}) {
    // What agents do arrives live: figures, lead statuses and reminder follow-up.
    usePoll(15_000, { only: ["metrics", "outcomes", "reminders", "sentReminders", "callQueue"] });
    const user = usePage<{ auth: { user: { name: string } } }>().props.auth.user;
    const conversion = metrics.customers ? ((metrics.closed / metrics.customers) * 100).toFixed(1) : "0.0";
    return (
        <>
            <Head title="Dashboard" />
            <DashboardWelcome
                name={user.name}
                subtitle="Here is how your team is doing today."
                actions={
                    <>
                        <Button asChild variant="outline">
                            <Link href="/agents">
                                <UserPlus size={16} /> Invite agent
                            </Link>
                        </Button>
                        <Button asChild variant="outline">
                            <Link href="/customers">
                                <ContactRound size={16} /> Customers
                            </Link>
                        </Button>
                        <StartCallingButton />
                    </>
                }
            />
            <DashboardKpis
                kpis={[
                    { label: "Customers", value: metrics.customers, note: `${callQueue.ready} ready to call`, Icon: UsersRound, href: "/customers" },
                    { label: "Conversion", value: `${conversion}%`, note: `${metrics.closed} closed lead${metrics.closed === 1 ? "" : "s"}`, Icon: TrendingUp, href: "/reports" },
                    {
                        label: "Active agents",
                        value: (
                            <>
                                {metrics.active_agents}
                                <small>/{metrics.total_agents}</small>
                            </>
                        ),
                        note: `${metrics.available_slots} seat${metrics.available_slots === 1 ? "" : "s"} free`,
                        Icon: UserCheck,
                        href: "/agents",
                    },
                    { label: "Open follow-ups", value: metrics.follow_up, note: `${metrics.completed_follow_up} completed`, Icon: ListChecks },
                ]}
            />
            <div className="db-grid">
                <LeadPipeline outcomes={outcomes} outcomeLabels={outcomeLabels} />
                <div className="db-side">
                    <SentReminders reminders={sentReminders} />
                    <CallQueueCard queue={callQueue} />
                </div>
            </div>
            <ActivityReminders reminders={reminders} />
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
                        <span className="text-(--error-text)">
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
                                                        late ? "text-(--error-text)" : ""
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
