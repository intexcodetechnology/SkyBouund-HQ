import { Head, usePage, usePoll } from "@inertiajs/react";
import { ListChecks, TrendingUp, UserCheck, UsersRound } from "lucide-react";
import {
    CallQueueStrip,
    DashboardKpis,
    DashboardWelcome,
    LeadPipeline,
    StartCallingButton,
    type CallQueueInfo,
} from "@/components/dashboard-parts";

/** Admin dashboard: the team's results. */
export default function AdminDashboard({
    metrics,
    outcomes,
    outcomeLabels,
    callQueue,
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
    outcomeLabels: Record<string, string>;
    callQueue: CallQueueInfo;
}) {
    // What agents do arrives live: figures, lead statuses and the call queue.
    usePoll(15_000, { only: ["metrics", "outcomes", "callQueue"] });
    const user = usePage<{ auth: { user: { name: string } } }>().props.auth.user;
    const conversion = metrics.customers ? ((metrics.closed / metrics.customers) * 100).toFixed(1) : "0.0";
    return (
        <div className="db-admin">
            <Head title="Dashboard" />
            <DashboardWelcome
                name={user.name}
                subtitle="Here is how your team is doing today."
                actions={
                    <>
                        <StartCallingButton />
                        <Button asChild variant="outline">
                            <Link href="/agents">
                                <UserPlus size={16} /> Invite agent
                            </Link>
                        </Button>
                    </>
                }
            />
            <DashboardKpis
                kpis={[
                    { label: "Customers", value: metrics.customers, note: `${outcomes.new ?? 0} new lead${outcomes.new === 1 ? "" : "s"}`, Icon: UsersRound, href: "/customers" },
                    { label: "Conversion", value: `${conversion}%`, note: `${metrics.closed} of ${metrics.customers} customers closed`, Icon: TrendingUp, href: "/reports" },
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
            <CallQueueStrip queue={callQueue} />
            <LeadPipeline outcomes={outcomes} outcomeLabels={outcomeLabels} />
        </div>
    );
}
