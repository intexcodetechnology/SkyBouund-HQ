import { Head, Link, router, usePage } from "@inertiajs/react";
import { BellRing, Check, CheckCircle2, ContactRound, ListChecks, PhoneCall, UsersRound } from "lucide-react";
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
import type { TaskRecord } from "@/pages/tasks";

/** Agent dashboard: their own customers, what to call next and reminders from their Admin. */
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
    reminders: TaskRecord[];
    outcomeLabels: Record<string, string>;
    callQueue: CallQueueInfo;
    managerReminders: {
        id: string;
        topic: string;
        message: string;
        due_on: string | null;
        sender: string | null;
    }[];
}) {
    const user = usePage<{ auth: { user: { name: string } } }>().props.auth.user;
    return (
        <>
            <Head title="Dashboard" />
            <DashboardWelcome
                name={user.name}
                subtitle="Here is your calling work for today."
                actions={
                    <>
                        <Button asChild variant="outline">
                            <Link href="/customers">
                                <ContactRound size={16} /> My customers
                            </Link>
                        </Button>
                        <StartCallingButton />
                    </>
                }
            />
            <DashboardKpis
                kpis={[
                    { label: "My customers", value: metrics.customers, note: "Assigned to you", Icon: UsersRound, href: "/customers" },
                    { label: "Ready to call", value: callQueue.ready, note: "New, No Answer, Call Back, Follow Up", Icon: PhoneCall, href: "/auto-dialing" },
                    { label: "Open follow-ups", value: metrics.follow_up, note: "Open or in progress", Icon: ListChecks },
                    { label: "Completed", value: metrics.completed_follow_up, note: "Follow-ups you finished", Icon: CheckCircle2 },
                ]}
            />
            <div className="db-grid">
                <div className="db-side">
                    <AgentReminders reminders={managerReminders} />
                    <CallQueueCard queue={callQueue} action={<StartCallingButton />} />
                </div>
                <LeadPipeline title="My lead pipeline" outcomes={outcomes} outcomeLabels={outcomeLabels} />
            </div>
            <ActivityReminders reminders={reminders} title="My follow-up tasks" />
        </>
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
