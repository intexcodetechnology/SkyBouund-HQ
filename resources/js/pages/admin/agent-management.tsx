import { Head, router, useForm, usePoll } from "@inertiajs/react";
import {
    ArrowRight,
    Ban,
    BellPlus,
    CircleCheck,
    Eye,
    FolderPlus,
    KeyRound,
    MailCheck,
    MoreHorizontal,
    Pencil,
    Minus,
    Plus,
    Rocket,
    UserPlus,
    Users,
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
                <Panel title="My Team" action={<NewGroup />}>
                    {agents.length ? (
                        <PersonCards>
                            {agents.map((a) => (
                                <AgentCard
                                    key={a.id}
                                    agent={a}
                                    me={me}
                                    onOpen={setOpen}
                                />
                            ))}
                        </PersonCards>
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
    const manager = a.manager_user_id
        ? a.manager_user_id === me.id
            ? "You"
            : (a.manager_name ?? a.manager_code ?? "—")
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
                { label: "Reports to", value: manager },
                {
                    label: "Total Leads",
                    value: `${a.customers} Lead${a.customers === 1 ? "" : "s"}`,
                    accent: true,
                },
            ]}
            menu={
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
                            onSelect={() => onOpen({ kind: "remind", agent: a })}
                        >
                            <BellPlus size={14} /> Send reminder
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
                        {!verified && (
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
                    </DropdownMenuContent>
                </DropdownMenu>
            }
            buttons
            actions={
                <>
                    <CardAction href={`/agents/${a.id}`}>
                        <Eye aria-hidden="true" /> View Work
                    </CardAction>
                    <CardAction onClick={() => onOpen({ kind: "edit", agent: a })}>
                        <Pencil aria-hidden="true" /> Edit Agent
                    </CardAction>
                    <CardAction danger={active} onClick={toggle}>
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
                            Cancel
                        </Button>
                        <Button disabled={form.processing}>Send invitation</Button>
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
                                Cancel
                            </Button>
                            <Button disabled={!quote || loading || paying} onClick={confirm}>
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
