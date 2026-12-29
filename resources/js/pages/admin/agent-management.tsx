import { Head, Link, router, useForm, usePoll } from "@inertiajs/react";
import {
    ArrowRight,
    Ban,
    BellPlus,
    ChevronDown,
    CircleCheck,
    Eye,
    FolderPlus,
    KeyRound,
    LayoutGrid,
    Rows3,
    MailCheck,
    MoreHorizontal,
    Pencil,
    Minus,
    Plus,
    Rocket,
    Trash2,
    UserPlus,
    Users,
    X,
    Save,
    Send,
    CreditCard,
} from "lucide-react";
import { useEffect, useState, type FormEvent } from "react";
import { money } from "@/components/billing-ui";
import AgentRemindDialog from "@/components/agent-remind-dialog";
import { KpiCardGrid } from "@/components/kpi-card";
import { Button } from "@/components/ui/button";
import {
    DropdownMenu,
    DropdownMenuContent,
    DropdownMenuItem,
    DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import {
    Dialog,
    DialogContent,
    DialogDescription,
    DialogFooter,
    DialogHeader,
    DialogTitle,
} from "@/components/ui/dialog";
import { Empty, Field, PageIntro, Panel } from "@/components/workspace";
import {
    FilterBar,
    FilterSearch,
    FilterSummary,
    ViewMenu,
    type ViewOption,
} from "@/components/filter-bar";
import { CardAction, PersonCard, PersonCards } from "@/components/person-card";

type Agent = {
    id: number;
    agent_code: string;
    name: string;
    email: string;
    phone: string | null;
    avatar: string | null;
    email_verified_at: string | null;
    account_status: string;
    group_id: string | null;
    group_name: string | null;
    manager_user_id: number | null;
    manager_code: string | null;
    manager_name: string | null;
    last_login_at: string | null;
    customers: number;
    interested: number;
    follow_ups: number;
    overdue: number;
};
type Person = { id: number; code: string | null; name: string };
type Group = { id: string; name: string };
type Usage = {
    purchased: number;
    occupied: number;
    available: number;
    own_extra: number;
    own_available: number;
};
type Quote = { subtotal: number; monthly_amount: number; renewal_date: string };
type OpenPanel = {
    kind: "remind" | "edit";
    agent: Agent;
} | null;

function xsrf() {
    return decodeURIComponent(
        document.cookie
            .split("; ")
            .find((c) => c.startsWith("XSRF-TOKEN="))
            ?.slice(11) ?? "",
    );
}

export default function Agents({
    agents,
    me,
    supervisors,
    usage,
    groups,
    extraAgentMonthlyAmount,
    plan = null,
}: {
    agents: Agent[];
    me: Person;
    supervisors: Person[];
    usage: Usage | null;
    groups: Group[];
    extraAgentMonthlyAmount: number | null;
    plan?: PlanInfo;
}) {
    // Keep each agent's live counts (calling list, overdue work) current without a reload.
    usePoll(15_000, { only: ["agents", "usage"] });
    const [creating, setCreating] = useState(false);
    const [buying, setBuying] = useState(false);
    const [open, setOpen] = useState<OpenPanel>(null);
    const seats = usage?.available ?? 0;
    const price = extraAgentMonthlyAmount ? rm(extraAgentMonthlyAmount) : null;
    return (
        <>
            <Head title="Agent Management" />
            <div className="workspace-agent-tools space-y-6">
                <PageIntro
                    description={`Agents who report to you (${me.code ?? me.name}). Create their accounts, check their work and remind them when something is missed.`}
                    action={
                        <Button
                            // A full team goes straight to buying an extra seat.
                            onClick={() => (seats ? setCreating(true) : setBuying(true))}
                            title={seats ? undefined : "No free seat: add an extra agent first"}
                        >
                            <UserPlus size={16} /> Invite Agent
                        </Button>
                    }
                />
                {usage && (
                    <KpiCardGrid
                        metrics={[
                            {
                                label: "Purchased Slots",
                                value: usage.purchased,
                                description:
                                    "Plan seats plus extra agents, including Admins",
                            },
                            {
                                label: "Occupied",
                                value: usage.occupied,
                                description: "Accounts using a seat",
                            },
                            {
                                label: "Available",
                                value: usage.available,
                                description:
                                    usage.own_extra > 0
                                        ? `${usage.own_available} of your ${usage.own_extra} extra seats free`
                                        : "Seats you can give to a new agent",
                            },
                            {
                                label: "My Team",
                                value: agents.length,
                                description: "Agents you manage",
                            },
                        ]}
                    />
                )}
                <section className="agent-promo">
                    <div className="agent-promo-icon" aria-hidden="true">
                        <Rocket size={22} />
                    </div>
                    <div className="agent-promo-copy">
                        <h2>
                            {seats
                                ? "Need more agents on your team?"
                                : "Your team is full — add more agents"}
                        </h2>
                        <p>
                            Grow beyond your plan at any time. Each extra agent
                            is{" "}
                            <strong>
                                {price ?? "priced by your provider"} per agent /
                                month
                            </strong>
                            , paid separately from your plan. The seat is ready
                            as soon as the payment goes through.
                        </p>
                    </div>
                    <Button onClick={() => setBuying(true)}>
                        <Plus size={16} /> Add Extra Agent
                    </Button>
                </section>
                <MyTeam
                    agents={agents}
                    groups={groups}
                    me={me}
                    onOpen={setOpen}
                />
            </div>
            <CreateAgent
                open={creating}
                onClose={() => setCreating(false)}
                groups={groups}
                supervisors={supervisors}
                me={me}
            />
            <ExtraAgent
                open={buying}
                onClose={() => setBuying(false)}
                rate={extraAgentMonthlyAmount}
                plan={plan}
                usage={usage}
            />
            {open?.kind === "remind" && (
                <AgentRemindDialog
                    target={{ agent: open.agent }}
                    onClose={() => setOpen(null)}
                />
            )}
            {open?.kind === "edit" && (
                <EditAgent
                    agent={open.agent}
                    groups={groups}
                    supervisors={supervisors.filter(
                        (s) => s.id !== open.agent.id,
                    )}
                    me={me}
                    onClose={() => setOpen(null)}
                />
            )}
        </>
    );
}

function rm(cents: number) {
    return `RM${(cents / 100).toLocaleString("en-MY", { maximumFractionDigits: 2 })}`;
}

type View = "cards" | "list";
const VIEW_KEY = "skybound.agents.view";
/** Above this many agents the list opens first, until the Admin picks a view. */
const LIST_FROM = 12;

function savedView(meId: number): View | null {
    try {
        const value = localStorage.getItem(`${VIEW_KEY}.${meId}`);
        return value === "cards" || value === "list" ? value : null;
    } catch {
        return null;
    }
}

const statusOf = (a: Agent) =>
    a.account_status !== "active"
        ? "suspended"
        : a.email_verified_at
            ? "active"
            : "pending";
const statusText = {
    active: "Active",
    pending: "Invite pending",
    suspended: "Suspended",
};

const VIEWS: ViewOption<View>[] = [
    { value: "cards", label: "Tiles", hint: "Cards with every detail", icon: LayoutGrid },
    { value: "list", label: "Details", hint: "Table with every field", icon: Rows3 },
];
const statusNames: Record<string, string> = {
    active: "Active",
    pending: "Invite pending",
    suspended: "Suspended",
};

function MyTeam({
    agents,
    groups,
    me,
    onOpen,
}: {
    agents: Agent[];
    groups: Group[];
    me: Person;
    onOpen: (panel: OpenPanel) => void;
}) {
    const [search, setSearch] = useState("");
    const [status, setStatus] = useState("");
    const [picked, setGroup] = useState("");
    // A group deleted while it is the filter falls back to all groups.
    const group =
        picked === "none" || groups.some((g) => g.id === picked) ? picked : "";
    const [chosen, setChosen] = useState<View | null>(null);
    // Read after mount: the server render has no access to the browser storage.
    useEffect(() => setChosen(savedView(me.id)), [me.id]);
    const view = chosen ?? (agents.length > LIST_FROM ? "list" : "cards");
    const choose = (next: View) => {
        setChosen(next);
        try {
            localStorage.setItem(`${VIEW_KEY}.${me.id}`, next);
        } catch {
            // Storage can be blocked; the view still changes for this visit.
        }
    };
    const query = search.trim().toLowerCase();
    const filtering = Boolean(query || status || group);
    const shown = agents.filter(
        (a) =>
            (!query ||
                [a.name, a.email, a.phone, a.agent_code].some((v) =>
                    v?.toLowerCase().includes(query),
                )) &&
            (!status || statusOf(a) === status) &&
            (!group || (a.group_id ?? "none") === group),
    );
    const chips = [
        ...(query
            ? [{ label: `Search: “${search.trim()}”`, onRemove: () => setSearch("") }]
            : []),
        ...(status
            ? [{ label: `Status: ${statusNames[status]}`, onRemove: () => setStatus("") }]
            : []),
        ...(group
            ? [
                  {
                      label: `Group: ${groups.find((g) => g.id === group)?.name ?? "No group"}`,
                      onRemove: () => setGroup(""),
                  },
              ]
            : []),
    ];
    const clear = () => {
        setSearch("");
        setStatus("");
        setGroup("");
    };
    return (
        <Panel
            title="My Team"
            action={
                <div className="flex flex-wrap items-center gap-2">
                    <NewGroup agents={agents} />
                </div>
            }
        >
            {agents.length > 0 && (
                <>
                    <FilterBar label="Filter agents">
                        <FilterSearch
                            label="Search agents"
                            placeholder="Search name, email, phone or agent ID"
                            value={search}
                            onChange={setSearch}
                        />
                        <select
                            aria-label="Filter by status"
                            value={status}
                            data-active={status !== ""}
                            onChange={(e) => setStatus(e.target.value)}
                        >
                            <option value="">All statuses</option>
                            {Object.entries(statusNames).map(([value, label]) => (
                                <option key={value} value={value}>
                                    {label}
                                </option>
                            ))}
                        </select>
                        {groups.length > 0 && (
                            <select
                                aria-label="Filter by group"
                                value={group}
                                data-active={group !== ""}
                                onChange={(e) => setGroup(e.target.value)}
                            >
                                <option value="">All groups</option>
                                {groups.map((g) => (
                                    <option key={g.id} value={g.id}>
                                        {g.name}
                                    </option>
                                ))}
                                <option value="none">No group</option>
                            </select>
                        )}
                        <ViewMenu options={VIEWS} value={view} onChange={choose} />
                    </FilterBar>
                    <FilterSummary chips={chips} onClear={clear}>
                        <strong>{shown.length}</strong> agent
                        {shown.length === 1 ? "" : "s"}
                    </FilterSummary>
                </>
            )}
            {!agents.length && !groups.length ? (
                <Empty>
                    <Users className="mx-auto mb-3" />
                    No agents in your team yet.
                </Empty>
            ) : filtering && !shown.length ? (
                <Empty>
                    <Users className="mx-auto mb-3" />
                    No agents match these filters.
                </Empty>
            ) : (
                <TeamGroups
                    agents={shown}
                    groups={groups}
                    hideEmpty={filtering}
                    view={view}
                    me={me}
                    onOpen={onOpen}
                />
            )}
        </Panel>
    );
}

/** The team split by group; groups without agents still show, so a new one is visible right away. */
function TeamGroups({
    agents,
    groups,
    hideEmpty,
    view,
    me,
    onOpen,
}: {
    agents: Agent[];
    groups: Group[];
    hideEmpty: boolean;
    view: View;
    me: Person;
    onOpen: (panel: OpenPanel) => void;
}) {
    const people = (list: Agent[]) =>
        view === "list" ? (
            <div className="hq-table-wrap team-list">
                <table className="hq-table">
                    <thead>
                        <tr>
                            <th scope="col">Agent</th>
                            <th scope="col">Status</th>
                            <th scope="col">Phone</th>
                            <th scope="col">Reports to</th>
                            <th scope="col">Leads</th>
                            <th scope="col">Interested</th>
                            <th scope="col">Follow-up</th>
                            <th scope="col">Actions</th>
                        </tr>
                    </thead>
                    <tbody>
                        {list.map((a) => (
                            <AgentRow key={a.id} agent={a} me={me} onOpen={onOpen} />
                        ))}
                    </tbody>
                </table>
            </div>
        ) : (
            <PersonCards>
                {list.map((a) => (
                    <AgentCard key={a.id} agent={a} me={me} onOpen={onOpen} />
                ))}
            </PersonCards>
        );
    const [dialog, setDialog] = useState<{
        kind: "rename" | "delete";
        group: Group;
    } | null>(null);
    if (!groups.length) return people(agents);
    const known = new Set(groups.map((g) => g.id));
    const ungrouped = agents.filter((a) => !a.group_id || !known.has(a.group_id));
    const sections = groups
        .map((g) => ({
            ...g,
            members: agents.filter((a) => a.group_id === g.id),
        }))
        .filter((g) => !hideEmpty || g.members.length);
    if (ungrouped.length)
        sections.push({ id: "none", name: "No group", members: ungrouped });
    return (
        <div className="grid gap-6">
            {sections.map((g) => (
                <div key={g.id} className="team-group-wrap">
                    <details className="team-group" open>
                        <summary>
                            <Users size={16} aria-hidden="true" />
                            <h3>{g.name}</h3>
                            <span className="text-sm font-normal text-muted-foreground">
                                {g.members.length} agent
                                {g.members.length === 1 ? "" : "s"}
                            </span>
                            <ChevronDown
                                size={16}
                                className="team-group-chevron"
                                aria-hidden="true"
                            />
                        </summary>
                        {g.members.length ? (
                            people(g.members)
                        ) : (
                            <p className="rounded-xl border border-dashed p-4 text-sm text-muted-foreground">
                                None of your agents are in this group yet. Use Edit
                                Agent to add them.
                            </p>
                        )}
                    </details>
                    {g.id !== "none" && (
                        <div className="team-group-menu">
                            <DropdownMenu modal={false}>
                                <DropdownMenuTrigger asChild>
                                    <Button
                                        size="sm"
                                        variant="ghost"
                                        aria-label={`Manage group ${g.name}`}
                                    >
                                        <MoreHorizontal size={16} />
                                    </Button>
                                </DropdownMenuTrigger>
                                <DropdownMenuContent align="end">
                                    <DropdownMenuItem
                                        onSelect={() =>
                                            setDialog({ kind: "rename", group: g })
                                        }
                                    >
                                        <Pencil size={14} /> Rename Group
                                    </DropdownMenuItem>
                                    <DropdownMenuItem
                                        variant="destructive"
                                        onSelect={() =>
                                            setDialog({ kind: "delete", group: g })
                                        }
                                    >
                                        <Trash2 size={14} /> Delete Group
                                    </DropdownMenuItem>
                                </DropdownMenuContent>
                            </DropdownMenu>
                        </div>
                    )}
                </div>
            ))}
            {dialog?.kind === "rename" && (
                <RenameGroup
                    group={dialog.group}
                    onClose={() => setDialog(null)}
                />
            )}
            {dialog?.kind === "delete" && (
                <DeleteGroup
                    group={dialog.group}
                    onClose={() => setDialog(null)}
                />
            )}
        </div>
    );
}

function RenameGroup({ group, onClose }: { group: Group; onClose: () => void }) {
    const form = useForm({ name: group.name });
    return (
        <Dialog open onOpenChange={(o) => !o && onClose()}>
            <DialogContent className="sm:max-w-sm">
                <DialogHeader>
                    <DialogTitle>Rename group</DialogTitle>
                    <DialogDescription>
                        The agents in this group stay where they are.
                    </DialogDescription>
                </DialogHeader>
                <form
                    className="grid gap-4"
                    onSubmit={(e) => {
                        e.preventDefault();
                        form.patch(`/agents/groups/${group.id}`, {
                            preserveScroll: true,
                            onSuccess: onClose,
                        });
                    }}
                >
                    <Field
                        name="rename_group"
                        label="Group name"
                        error={form.errors.name}
                        required
                    >
                        <input
                            id="rename_group"
                            className="hq-input"
                            required
                            maxLength={120}
                            value={form.data.name}
                            onChange={(e) => form.setData("name", e.target.value)}
                        />
                    </Field>
                    <DialogFooter>
                        <Button type="button" variant="outline" onClick={onClose}>
                            <X aria-hidden="true" />
                            Cancel
                        </Button>
                        <Button disabled={form.processing}><Save aria-hidden="true" /> Save Name</Button>
                    </DialogFooter>
                </form>
            </DialogContent>
        </Dialog>
    );
}

function DeleteGroup({ group, onClose }: { group: Group; onClose: () => void }) {
    const [error, setError] = useState("");
    const [deleting, setDeleting] = useState(false);
    const remove = () => {
        setDeleting(true);
        setError("");
        router.delete(`/agents/groups/${group.id}`, {
            preserveScroll: true,
            onSuccess: onClose,
            onError: (errors) =>
                setError(errors.group ?? "The group could not be deleted."),
            onFinish: () => setDeleting(false),
        });
    };
    return (
        <Dialog open onOpenChange={(o) => !o && onClose()}>
            <DialogContent className="sm:max-w-sm">
                <DialogHeader>
                    <DialogTitle>Delete {group.name}?</DialogTitle>
                    <DialogDescription>
                        Only the group is deleted. Its agents keep their accounts
                        and leads, and move to No group.
                    </DialogDescription>
                </DialogHeader>
                {error && (
                    <p role="alert" className="hq-error">
                        {error}
                    </p>
                )}
                <DialogFooter>
                    <Button type="button" variant="outline" onClick={onClose}>
                        <X aria-hidden="true" />
                        Cancel
                    </Button>
                    <Button
                        variant="destructive"
                        disabled={deleting}
                        onClick={remove}
                    >
                        <Trash2 aria-hidden="true" />
                        Delete Group
                    </Button>
                </DialogFooter>
            </DialogContent>
        </Dialog>
    );
}

function managerOf(a: Agent, me: Person) {
    if (!a.manager_user_id) return "Unassigned";
    return a.manager_user_id === me.id
        ? "You"
        : (a.manager_name ?? a.manager_code ?? "—");
}

function toggleAccess(a: Agent) {
    const active = a.account_status === "active";
    if (
        active &&
        !confirm(`Suspend ${a.name}? They will not be able to sign in.`)
    )
        return;
    router.post(
        `/agents/${a.id}/status`,
        { status: active ? "suspended" : "active" },
        { preserveScroll: true },
    );
}

/** One agent as a compact row, with the same actions as the card. */
function AgentRow({
    agent: a,
    me,
    onOpen,
}: {
    agent: Agent;
    me: Person;
    onOpen: (panel: OpenPanel) => void;
}) {
    const active = a.account_status === "active";
    return (
        <tr>
            <td>
                <Link href={`/agents/${a.id}`} className="person-card-name">
                    {a.name}
                </Link>
                <small className="text-muted-foreground">{a.agent_code}</small>
            </td>
            <td>
                <span className="team-status" data-status={statusOf(a)}>
                    {statusText[statusOf(a)]}
                </span>
            </td>
            <td>{a.phone || "Not set"}</td>
            <td>{managerOf(a, me)}</td>
            <td>{a.customers}</td>
            <td>{a.interested}</td>
            <td>
                {a.follow_ups}
                {a.overdue > 0 && (
                    <span className="team-overdue"> ({a.overdue} overdue)</span>
                )}
            </td>
            <td>
                <div className="hq-actions flex-nowrap">
                    <Button size="sm" variant="outline" asChild>
                        <Link
                            href={`/agents/${a.id}`}
                            aria-label={`View work of ${a.name}`}
                            title="View Work"
                        >
                            <Eye size={16} />
                        </Link>
                    </Button>
                    <Button
                        size="sm"
                        variant="outline"
                        aria-label={`Edit ${a.name}`}
                        title="Edit"
                        onClick={() => onOpen({ kind: "edit", agent: a })}
                    >
                        <Pencil size={16} />
                    </Button>
                    <Button
                        size="sm"
                        variant={active ? "destructive-outline" : "outline"}
                        aria-label={`${active ? "Suspend" : "Activate"} ${a.name}`}
                        title={active ? "Suspend" : "Activate"}
                        onClick={() => toggleAccess(a)}
                    >
                        {active ? <Ban size={16} /> : <CircleCheck size={16} />}
                    </Button>
                    <AgentMenu agent={a} onOpen={onOpen} />
                </div>
            </td>
        </tr>
    );
}

function AgentMenu({
    agent: a,
    onOpen,
}: {
    agent: Agent;
    onOpen: (panel: OpenPanel) => void;
}) {
    return (
        <DropdownMenu modal={false}>
            <DropdownMenuTrigger asChild>
                <Button
                    size="sm"
                    variant="outline"
                    aria-label={`More actions for ${a.name}`}
                >
                    <MoreHorizontal size={16} />
                </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end">
                <DropdownMenuItem
                    disabled={a.account_status !== "active"}
                    onSelect={() => onOpen({ kind: "remind", agent: a })}
                >
                    <BellPlus size={14} /> Send Reminder
                </DropdownMenuItem>
                <DropdownMenuItem
                    onSelect={() =>
                        router.post(
                            `/agents/${a.id}/password-reset`,
                            {},
                            { preserveScroll: true },
                        )
                    }
                >
                    <KeyRound size={14} /> Send Password Reset
                </DropdownMenuItem>
                {!a.email_verified_at && (
                    <DropdownMenuItem
                        onSelect={() =>
                            router.post(
                                `/agents/${a.id}/verification`,
                                {},
                                { preserveScroll: true },
                            )
                        }
                    >
                        <MailCheck size={14} /> Resend Invitation Email
                    </DropdownMenuItem>
                )}
            </DropdownMenuContent>
        </DropdownMenu>
    );
}

function AgentCard({
    agent: a,
    me,
    onOpen,
}: {
    agent: Agent;
    me: Person;
    onOpen: (panel: OpenPanel) => void;
}) {
    const active = a.account_status === "active";
    const verified = Boolean(a.email_verified_at);
    return (
        <PersonCard
            name={a.name}
            avatar={a.avatar}
            href={`/agents/${a.id}`}
            tone={!active ? "off" : verified ? "ok" : "wait"}
            status={
                !active
                    ? "Agent suspended"
                    : verified
                        ? "Agent active"
                        : "Invite pending"
            }
            lines={[
                { label: "Phone", value: a.phone || "Not set" },
                {
                    label: "Interested",
                    value: (
                        <>
                            <span className="person-card-accent">{a.interested}</span>
                            <span className="font-normal text-muted-foreground"> · Follow-up: </span>
                            <span className="person-card-accent">{a.follow_ups}</span>
                            {a.overdue > 0 && (
                                <span className="person-card-warn"> ({a.overdue} overdue)</span>
                            )}
                        </>
                    ),
                },
                { label: "Agent ID", value: a.agent_code },
                { label: "Reports to", value: managerOf(a, me) },
                {
                    label: "Total Leads",
                    value: `${a.customers} Lead${a.customers === 1 ? "" : "s"}`,
                    accent: true,
                },
            ]}
            menu={<AgentMenu agent={a} onOpen={onOpen} />}
            actions={
                <>
                    <CardAction href={`/agents/${a.id}`}>
                        <Eye aria-hidden="true" /> View Work
                    </CardAction>
                    <CardAction onClick={() => onOpen({ kind: "edit", agent: a })}>
                        <Pencil aria-hidden="true" /> Edit
                    </CardAction>
                    <CardAction danger={active && "suspend"} onClick={() => toggleAccess(a)}>
                        {active ? <Ban aria-hidden="true" /> : <CircleCheck aria-hidden="true" />}
                        {active ? "Suspend" : "Activate"}
                    </CardAction>
                </>
            }
        />
    );
}

function SupervisorSelect({
    value,
    onChange,
    supervisors,
    me,
}: {
    value: string;
    onChange: (value: string) => void;
    supervisors: Person[];
    me: Person;
}) {
    return (
        <select
            id="manager_user_id"
            className="hq-input"
            value={value}
            onChange={(e) => onChange(e.target.value)}
        >
            {supervisors.map((s) => (
                <option key={s.id} value={s.id === me.id ? "" : String(s.id)}>
                    {s.code ? `${s.code} · ` : ""}
                    {s.name}
                </option>
            ))}
        </select>
    );
}

function GroupSelect({
    value,
    onChange,
    groups,
}: {
    value: string;
    onChange: (value: string) => void;
    groups: Group[];
}) {
    return (
        <select
            id="group_id"
            className="hq-input"
            value={value}
            onChange={(e) => onChange(e.target.value)}
        >
            <option value="">No group</option>
            {groups.map((g) => (
                <option key={g.id} value={g.id}>
                    {g.name}
                </option>
            ))}
        </select>
    );
}

function CreateAgent({
    open,
    onClose,
    groups,
    supervisors,
    me,
}: {
    open: boolean;
    onClose: () => void;
    groups: Group[];
    supervisors: Person[];
    me: Person;
}) {
    const form = useForm({
        email: "",
        group_id: "",
        manager_user_id: "",
    });
    const close = () => {
        form.reset();
        form.clearErrors();
        onClose();
    };
    const submit = (e: FormEvent) => {
        e.preventDefault();
        form.post("/agents", { preserveScroll: true, onSuccess: close });
    };
    const fields = [["email", "Agent's email", "email", "email"]] as const;
    return (
        <Dialog open={open} onOpenChange={(o) => !o && close()}>
            <DialogContent>
                <DialogHeader>
                    <DialogTitle>Invite an agent</DialogTitle>
                    <DialogDescription>
                        Enter the agent's email. They get an invitation to
                        verify it, then set their own name and password and
                        sign in. You never need to share a password.
                    </DialogDescription>
                </DialogHeader>
                <form className="grid gap-4" onSubmit={submit}>
                    {fields.map(([key, label, type, auto]) => (
                        <Field
                            key={key}
                            name={key}
                            label={label}
                            error={form.errors[key]}
                            required
                        >
                            <input
                                id={key}
                                className="hq-input"
                                type={type}
                                required
                                autoComplete={auto}
                                placeholder="agent@company.com"
                                value={form.data[key]}
                                onChange={(e) =>
                                    form.setData(key, e.target.value)
                                }
                            />
                        </Field>
                    ))}
                    <Field
                        name="manager_user_id"
                        label="Reports to (Manager ID)"
                        error={form.errors.manager_user_id}
                    >
                        <SupervisorSelect
                            value={form.data.manager_user_id}
                            onChange={(v) => form.setData("manager_user_id", v)}
                            supervisors={supervisors}
                            me={me}
                        />
                    </Field>
                    <Field
                        name="group_id"
                        label="Group"
                        error={form.errors.group_id}
                    >
                        <GroupSelect
                            value={form.data.group_id}
                            onChange={(v) => form.setData("group_id", v)}
                            groups={groups}
                        />
                    </Field>
                    <DialogFooter>
                        <Button type="button" variant="outline" onClick={close}>
                            <X aria-hidden="true" />
                            Cancel
                        </Button>
                        <Button disabled={form.processing}><Send aria-hidden="true" /> Send Invitation</Button>
                    </DialogFooter>
                </form>
            </DialogContent>
        </Dialog>
    );
}

type PlanInfo = {
    name: string;
    cycle: string;
    renews_on: string | null;
    agents: number;
    users: number;
    extra: number;
    /** Monthly price now, in sen: plan plus extra agents already bought. */
    monthly_amount: number;
} | null;

const dateText = (iso: string) =>
    new Date(iso).toLocaleDateString([], { day: "numeric", month: "short", year: "numeric" });

/** Buying extra agents: shows the current plan and the fee, then hands over to the (test) payment page. */
function ExtraAgent({
    open,
    onClose,
    rate,
    plan,
    usage,
}: {
    open: boolean;
    onClose: () => void;
    rate: number | null;
    plan: PlanInfo;
    usage: Usage | null;
}) {
    const [quantity, setQuantity] = useState(1);
    const [quote, setQuote] = useState<Quote | null>(null);
    const [error, setError] = useState("");
    const [loading, setLoading] = useState(false);
    const [paying, setPaying] = useState(false);
    const close = () => {
        setQuantity(1);
        setQuote(null);
        setError("");
        setPaying(false);
        onClose();
    };
    // The amount due today depends on the days left until renewal, so ask the server each time.
    useEffect(() => {
        if (!open || !rate) return;
        let cancelled = false;
        setLoading(true);
        setError("");
        fetch("/agents/extra-capacity", {
            method: "POST",
            credentials: "same-origin",
            headers: {
                "Content-Type": "application/json",
                Accept: "application/json",
                "X-XSRF-TOKEN": xsrf(),
            },
            body: JSON.stringify({ quantity }),
        })
            .then(async (response) => {
                const data = await response.json();
                if (!response.ok) throw Error(data.message ?? "Unable to work out the price.");
                if (!cancelled) setQuote(data);
            })
            .catch((e) => {
                if (!cancelled) {
                    setQuote(null);
                    setError(e instanceof Error ? e.message : "Unable to work out the price.");
                }
            })
            .finally(() => !cancelled && setLoading(false));
        return () => {
            cancelled = true;
        };
    }, [open, quantity, rate]);
    const confirm = () => {
        setPaying(true);
        router.post(
            "/agents/extra-capacity",
            { quantity, confirm: true },
            { onFinish: () => setPaying(false) },
        );
    };
    return (
        <Dialog open={open} onOpenChange={(o) => !o && close()}>
            <DialogContent className="sm:max-w-lg">
                <DialogHeader>
                    <DialogTitle>Add extra agents</DialogTitle>
                    <DialogDescription>
                        Extra agents are added on top of your plan for a fee.
                        The new seats are ready as soon as the payment goes
                        through.
                    </DialogDescription>
                </DialogHeader>
                {!rate ? (
                    <p role="alert">
                        Extra agent pricing has not been set up yet. Contact the
                        Super Admin.
                    </p>
                ) : (
                    <div className="grid gap-4 text-sm">
                        <section className="extra-plan">
                            <small>Your current plan</small>
                            <strong>{plan?.name ?? "No active plan"}</strong>
                            {plan && plan.monthly_amount > 0 && (
                                <span>
                                    <b className="extra-plan-price">{rm(plan.monthly_amount)} / month</b>
                                    {plan.users > 0 && (
                                        <> · {plan.users + plan.extra} users{plan.extra > 0 && <> (incl. {plan.extra} extra)</>}</>
                                    )}
                                </span>
                            )}
                            {plan && (
                                <span>
                                    {plan.cycle === "yearly" ? "Yearly" : "Monthly"} plan
                                    {plan.renews_on && <> · renews {dateText(plan.renews_on)}</>}
                                </span>
                            )}
                            {usage && (
                                <span>
                                    {usage.occupied} of {usage.purchased} seats in use
                                    {plan && plan.extra > 0 && <> · includes {plan.extra} extra</>}
                                </span>
                            )}
                        </section>
                        <div className="extra-qty">
                            <span className="extra-qty-label">
                                <b>Extra agents</b>
                                <small>{rm(rate)} per agent / month</small>
                            </span>
                            <span className="extra-stepper">
                                <button
                                    type="button"
                                    aria-label="One fewer agent"
                                    disabled={quantity <= 1}
                                    onClick={() => setQuantity((q) => Math.max(1, q - 1))}
                                >
                                    <Minus size={15} />
                                </button>
                                <output aria-live="polite">{quantity}</output>
                                <button
                                    type="button"
                                    aria-label="One more agent"
                                    disabled={quantity >= 50}
                                    onClick={() => setQuantity((q) => Math.min(50, q + 1))}
                                >
                                    <Plus size={15} />
                                </button>
                            </span>
                        </div>
                        <dl className="extra-bill">
                            <div>
                                <dt>
                                    {quantity} agent{quantity > 1 ? "s" : ""} × {rm(rate)}
                                </dt>
                                <dd>{rm(rate * quantity)}</dd>
                            </div>
                            <div className="extra-bill-total">
                                <dt>Total to pay today</dt>
                                <dd>{loading || !quote ? "…" : money(quote.subtotal)}</dd>
                            </div>
                        </dl>
                        {plan && plan.monthly_amount > 0 && (
                            <div className="extra-change" role="note">
                                <b>Your plan price will change</b>
                                <div className="extra-change-row">
                                    <span>
                                        <small>Now</small>
                                        {rm(plan.monthly_amount)} / month
                                        {plan.users > 0 && <small>{plan.users + plan.extra} users</small>}
                                    </span>
                                    <ArrowRight size={16} aria-hidden="true" />
                                    <span className="is-new">
                                        <small>With {quantity} extra agent{quantity > 1 ? "s" : ""}</small>
                                        {rm(plan.monthly_amount + rate * quantity)} / month
                                        {plan.users > 0 && (
                                            <small>{plan.users + plan.extra + quantity} users</small>
                                        )}
                                    </span>
                                </div>
                                <p>
                                    The new price applies from your next renewal
                                    {quote && <> on {dateText(quote.renewal_date)}</>}. Today you pay only for the
                                    extra agent{quantity > 1 ? "s" : ""}.
                                </p>
                            </div>
                        )}
                        {error && (
                            <p role="alert" className="hq-error">
                                {error}
                            </p>
                        )}
                        <p className="extra-test">
                            <b>Test payment.</b> The payment gateway is not
                            connected yet, so the next page is a demo and no
                            real money is charged.
                        </p>
                        <DialogFooter>
                            <Button type="button" variant="outline" onClick={close}>
                                <X aria-hidden="true" />
                                Cancel
                            </Button>
                            <Button disabled={!quote || loading || paying} onClick={confirm}>
                                <CreditCard aria-hidden="true" />
                                {paying ? "Opening payment…" : "Confirm & Pay"}
                            </Button>
                        </DialogFooter>
                    </div>
                )}
            </DialogContent>
        </Dialog>
    );
}

function EditAgent({
    agent,
    groups,
    supervisors,
    me,
    onClose,
}: {
    agent: Agent;
    groups: Group[];
    supervisors: Person[];
    me: Person;
    onClose: () => void;
}) {
    const form = useForm({
        name: agent.name,
        group_id: agent.group_id ?? "",
        manager_user_id:
            agent.manager_user_id && agent.manager_user_id !== me.id
                ? String(agent.manager_user_id)
                : "",
    });
    return (
        <Dialog open onOpenChange={(o) => !o && onClose()}>
            <DialogContent>
                <DialogHeader>
                    <DialogTitle>Edit {agent.agent_code}</DialogTitle>
                    <DialogDescription>{agent.email}</DialogDescription>
                </DialogHeader>
                <form
                    className="grid gap-4"
                    onSubmit={(e) => {
                        e.preventDefault();
                        form.patch(`/agents/${agent.id}`, {
                            preserveScroll: true,
                            onSuccess: onClose,
                        });
                    }}
                >
                    <Field
                        name="name"
                        label="Full name"
                        error={form.errors.name}
                        required
                    >
                        <input
                            id="name"
                            className="hq-input"
                            required
                            value={form.data.name}
                            onChange={(e) =>
                                form.setData("name", e.target.value)
                            }
                        />
                    </Field>
                    <Field
                        name="manager_user_id"
                        label="Reports to (Manager ID)"
                        error={form.errors.manager_user_id}
                    >
                        <SupervisorSelect
                            value={form.data.manager_user_id}
                            onChange={(v) => form.setData("manager_user_id", v)}
                            supervisors={supervisors}
                            me={me}
                        />
                    </Field>
                    <Field
                        name="group_id"
                        label="Group"
                        error={form.errors.group_id}
                    >
                        <GroupSelect
                            value={form.data.group_id}
                            onChange={(v) => form.setData("group_id", v)}
                            groups={groups}
                        />
                    </Field>
                    <DialogFooter>
                        <Button
                            type="button"
                            variant="outline"
                            onClick={onClose}
                        >
                            <X aria-hidden="true" />
                            Cancel
                        </Button>
                        <Button disabled={form.processing}><Save aria-hidden="true" /> Save Changes</Button>
                    </DialogFooter>
                </form>
            </DialogContent>
        </Dialog>
    );
}

function NewGroup({ agents }: { agents: Agent[] }) {
    const [open, setOpen] = useState(false);
    const form = useForm<{ name: string; agent_ids: number[] }>({
        name: "",
        agent_ids: [],
    });
    const close = () => {
        form.reset();
        form.clearErrors();
        setOpen(false);
    };
    return (
        <>
            <Button size="sm" variant="outline" onClick={() => setOpen(true)}>
                <FolderPlus size={15} /> New Group
            </Button>
            <Dialog open={open} onOpenChange={(o) => !o && close()}>
                <DialogContent className="sm:max-w-sm">
                    <DialogHeader>
                        <DialogTitle>New Group</DialogTitle>
                        <DialogDescription>
                            Groups help you organise agents, for example by team
                            or area.
                        </DialogDescription>
                    </DialogHeader>
                    <form
                        className="grid gap-4"
                        onSubmit={(e) => {
                            e.preventDefault();
                            form.post("/agents/groups", {
                                preserveScroll: true,
                                onSuccess: close,
                            });
                        }}
                    >
                        <Field
                            name="group_name"
                            label="Group name"
                            error={form.errors.name}
                            required
                        >
                            <input
                                id="group_name"
                                className="hq-input"
                                required
                                maxLength={120}
                                value={form.data.name}
                                onChange={(e) =>
                                    form.setData("name", e.target.value)
                                }
                            />
                        </Field>
                        {agents.length > 0 && (
                            <fieldset className="grid gap-2">
                                <legend className="mb-2 text-sm font-medium">
                                    Agents in this group (optional)
                                </legend>
                                <div className="grid max-h-56 gap-1 overflow-y-auto rounded-lg border p-2">
                                    {agents.map((a) => (
                                        <label
                                            key={a.id}
                                            className="flex cursor-pointer items-center gap-2 rounded-md p-2 text-sm hover:bg-muted"
                                        >
                                            <input
                                                type="checkbox"
                                                checked={form.data.agent_ids.includes(a.id)}
                                                onChange={(e) =>
                                                    form.setData(
                                                        "agent_ids",
                                                        e.target.checked
                                                            ? [...form.data.agent_ids, a.id]
                                                            : form.data.agent_ids.filter(
                                                                (id) => id !== a.id,
                                                            ),
                                                    )
                                                }
                                            />
                                            <span className="min-w-0 wrap-break-words">
                                                {a.name}
                                                {a.group_name && (
                                                    <span className="text-muted-foreground">
                                                        {" "}
                                                        · moves from {a.group_name}
                                                    </span>
                                                )}
                                            </span>
                                        </label>
                                    ))}
                                </div>
                            </fieldset>
                        )}
                        <DialogFooter>
                            <Button
                                type="button"
                                variant="outline"
                                onClick={close}
                            >
                                <X aria-hidden="true" />
                                Cancel
                            </Button>
                            <Button disabled={form.processing}>
                                <FolderPlus aria-hidden="true" />
                                Create Group
                            </Button>
                        </DialogFooter>
                    </form>
                </DialogContent>
            </Dialog>
        </>
    );
}
