import { Head, Link, router, useForm, usePoll } from "@inertiajs/react";
import {
    BellPlus,
    FolderPlus,
    KeyRound,
    MailCheck,
    MoreHorizontal,
    Pencil,
    Plus,
    Power,
    Rocket,
    UserPlus,
    Users,
} from "lucide-react";
import { useState, type FormEvent } from "react";
import { money } from "@/components/billing-ui";
import AgentRemindDialog from "@/components/agent-remind-dialog";
import { KpiCardGrid } from "@/components/kpi-card";
import { Button } from "@/components/ui/button";
import {
    DropdownMenu,
    DropdownMenuContent,
    DropdownMenuItem,
    DropdownMenuSeparator,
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

type Agent = {
    id: number;
    agent_code: string;
    name: string;
    email: string;
    email_verified_at: string | null;
    account_status: string;
    group_id: string | null;
    group_name: string | null;
    manager_user_id: number | null;
    manager_code: string | null;
    manager_name: string | null;
    last_login_at: string | null;
    customers: number;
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
}: {
    agents: Agent[];
    me: Person;
    supervisors: Person[];
    usage: Usage | null;
    groups: Group[];
    extraAgentMonthlyAmount: number | null;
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
                            onClick={() => setCreating(true)}
                            disabled={!seats}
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
                <Panel title="My Team" action={<NewGroup />}>
                    {agents.length ? (
                        <ul className="agent-list">
                            {agents.map((a) => (
                                <AgentRow
                                    key={a.id}
                                    agent={a}
                                    me={me}
                                    onOpen={setOpen}
                                />
                            ))}
                        </ul>
                    ) : (
                        <Empty>
                            <Users className="mx-auto mb-3" />
                            No agents in your team yet.
                        </Empty>
                    )}
                </Panel>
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

function initials(name: string) {
    return name
        .split(/\s+/)
        .filter(Boolean)
        .slice(0, 2)
        .map((w) => w[0]?.toUpperCase())
        .join("");
}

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
    const manager = a.manager_user_id
        ? `${a.manager_code ?? "—"}${a.manager_user_id === me.id ? " (you)" : a.manager_name ? ` (${a.manager_name})` : ""}`
        : "Unassigned";
    const toggle = () => {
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
    };
    return (
        <li className="agent-row">
            <div className="agent-row-who">
                <span className="agent-avatar" aria-hidden="true">
                    {initials(a.name)}
                </span>
                <div className="min-w-0">
                    <Link href={`/agents/${a.id}`} className="agent-row-name">
                        {a.name}
                    </Link>
                    <span className="agent-row-sub">
                        {a.email}
                        <span
                            className="agent-verify"
                            data-verified={Boolean(a.email_verified_at)}
                            title={
                                a.email_verified_at
                                    ? "Account set up and email verified"
                                    : "Invitation sent; waiting for the agent to set up their account"
                            }
                        >
                            {a.email_verified_at ? "Verified" : "Invite pending"}
                        </span>
                    </span>
                </div>
            </div>
            <div className="agent-row-ids">
                <span>
                    <small>Agent ID</small>
                    {a.agent_code}
                </span>
                <span>
                    <small>Manager ID</small>
                    {manager}
                </span>
            </div>
            <div className="agent-row-stats">
                <span>
                    <b>{a.customers}</b> customers
                </span>
                <span>
                    <b>{a.follow_ups}</b> follow-ups
                </span>
                {a.overdue > 0 && (
                    <span className="agent-row-warn">
                        <b>{a.overdue}</b> overdue
                    </span>
                )}
            </div>
            <span className={`agent-status ${active ? "" : "is-off"}`}>
                {active ? "Active" : "Suspended"}
            </span>
            <div className="agent-row-actions">
                <Button asChild size="sm" variant="outline">
                    <Link href={`/agents/${a.id}`}>View work</Link>
                </Button>
                <DropdownMenu modal={false}>
                    <DropdownMenuTrigger asChild>
                        <Button
                            size="sm"
                            variant="ghost"
                            aria-label={`More actions for ${a.name}`}
                        >
                            <MoreHorizontal size={16} />
                        </Button>
                    </DropdownMenuTrigger>
                    <DropdownMenuContent align="end">
                        <DropdownMenuItem
                            disabled={!active}
                            onSelect={() =>
                                onOpen({ kind: "remind", agent: a })
                            }
                        >
                            <BellPlus size={14} /> Send reminder
                        </DropdownMenuItem>
                        <DropdownMenuItem
                            onSelect={() => onOpen({ kind: "edit", agent: a })}
                        >
                            <Pencil size={14} /> Edit details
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
                            <KeyRound size={14} /> Send password reset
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
                                <MailCheck size={14} /> Resend invitation email
                            </DropdownMenuItem>
                        )}
                        <DropdownMenuSeparator />
                        <DropdownMenuItem
                            variant={active ? "destructive" : "default"}
                            onSelect={toggle}
                        >
                            <Power size={14} />{" "}
                            {active ? "Suspend agent" : "Activate agent"}
                        </DropdownMenuItem>
                    </DropdownMenuContent>
                </DropdownMenu>
            </div>
        </li>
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
                            Cancel
                        </Button>
                        <Button disabled={form.processing}>Send invitation</Button>
                    </DialogFooter>
                </form>
            </DialogContent>
        </Dialog>
    );
}

function ExtraAgent({
    open,
    onClose,
    rate,
}: {
    open: boolean;
    onClose: () => void;
    rate: number | null;
}) {
    const [quantity, setQuantity] = useState(1);
    const [quote, setQuote] = useState<Quote | null>(null);
    const [error, setError] = useState("");
    const [loading, setLoading] = useState(false);
    const close = () => {
        setQuote(null);
        setError("");
        onClose();
    };
    async function prepare(e: FormEvent) {
        e.preventDefault();
        setError("");
        setLoading(true);
        try {
            const response = await fetch("/agents/extra-capacity", {
                method: "POST",
                credentials: "same-origin",
                headers: {
                    "Content-Type": "application/json",
                    Accept: "application/json",
                    "X-XSRF-TOKEN": xsrf(),
                },
                body: JSON.stringify({ quantity }),
            });
            const data = await response.json();
            if (!response.ok)
                throw Error(data.message ?? "Unable to prepare the payment.");
            setQuote(data);
        } catch (e) {
            setError(
                e instanceof Error
                    ? e.message
                    : "Unable to prepare the payment.",
            );
        } finally {
            setLoading(false);
        }
    }
    return (
        <Dialog open={open} onOpenChange={(o) => !o && close()}>
            <DialogContent>
                <DialogHeader>
                    <DialogTitle>Add extra agent</DialogTitle>
                    <DialogDescription>
                        Extra agents are outside your plan and need a separate
                        payment. The seats are added only after the payment
                        succeeds.
                    </DialogDescription>
                </DialogHeader>
                {!rate ? (
                    <p role="alert">
                        Extra agent pricing has not been set up yet. Contact the
                        Super Admin.
                    </p>
                ) : !quote ? (
                    <form className="grid gap-4" onSubmit={prepare}>
                        <Field
                            name="quantity"
                            label="Number of extra agents"
                            required
                        >
                            <input
                                id="quantity"
                                className="hq-input"
                                type="number"
                                min={1}
                                max={1000}
                                required
                                value={quantity}
                                onChange={(e) =>
                                    setQuantity(
                                        Math.max(1, Number(e.target.value)),
                                    )
                                }
                            />
                        </Field>
                        <p className="hq-muted text-sm">
                            {rm(rate)} per agent / month, prorated to your next
                            renewal.
                        </p>
                        {error && (
                            <p role="alert" className="hq-error">
                                {error}
                            </p>
                        )}
                        <DialogFooter>
                            <Button
                                type="button"
                                variant="outline"
                                onClick={close}
                            >
                                Cancel
                            </Button>
                            <Button disabled={loading}>
                                {loading ? "Calculating…" : "Review Price"}
                            </Button>
                        </DialogFooter>
                    </form>
                ) : (
                    <div className="grid gap-3 text-sm">
                        <div className="hq-summary">
                            <div>
                                <span>Extra agents</span>
                                <b>{quantity}</b>
                            </div>
                            <div>
                                <span>Due now (before tax)</span>
                                <b>{money(quote.subtotal)}</b>
                            </div>
                            <div>
                                <span>Added to each renewal</span>
                                <b>{money(quote.monthly_amount)} / month</b>
                            </div>
                            <div>
                                <span>Prorated to</span>
                                <b>
                                    {new Date(
                                        quote.renewal_date,
                                    ).toLocaleDateString()}
                                </b>
                            </div>
                        </div>
                        <p className="hq-muted">
                            TEST PAYMENT — no real money will be charged.
                        </p>
                        <DialogFooter>
                            <Button
                                type="button"
                                variant="outline"
                                onClick={() => setQuote(null)}
                            >
                                Back
                            </Button>
                            <Button
                                onClick={() =>
                                    router.post("/agents/extra-capacity", {
                                        quantity,
                                        confirm: true,
                                    })
                                }
                            >
                                Continue to Payment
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
                            Cancel
                        </Button>
                        <Button disabled={form.processing}>Save Changes</Button>
                    </DialogFooter>
                </form>
            </DialogContent>
        </Dialog>
    );
}

function NewGroup() {
    const [open, setOpen] = useState(false);
    const form = useForm({ name: "" });
    const close = () => {
        form.reset();
        form.clearErrors();
        setOpen(false);
    };
    return (
        <>
            <Button size="sm" variant="ghost" onClick={() => setOpen(true)}>
                <FolderPlus size={15} /> New group
            </Button>
            <Dialog open={open} onOpenChange={(o) => !o && close()}>
                <DialogContent className="sm:max-w-sm">
                    <DialogHeader>
                        <DialogTitle>New group</DialogTitle>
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
                        <DialogFooter>
                            <Button
                                type="button"
                                variant="outline"
                                onClick={close}
                            >
                                Cancel
                            </Button>
                            <Button disabled={form.processing}>
                                Create Group
                            </Button>
                        </DialogFooter>
                    </form>
                </DialogContent>
            </Dialog>
        </>
    );
}
