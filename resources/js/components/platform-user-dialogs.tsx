import { router, useForm } from '@inertiajs/react';
import {
    Armchair,
    Building2,
    CreditCard,
    Eye,
    EyeOff,
    KeyRound,
    Minus,
    Plus,
    ShieldCheck,
    Sparkles,
    Trash2,
    UserCog,
    UserPlus,
    UserRound,
    Wallet,
} from 'lucide-react';
import { useState, type FormEvent, type ReactNode } from 'react';
import { Button } from '@/components/ui/button';
import {
    Dialog,
    DialogContent,
    DialogDescription,
    DialogHeader,
    DialogTitle,
} from '@/components/ui/dialog';
import { money } from '@/components/billing-ui';
import { timestamp } from '@/components/platform-ui';
import { Input } from '@/components/ui/input';
import { Field } from '@/components/workspace';
import '../../css/customer-dialogs.css';
import '../../css/platform-users.css';

export type Seats = {
    plan: string | null;
    plan_id: string | null;
    plan_users: number;
    extra: number;
    limit: number | null;
    used: number;
    /** Extra seats no Admin holds; anyone in the organization can use them. */
    unassigned: number;
    /** Plan seats plus unassigned extra seats, and the accounts using them. */
    shared_limit: number | null;
    shared_used: number;
    admins: SeatAdmin[];
};

/** An Admin, the extra seats held for their agents, and how many agents they have. */
export type SeatAdmin = {
    id: number;
    name: string;
    email: string;
    extra: number;
    agents: number;
};

type MeterSeats = Pick<
    Seats,
    'plan' | 'plan_users' | 'extra' | 'limit' | 'used'
>;

export type Workspace = {
    id: string;
    name: string;
    seats: Seats;
    branches: { id: string; name: string }[];
};

/** A plan on sale, with the total payable (in sen) for each billing cycle offered. */
export type PlanOffer = {
    id: string;
    name: string;
    limits: { users: number; agents: number; branches: number };
    totals: { monthly?: number; yearly?: number };
};

export type DirectoryUser = {
    id: number;
    /** Role-based user ID, such as AG-26-0001. */
    user_code: string | null;
    name: string;
    email: string;
    phone?: string | null;
    avatar?: string | null;
    account_status: string;
    platform_role: string | null;
    workspace_role: 'admin' | 'agent' | null;
    is_owner: number | boolean;
    /** Users page only: agents working under this Admin. */
    agent_count?: number | null;
    /** Users page only: an agent's supervisor, and the Admin above them. */
    reports_to?: { name: string | null; admin: string | null } | null;
    company_name: string | null;
    organisation_id: string | null;
    workspace_status: string | null;
    subscription_status: string | null;
    created_at: string;
    last_login_at: string | null;
};

/** Subscribers page only: the plan, seats and payment behind an account. */
export type Subscriber = DirectoryUser & {
    phone: string | null;
    subscription_id: string | null;
    plan: string | null;
    cycle: string | null;
    /** Total of the subscription order, in sen. */
    price: number | null;
    period_start: string | null;
    period_end: string | null;
    /** End of a renewal that is already paid, if there is one. */
    renewed_until: string | null;
    cancel_at_period_end: number | boolean | null;
    is_test: number | boolean | null;
    subscription_paid: number | boolean;
    seats: Seats | null;
    latest_payment: {
        amount: number;
        status: string;
        provider: string;
        verified_at: string | null;
        created_at: string;
        invoice_id: string | null;
        invoice_number: string | null;
    } | null;
};

export const workspaceRoleLabels: Record<string, string> = {
    admin: 'Admin',
    agent: 'Agent',
};

export const words = (value: string) =>
    value.replaceAll('_', ' ').replace(/^./, (c) => c.toUpperCase());

export const initials = (name: string) =>
    name
        .trim()
        .split(/\s+/)
        .slice(0, 2)
        .map((n) => n[0]?.toUpperCase())
        .join('');

export const roleLabel = (user: DirectoryUser) =>
    user.platform_role === 'super_admin'
        ? 'Super Admin'
        : user.workspace_role
          ? workspaceRoleLabels[user.workspace_role]
          : 'Subscriber';

// Workspace owners hold the subscription, so they are not deleted from here.
export const deletable = (user: DirectoryUser) =>
    user.platform_role !== 'super_admin' &&
    user.workspace_role !== null &&
    !user.is_owner;

const statusTone: Record<string, string> = {
    active: 'active',
    ready: 'active',
    pending_verification: 'pending',
    pending_payment: 'pending',
    pending_registration: 'pending',
    provisioning: 'pending',
    past_due: 'pending',
    suspended: 'expired',
    expired: 'expired',
    cancelled: 'expired',
    paid: 'active',
    pending: 'pending',
    processing: 'pending',
    failed: 'expired',
    refunded: 'expired',
};

/** Days until a database (UTC) timestamp, rounded up; zero or less once it has passed. */
export const daysLeft = (value: string) =>
    Math.ceil(
        (new Date(
            value.includes('T') ? value : value.replace(' ', 'T') + 'Z',
        ).getTime() -
            Date.now()) /
            86400000,
    );

/** Coloured status pill, the same as the workspace tables use. */
export function StatusPill({ value }: { value: string | null }) {
    const text = value ?? 'not_recorded';
    return (
        <span
            className={`hq-status hq-product-status hq-status-${statusTone[text] ?? 'muted'}`}
        >
            <span className="hq-status-dot" aria-hidden="true" />
            {words(text)}
        </span>
    );
}

export function RoleBadge({ user }: { user: DirectoryUser }) {
    const role =
        user.platform_role === 'super_admin'
            ? 'super-admin'
            : (user.workspace_role ?? 'none');
    return (
        <span className={`hq-badge hq-role-badge hq-role-${role}`}>
            {role === 'super-admin' && (
                <ShieldCheck size={11} aria-hidden="true" />
            )}
            {roleLabel(user)}
            {user.is_owner && role === 'admin' ? ' · Owner' : ''}
        </span>
    );
}

function DialogHead({
    icon,
    title,
    children,
    danger = false,
}: {
    icon: ReactNode;
    title: ReactNode;
    children: ReactNode;
    danger?: boolean;
}) {
    return (
        <DialogHeader className="hq-dialog-head">
            <span
                className={`hq-dialog-icon ${danger ? 'hq-dialog-icon-danger' : ''}`}
                aria-hidden="true"
            >
                {icon}
            </span>
            <div>
                <DialogTitle>{title}</DialogTitle>
                <DialogDescription>{children}</DialogDescription>
            </div>
        </DialogHeader>
    );
}

function Section({
    icon,
    title,
    children,
}: {
    icon: ReactNode;
    title: string;
    children: ReactNode;
}) {
    return (
        <section className="hq-form-section">
            <header>
                {icon}
                <h3>{title}</h3>
            </header>
            {children}
        </section>
    );
}

/** Seat usage for a workspace: plan seats, extra paid seats and what is left. */
export function SeatMeter({
    seats,
    extra = seats.extra,
}: {
    seats: MeterSeats;
    extra?: number;
}) {
    const limit = seats.limit === null ? null : seats.plan_users + extra;
    const full = limit !== null && seats.used >= limit;
    const over = limit !== null && seats.used > limit;
    const percent = limit ? Math.min(100, (seats.used / limit) * 100) : 0;
    return (
        <div
            className="hq-seat-meter"
            data-state={over ? 'over' : full ? 'full' : 'ok'}
        >
            <div className="hq-seat-meter-head">
                <span>{seats.plan ?? 'No active plan'}</span>
                <strong>
                    {limit === null
                        ? `${seats.used} account${seats.used === 1 ? '' : 's'} · no seat limit`
                        : `${seats.used} / ${limit} accounts used`}
                </strong>
            </div>
            {limit !== null && (
                <>
                    <div
                        className="hq-seat-bar"
                        role="progressbar"
                        aria-label="Accounts used"
                        aria-valuemin={0}
                        aria-valuemax={limit}
                        aria-valuenow={seats.used}
                    >
                        <span style={{ width: `${percent}%` }} />
                    </div>
                    <dl className="hq-seat-breakdown">
                        <div>
                            <dt>Plan seats</dt>
                            <dd>{seats.plan_users}</dd>
                        </div>
                        <div>
                            <dt>Extra seats</dt>
                            <dd>{extra}</dd>
                        </div>
                        <div>
                            <dt>Available</dt>
                            <dd>{Math.max(0, limit - seats.used)}</dd>
                        </div>
                    </dl>
                </>
            )}
        </div>
    );
}

/** A readable random password: letters, digits and a symbol, 14 characters. */
function generatePassword() {
    const sets = [
        'ABCDEFGHJKLMNPQRSTUVWXYZ',
        'abcdefghijkmnopqrstuvwxyz',
        '23456789',
        '!@#$%&*?',
    ];
    const all = sets.join('');
    const random = (max: number) =>
        crypto.getRandomValues(new Uint32Array(1))[0] % max;
    const pick = (chars: string) => chars[random(chars.length)];
    // One of each kind, then random characters, then shuffled.
    const chars = [
        ...sets.map(pick),
        ...Array.from({ length: 10 }, () => pick(all)),
    ];
    for (let i = chars.length - 1; i > 0; i--) {
        const j = random(i + 1);
        [chars[i], chars[j]] = [chars[j], chars[i]];
    }
    return chars.join('');
}

type Cycle = keyof PlanOffer['totals'];

/**
 * Super Admin form for adding an Admin: either with a new organization on the plan they paid
 * for, or in an existing one that keeps its plan or moves to a different paid plan.
 */
export function AddUserDialog({
    open,
    onOpenChange,
    workspaces,
    plans,
    billingReady,
}: {
    open: boolean;
    onOpenChange: (open: boolean) => void;
    workspaces: Workspace[];
    plans: PlanOffer[];
    billingReady: boolean;
}) {
    const form = useForm({
        workspace: (workspaces.length ? 'existing' : 'new') as
            | 'existing'
            | 'new',
        company_name: '',
        plan_id: '',
        cycle: 'monthly' as Cycle,
        reference: '',
        name: '',
        email: '',
        organisation_id: workspaces[0]?.id ?? '',
        branch_id: workspaces[0]?.branches[0]?.id ?? '',
        password: '',
        password_confirmation: '',
    });
    const [showPassword, setShowPassword] = useState(false);
    const workspace = workspaces.find(
        (w) => w.id === form.data.organisation_id,
    );
    const branches = workspace?.branches ?? [];
    const isNew = form.data.workspace === 'new';
    const canSell = billingReady && plans.length > 0;
    const offers = isNew
        ? plans
        : plans.filter((p) => p.id !== workspace?.seats.plan_id);
    const plan = offers.find((p) => p.id === form.data.plan_id);
    const cycles = plan ? (Object.keys(plan.totals) as Cycle[]) : [];
    const amount = plan?.totals[form.data.cycle];
    // Seats follow the chosen plan; without one, the organization's current plan. A new Admin
    // can only take a shared seat, so extra seats held for an Admin's agents are left out.
    const sharedExtra = isNew ? 0 : (workspace?.seats.unassigned ?? 0);
    const heldSeats = isNew ? 0 : (workspace?.seats.extra ?? 0) - sharedExtra;
    const seats: MeterSeats | undefined = plan
        ? {
              plan: plan.name,
              plan_users: plan.limits.users,
              extra: sharedExtra,
              limit: plan.limits.users + sharedExtra,
              used: isNew ? 0 : (workspace?.seats.shared_used ?? 0),
          }
        : isNew || !workspace
          ? undefined
          : {
                ...workspace.seats,
                extra: sharedExtra,
                limit: workspace.seats.shared_limit,
                used: workspace.seats.shared_used,
            };
    const full = seats?.limit != null && seats.used >= seats.limit;
    const left =
        seats?.limit != null ? Math.max(0, seats.limit - seats.used - 1) : null;
    const choosePlan = (id: string) => {
        const next = plans.find((p) => p.id === id);
        form.clearErrors('plan_id', 'cycle', 'reference');
        form.setData((data) => ({
            ...data,
            plan_id: id,
            cycle:
                next && !next.totals[data.cycle]
                    ? (Object.keys(next.totals)[0] as Cycle)
                    : data.cycle,
        }));
    };
    const chooseWorkspace = (value: 'existing' | 'new') => {
        form.clearErrors();
        form.setData((data) => ({ ...data, workspace: value, plan_id: '' }));
    };
    const close = (value: boolean) => {
        if (form.processing) return;
        if (!value) {
            form.reset();
            form.clearErrors();
            setShowPassword(false);
        }
        onOpenChange(value);
    };
    const submit = (event: FormEvent) => {
        event.preventDefault();
        form.transform((data) => ({
            ...data,
            plan_id: plan?.id ?? '',
            cycle: plan ? data.cycle : '',
            reference: plan ? data.reference : '',
            amount: amount ?? '',
        }));
        form.post('/platform/users', {
            preserveScroll: true,
            onSuccess: () => close(false),
        });
    };
    return (
        <Dialog open={open} onOpenChange={close}>
            <DialogContent className="hq-dialog hq-customer-dialog">
                <DialogHead icon={<UserPlus size={18} />} title="Add Admin">
                    Choose the organization and the plan this Admin pays for.
                    They use one seat and verify their email before signing in.
                    Fields marked * are required.
                </DialogHead>
                <form onSubmit={submit} className="hq-customer-form">
                    <Section
                        icon={<Building2 size={15} aria-hidden="true" />}
                        title="Organization"
                    >
                        <div
                            className="hq-choice"
                            role="radiogroup"
                            aria-label="Organization type"
                        >
                            {(
                                [
                                    [
                                        'existing',
                                        'Existing organization',
                                        'Add another Admin, and change the plan if needed',
                                    ],
                                    [
                                        'new',
                                        'New organization',
                                        'Create a workspace on the plan they paid for',
                                    ],
                                ] as const
                            ).map(([value, label, hint]) => (
                                <label key={value}>
                                    <input
                                        type="radio"
                                        name="workspace"
                                        value={value}
                                        checked={form.data.workspace === value}
                                        disabled={
                                            value === 'existing' &&
                                            workspaces.length === 0
                                        }
                                        onChange={() => chooseWorkspace(value)}
                                    />
                                    <span>
                                        <strong>{label}</strong>
                                        <small>{hint}</small>
                                    </span>
                                </label>
                            ))}
                        </div>
                        <div className="hq-grid-form">
                            {isNew ? (
                                <div className="hq-span-2">
                                    <Field
                                        name="company_name"
                                        label="Company name"
                                        required
                                        error={form.errors.company_name}
                                    >
                                        <Input
                                            id="company_name"
                                            required
                                            maxLength={255}
                                            placeholder="e.g. Rahman Travel Sdn Bhd"
                                            value={form.data.company_name}
                                            onChange={(e) =>
                                                form.setData(
                                                    'company_name',
                                                    e.target.value,
                                                )
                                            }
                                        />
                                    </Field>
                                </div>
                            ) : (
                                <>
                                    <Field
                                        name="organisation_id"
                                        label="Organization"
                                        required
                                        error={form.errors.organisation_id}
                                    >
                                        <select
                                            id="organisation_id"
                                            required
                                            value={form.data.organisation_id}
                                            onChange={(e) => {
                                                const org = workspaces.find(
                                                    (w) =>
                                                        w.id === e.target.value,
                                                );
                                                form.clearErrors();
                                                form.setData((data) => ({
                                                    ...data,
                                                    organisation_id:
                                                        e.target.value,
                                                    plan_id: '',
                                                    branch_id:
                                                        org?.branches[0]?.id ??
                                                        '',
                                                }));
                                            }}
                                        >
                                            {workspaces.map((w) => (
                                                <option key={w.id} value={w.id}>
                                                    {w.name}
                                                </option>
                                            ))}
                                        </select>
                                    </Field>
                                    <Field
                                        name="branch_id"
                                        label="Branch"
                                        required
                                        error={form.errors.branch_id}
                                    >
                                        <select
                                            id="branch_id"
                                            required
                                            value={form.data.branch_id}
                                            onChange={(e) =>
                                                form.setData(
                                                    'branch_id',
                                                    e.target.value,
                                                )
                                            }
                                        >
                                            {branches.map((b) => (
                                                <option key={b.id} value={b.id}>
                                                    {b.name}
                                                </option>
                                            ))}
                                        </select>
                                    </Field>
                                </>
                            )}
                        </div>
                    </Section>
                    <Section
                        icon={<CreditCard size={15} aria-hidden="true" />}
                        title="Plan and seats"
                    >
                        <div className="hq-grid-form">
                            <div className={plan ? '' : 'hq-span-2'}>
                                <Field
                                    name="plan_id"
                                    label="Plan"
                                    required={isNew}
                                    error={form.errors.plan_id}
                                >
                                    <select
                                        id="plan_id"
                                        required={isNew}
                                        value={form.data.plan_id}
                                        onChange={(e) =>
                                            choosePlan(e.target.value)
                                        }
                                    >
                                        <option value="">
                                            {isNew
                                                ? 'Choose the plan they paid for'
                                                : workspace?.seats.plan
                                                  ? `Keep current plan: ${workspace.seats.plan}`
                                                  : 'No active plan (add without one)'}
                                        </option>
                                        {offers.map((p) => (
                                            <option
                                                key={p.id}
                                                value={p.id}
                                                disabled={!billingReady}
                                            >
                                                {isNew ? '' : 'Change to: '}
                                                {p.name} ({p.limits.users}{' '}
                                                seats)
                                            </option>
                                        ))}
                                    </select>
                                </Field>
                            </div>
                            {plan && (
                                <>
                                    <Field
                                        name="cycle"
                                        label="Billing cycle"
                                        required
                                        error={form.errors.cycle}
                                    >
                                        <select
                                            id="cycle"
                                            required
                                            value={form.data.cycle}
                                            onChange={(e) =>
                                                form.setData(
                                                    'cycle',
                                                    e.target.value as Cycle,
                                                )
                                            }
                                        >
                                            {cycles.map((c) => (
                                                <option key={c} value={c}>
                                                    {words(c)} ·{' '}
                                                    {money(plan.totals[c] ?? 0)}
                                                </option>
                                            ))}
                                        </select>
                                    </Field>
                                    <Field
                                        name="reference"
                                        label="Payment reference"
                                        required
                                        error={form.errors.reference}
                                    >
                                        <Input
                                            id="reference"
                                            required
                                            maxLength={180}
                                            placeholder="Bank transfer or receipt no."
                                            value={form.data.reference}
                                            onChange={(e) =>
                                                form.setData(
                                                    'reference',
                                                    e.target.value,
                                                )
                                            }
                                        />
                                    </Field>
                                    <div className="hq-seat-total">
                                        <span>Amount paid</span>
                                        <strong>{money(amount ?? 0)}</strong>
                                    </div>
                                </>
                            )}
                            <div className="hq-span-2">
                                {seats ? (
                                    <SeatMeter seats={seats} />
                                ) : (
                                    canSell && (
                                        <p className="hq-dialog-note">
                                            Choose a plan to see its seats.
                                        </p>
                                    )
                                )}
                                {full ? (
                                    <p className="hq-seat-warning" role="alert">
                                        No shared seat is left for this Admin.
                                        Choose a larger plan.
                                    </p>
                                ) : (
                                    left !== null && (
                                        <p className="hq-seat-note">
                                            This Admin uses 1 seat, leaving{' '}
                                            {left} available.
                                        </p>
                                    )
                                )}
                                {heldSeats > 0 && (
                                    <p className="hq-seat-note">
                                        {heldSeats} extra seat
                                        {heldSeats === 1 ? '' : 's'} held for
                                        particular Admins&apos; agents{' '}
                                        {heldSeats === 1 ? 'is' : 'are'} not
                                        counted here.
                                    </p>
                                )}
                                {plan && (
                                    <p className="hq-seat-note">
                                        The payment is recorded as paid and an
                                        invoice is issued.
                                        {!isNew &&
                                            workspace?.seats.plan &&
                                            ` The plan changes for everyone in ${workspace.name} straight away. Time left on the current plan is not credited, and any agent slots bought with it end too.`}
                                    </p>
                                )}
                                {!canSell && (
                                    <p
                                        className="hq-seat-warning"
                                        role="status"
                                    >
                                        {plans.length === 0
                                            ? 'No plans are on sale yet. Add one under Plans to choose it here.'
                                            : 'Complete System Configuration (invoice issuer and approved policies) before recording plan payments.'}
                                    </p>
                                )}
                            </div>
                        </div>
                    </Section>
                    <Section
                        icon={<UserRound size={15} aria-hidden="true" />}
                        title="Account details"
                    >
                        <div className="hq-grid-form">
                            <Field
                                name="name"
                                label="Full name"
                                required
                                error={form.errors.name}
                            >
                                <Input
                                    id="name"
                                    required
                                    maxLength={255}
                                    placeholder="e.g. Aisyah Rahman"
                                    value={form.data.name}
                                    onChange={(e) =>
                                        form.setData('name', e.target.value)
                                    }
                                />
                            </Field>
                            <Field
                                name="email"
                                label="Email"
                                required
                                error={form.errors.email}
                            >
                                <Input
                                    id="email"
                                    type="email"
                                    required
                                    maxLength={255}
                                    placeholder="name@company.com"
                                    value={form.data.email}
                                    onChange={(e) =>
                                        form.setData(
                                            'email',
                                            e.target.value.toLowerCase(),
                                        )
                                    }
                                />
                            </Field>
                        </div>
                    </Section>
                    <Section
                        icon={<KeyRound size={15} aria-hidden="true" />}
                        title="Temporary password"
                    >
                        <div className="hq-grid-form">
                            <Field
                                name="password"
                                label="Password"
                                required
                                error={form.errors.password}
                            >
                                <div className="hq-password-input">
                                    <Input
                                        id="password"
                                        type={
                                            showPassword ? 'text' : 'password'
                                        }
                                        required
                                        autoComplete="new-password"
                                        value={form.data.password}
                                        onChange={(e) =>
                                            form.setData(
                                                'password',
                                                e.target.value,
                                            )
                                        }
                                    />
                                    <button
                                        type="button"
                                        aria-label={
                                            showPassword
                                                ? 'Hide password'
                                                : 'Show password'
                                        }
                                        onClick={() =>
                                            setShowPassword((v) => !v)
                                        }
                                    >
                                        {showPassword ? (
                                            <EyeOff size={15} />
                                        ) : (
                                            <Eye size={15} />
                                        )}
                                    </button>
                                </div>
                            </Field>
                            <Field
                                name="password_confirmation"
                                label="Confirm password"
                                required
                                error={form.errors.password_confirmation}
                            >
                                <Input
                                    id="password_confirmation"
                                    type={showPassword ? 'text' : 'password'}
                                    required
                                    autoComplete="new-password"
                                    value={form.data.password_confirmation}
                                    onChange={(e) =>
                                        form.setData(
                                            'password_confirmation',
                                            e.target.value,
                                        )
                                    }
                                />
                            </Field>
                        </div>
                        <div className="hq-password-help">
                            <Button
                                type="button"
                                variant="outline"
                                size="sm"
                                onClick={() => {
                                    const password = generatePassword();
                                    form.setData((data) => ({
                                        ...data,
                                        password,
                                        password_confirmation: password,
                                    }));
                                    setShowPassword(true);
                                }}
                            >
                                <Sparkles size={13} />
                                Generate password
                            </Button>
                            <span>
                                Share it with the new Admin privately. They can
                                change it in their profile settings.
                            </span>
                        </div>
                    </Section>
                    <div className="hq-form-footer">
                        <Button
                            type="button"
                            variant="outline"
                            disabled={form.processing}
                            onClick={() => close(false)}
                        >
                            Cancel
                        </Button>
                        <Button
                            type="submit"
                            className="hq-gold-button"
                            disabled={
                                form.processing || full || (isNew && !canSell)
                            }
                        >
                            <UserPlus size={14} />
                            {form.processing ? 'Adding…' : 'Add Admin'}
                        </Button>
                    </div>
                </form>
            </DialogContent>
        </Dialog>
    );
}

/** Extra seats an Admin holds, or the shared ones when no Admin is chosen. */
const heldBy = (workspace: Workspace | undefined, adminId: string) =>
    adminId
        ? (workspace?.seats.admins.find((a) => String(a.id) === adminId)
              ?.extra ?? 0)
        : (workspace?.seats.unassigned ?? 0);

const firstAdmin = (workspace: Workspace | undefined) =>
    String(workspace?.seats.admins[0]?.id ?? '');

/** Super Admin form for the extra paid seats one Admin holds for their own agents. */
export function ManageSeatsDialog({
    open,
    onOpenChange,
    workspaces,
}: {
    open: boolean;
    onOpenChange: (open: boolean) => void;
    workspaces: Workspace[];
}) {
    const first = workspaces[0];
    const form = useForm({
        organisation_id: first?.id ?? '',
        admin_user_id: firstAdmin(first),
        extra_user_seats: heldBy(first, firstAdmin(first)),
        reason: '',
    });
    const workspace = workspaces.find(
        (w) => w.id === form.data.organisation_id,
    );
    const admin = workspace?.seats.admins.find(
        (a) => String(a.id) === form.data.admin_user_id,
    );
    const current = heldBy(workspace, form.data.admin_user_id);
    const extra = Number(form.data.extra_user_seats || 0);
    const total = (workspace?.seats.extra ?? 0) - current + extra;
    // Seats in use cannot be taken away: their agents would no longer fit in the shared seats.
    const sharedFree =
        workspace?.seats.shared_limit == null
            ? Infinity
            : workspace.seats.shared_limit - workspace.seats.shared_used;
    const inUse = admin ? Math.min(admin.agents, current) : current;
    const minimum = Math.min(current, Math.max(0, inUse - sharedFree));
    const choose = (organisation: string, adminId: string) => {
        const next = workspaces.find((w) => w.id === organisation);
        form.clearErrors();
        form.setData((data) => ({
            ...data,
            organisation_id: organisation,
            admin_user_id: adminId,
            extra_user_seats: heldBy(next, adminId),
        }));
    };
    const close = (value: boolean) => {
        if (form.processing) return;
        if (!value) {
            form.reset();
            form.clearErrors();
        }
        onOpenChange(value);
    };
    const submit = (event: FormEvent) => {
        event.preventDefault();
        form.transform(({ admin_user_id, extra_user_seats, reason }) => ({
            admin_user_id,
            extra_user_seats,
            reason,
        }));
        form.post(
            `/platform/organizations/${form.data.organisation_id}/seats`,
            { preserveScroll: true, onSuccess: () => close(false) },
        );
    };
    const changed = workspace && extra !== current;
    return (
        <Dialog open={open} onOpenChange={close}>
            <DialogContent className="hq-dialog hq-customer-dialog">
                <DialogHead icon={<Armchair size={18} />} title="Manage seats">
                    Plan seats are shared by the whole organization. Extra seats
                    belong to the Admin who pays for them and are only for the
                    agents who report to that Admin.
                </DialogHead>
                {workspaces.length === 0 ? (
                    <p className="hq-dialog-note">
                        No active organization is available yet.
                    </p>
                ) : (
                    <form onSubmit={submit} className="hq-customer-form">
                        <Section
                            icon={<Building2 size={15} aria-hidden="true" />}
                            title="Workspace"
                        >
                            <div className="hq-grid-form">
                                <Field
                                    name="seats_organisation"
                                    label="Organization"
                                    required
                                >
                                    <select
                                        id="seats_organisation"
                                        required
                                        value={form.data.organisation_id}
                                        onChange={(e) =>
                                            choose(
                                                e.target.value,
                                                firstAdmin(
                                                    workspaces.find(
                                                        (w) =>
                                                            w.id ===
                                                            e.target.value,
                                                    ),
                                                ),
                                            )
                                        }
                                    >
                                        {workspaces.map((w) => (
                                            <option key={w.id} value={w.id}>
                                                {w.name}
                                            </option>
                                        ))}
                                    </select>
                                </Field>
                                <Field
                                    name="admin_user_id"
                                    label="Admin"
                                    required
                                    error={form.errors.admin_user_id}
                                >
                                    <select
                                        id="admin_user_id"
                                        value={form.data.admin_user_id}
                                        onChange={(e) =>
                                            choose(
                                                form.data.organisation_id,
                                                e.target.value,
                                            )
                                        }
                                    >
                                        {workspace?.seats.admins.map((a) => (
                                            <option key={a.id} value={a.id}>
                                                {a.name} ({a.email})
                                            </option>
                                        ))}
                                        {workspace &&
                                            (workspace.seats.unassigned > 0 ||
                                                workspace.seats.admins
                                                    .length === 0) && (
                                                <option value="">
                                                    {workspace.seats
                                                        .unassigned > 0
                                                        ? `No Admin: ${workspace.seats.unassigned} shared extra seat(s)`
                                                        : 'No Admin in this organization yet'}
                                                </option>
                                            )}
                                    </select>
                                </Field>
                                {workspace && (
                                    <div className="hq-span-2">
                                        <SeatMeter
                                            seats={workspace.seats}
                                            extra={total}
                                        />
                                        <p className="hq-seat-note">
                                            {admin
                                                ? `${admin.name} holds ${admin.extra} extra seat(s) and has ${admin.agents} agent(s).`
                                                : 'Shared extra seats can only be reduced here. To give them to an Admin, reduce them first, then choose that Admin.'}
                                        </p>
                                    </div>
                                )}
                            </div>
                        </Section>
                        <Section
                            icon={<Armchair size={15} aria-hidden="true" />}
                            title="Extra paid seats"
                        >
                            <div className="hq-grid-form">
                                <Field
                                    name="extra_user_seats"
                                    label="Extra seats"
                                    required
                                    error={form.errors.extra_user_seats}
                                >
                                    <div className="hq-stepper">
                                        <button
                                            type="button"
                                            aria-label="Remove one seat"
                                            disabled={extra <= minimum}
                                            onClick={() =>
                                                form.setData(
                                                    'extra_user_seats',
                                                    Math.max(
                                                        minimum,
                                                        extra - 1,
                                                    ),
                                                )
                                            }
                                        >
                                            <Minus size={14} />
                                        </button>
                                        <Input
                                            id="extra_user_seats"
                                            type="number"
                                            required
                                            min={minimum}
                                            max={admin ? 100000 : current}
                                            value={form.data.extra_user_seats}
                                            onChange={(e) =>
                                                form.setData(
                                                    'extra_user_seats',
                                                    e.target.value === ''
                                                        ? 0
                                                        : Number(
                                                              e.target.value,
                                                          ),
                                                )
                                            }
                                        />
                                        <button
                                            type="button"
                                            aria-label="Add one seat"
                                            disabled={
                                                !admin && extra >= current
                                            }
                                            onClick={() =>
                                                form.setData(
                                                    'extra_user_seats',
                                                    extra + 1,
                                                )
                                            }
                                        >
                                            <Plus size={14} />
                                        </button>
                                    </div>
                                </Field>
                                <div className="hq-seat-total">
                                    <span>Total accounts after saving</span>
                                    <strong>
                                        {workspace?.seats.limit === null
                                            ? 'No active plan'
                                            : (workspace?.seats.plan_users ??
                                                  0) + total}
                                    </strong>
                                </div>
                                <div className="hq-span-2">
                                    <Field
                                        name="seats_reason"
                                        label="Payment reference or reason"
                                        required
                                        error={form.errors.reason}
                                    >
                                        <textarea
                                            id="seats_reason"
                                            required
                                            maxLength={2000}
                                            placeholder="e.g. Paid for 2 extra accounts · INV-00001234"
                                            value={form.data.reason}
                                            onChange={(e) =>
                                                form.setData(
                                                    'reason',
                                                    e.target.value,
                                                )
                                            }
                                        />
                                    </Field>
                                </div>
                            </div>
                        </Section>
                        <div className="hq-form-footer">
                            <Button
                                type="button"
                                variant="outline"
                                disabled={form.processing}
                                onClick={() => close(false)}
                            >
                                Cancel
                            </Button>
                            <Button
                                type="submit"
                                className="hq-gold-button"
                                disabled={form.processing || !changed}
                            >
                                <Armchair size={14} />
                                {form.processing ? 'Saving…' : 'Save seats'}
                            </Button>
                        </div>
                    </form>
                )}
            </DialogContent>
        </Dialog>
    );
}

const subscriptionActions: Record<string, { label: string; warning: string }> =
    {
        suspend: {
            label: 'Suspend subscription',
            warning:
                'The whole organization loses paid access until the subscription is reactivated.',
        },
        reactivate: {
            label: 'Reactivate subscription',
            warning:
                'Paid access returns until the end of the current paid period.',
        },
        cancel: {
            label: 'Cancel at period end',
            warning:
                'The subscription is marked to end with the paid period. No customer data is deleted.',
        },
    };

/** Suspend, reactivate or cancel a paid subscription that has not ended yet. */
function SubscriptionActions({ user }: { user: Subscriber }) {
    const actions = [
        user.subscription_status === 'active' ? 'suspend' : 'reactivate',
        ...(user.cancel_at_period_end ? [] : ['cancel']),
    ];
    const form = useForm({ action: '', reason: '' });
    const [confirming, setConfirming] = useState(false);
    const submit = (event: FormEvent) => {
        event.preventDefault();
        if (!confirming) {
            setConfirming(true);
            return;
        }
        form.post(`/platform/subscriptions/${user.subscription_id}/state`, {
            preserveScroll: true,
            onFinish: () => setConfirming(false),
        });
    };
    return (
        <form onSubmit={submit} className="hq-grid-form hq-subscription-form">
            <Field
                name="subscription_action"
                label="Change subscription"
                required
                error={form.errors.action}
            >
                <select
                    id="subscription_action"
                    required
                    value={form.data.action}
                    onChange={(e) => {
                        setConfirming(false);
                        form.setData('action', e.target.value);
                    }}
                >
                    <option value="">Choose an action</option>
                    {actions.map((action) => (
                        <option key={action} value={action}>
                            {subscriptionActions[action].label}
                        </option>
                    ))}
                </select>
            </Field>
            <Field
                name="subscription_reason"
                label="Reason"
                required
                error={form.errors.reason}
            >
                <Input
                    id="subscription_reason"
                    required
                    maxLength={2000}
                    placeholder="Why is the subscription changing?"
                    value={form.data.reason}
                    onChange={(e) => {
                        setConfirming(false);
                        form.setData('reason', e.target.value);
                    }}
                />
            </Field>
            <div className="hq-span-2 hq-access-actions">
                {confirming && (
                    <>
                        <span role="alert">
                            {subscriptionActions[form.data.action]?.warning}
                        </span>
                        <Button
                            type="button"
                            variant="outline"
                            size="sm"
                            onClick={() => setConfirming(false)}
                        >
                            Go back
                        </Button>
                    </>
                )}
                <Button
                    type="submit"
                    variant={confirming ? 'default' : 'outline'}
                    size="sm"
                    disabled={form.processing || !form.data.action}
                >
                    {form.processing
                        ? 'Saving…'
                        : confirming
                          ? 'Confirm subscription change'
                          : 'Update subscription'}
                </Button>
            </div>
        </form>
    );
}

/** What a subscriber bought, the seats in use and their latest payment. */
function SubscriptionDetails({ user }: { user: Subscriber }) {
    const payment = user.latest_payment;
    const manageable =
        Boolean(user.subscription_paid) &&
        user.period_end !== null &&
        daysLeft(user.period_end) > 0 &&
        ['active', 'suspended', 'past_due'].includes(
            user.subscription_status ?? '',
        );
    return (
        <>
            <Section
                icon={<CreditCard size={15} aria-hidden="true" />}
                title="Subscription"
            >
                {user.subscription_id ? (
                    <dl className="hq-detail-grid">
                        <div>
                            <dt>Plan</dt>
                            <dd>
                                {user.plan ?? 'Not recorded'}
                                {user.is_test ? ' (Test)' : ''}
                            </dd>
                        </div>
                        <div>
                            <dt>Price</dt>
                            <dd>
                                {user.price === null
                                    ? 'Not recorded'
                                    : money(Number(user.price))}
                                {user.cycle && ` · ${words(user.cycle)}`}
                            </dd>
                        </div>
                        <div>
                            <dt>Paid period</dt>
                            <dd>
                                {user.period_end
                                    ? `${timestamp(user.period_start)} – ${timestamp(user.period_end)}`
                                    : 'Not started'}
                            </dd>
                        </div>
                        <div>
                            <dt>At period end</dt>
                            <dd>
                                {!user.period_end
                                    ? '—'
                                    : daysLeft(user.period_end) <= 0
                                      ? 'Ended'
                                      : user.renewed_until
                                        ? `Renewed until ${timestamp(user.renewed_until)}`
                                        : user.cancel_at_period_end
                                          ? 'Cancellation scheduled'
                                          : 'Ends unless renewed'}
                            </dd>
                        </div>
                    </dl>
                ) : (
                    <p className="hq-dialog-note">
                        This subscriber registered but has not ordered a plan.
                    </p>
                )}
                {user.seats && (
                    <div className="hq-detail-block">
                        <SeatMeter seats={user.seats} />
                    </div>
                )}
                {manageable && <SubscriptionActions user={user} />}
            </Section>
            <Section
                icon={<Wallet size={15} aria-hidden="true" />}
                title="Latest payment"
            >
                {payment ? (
                    <dl className="hq-detail-grid">
                        <div>
                            <dt>Amount</dt>
                            <dd>
                                {money(Number(payment.amount))}
                                {payment.provider === 'dummy' ? ' (Test)' : ''}
                            </dd>
                        </div>
                        <div>
                            <dt>Status</dt>
                            <dd>
                                <StatusPill value={payment.status} />
                            </dd>
                        </div>
                        <div>
                            <dt>Date</dt>
                            <dd>
                                {timestamp(
                                    payment.verified_at ?? payment.created_at,
                                    true,
                                )}
                            </dd>
                        </div>
                        <div>
                            <dt>Invoice</dt>
                            <dd className="hq-detail-id">
                                {payment.invoice_id ? (
                                    <a
                                        className="hq-detail-link"
                                        href={`/platform/billing/invoices/${payment.invoice_id}?view=1`}
                                        target="_blank"
                                        rel="noreferrer"
                                    >
                                        {payment.invoice_number}
                                        <span className="sr-only">
                                            {' '}
                                            (opens in a new tab)
                                        </span>
                                    </a>
                                ) : (
                                    'Not issued'
                                )}
                            </dd>
                        </div>
                    </dl>
                ) : (
                    <p className="hq-dialog-note">No payment recorded yet.</p>
                )}
            </Section>
        </>
    );
}

/** Emails the subscriber a link to choose a new password. */
function PasswordResetButton({ user }: { user: DirectoryUser }) {
    const [confirming, setConfirming] = useState(false);
    const [sending, setSending] = useState(false);
    const send = () => {
        if (!confirming) {
            setConfirming(true);
            return;
        }
        router.post(
            `/platform/users/${user.id}/password-reset`,
            {},
            {
                preserveScroll: true,
                onStart: () => setSending(true),
                onFinish: () => {
                    setSending(false);
                    setConfirming(false);
                },
            },
        );
    };
    return (
        <div className="hq-access-actions hq-password-reset">
            <span role={confirming ? 'alert' : undefined}>
                {confirming
                    ? `Email a reset link to ${user.email}?`
                    : 'Email a link to choose a new password.'}
            </span>
            {confirming && (
                <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    disabled={sending}
                    onClick={() => setConfirming(false)}
                >
                    Cancel
                </Button>
            )}
            <Button
                type="button"
                variant={confirming ? 'default' : 'outline'}
                size="sm"
                disabled={sending}
                onClick={send}
            >
                <KeyRound size={13} />
                {sending
                    ? 'Sending…'
                    : confirming
                      ? 'Confirm and send'
                      : 'Send password reset'}
            </Button>
        </div>
    );
}

/** Account details, access control and deletion for one user. */
export function UserDetailsDialog({
    user,
    subscriber = null,
    onClose,
    onDelete,
}: {
    user: DirectoryUser | null;
    /** The same account with its plan and payment, on the Subscribers page. */
    subscriber?: Subscriber | null;
    onClose: () => void;
    onDelete: (user: DirectoryUser) => void;
}) {
    return (
        <Dialog
            open={user !== null}
            onOpenChange={(value) => {
                if (!value) onClose();
            }}
        >
            <DialogContent className="hq-dialog hq-customer-dialog hq-user-dialog">
                {user && (
                    <UserDetails
                        key={`${user.id}-${user.account_status}`}
                        user={user}
                        subscriber={subscriber}
                        onClose={onClose}
                        onDelete={onDelete}
                    />
                )}
            </DialogContent>
        </Dialog>
    );
}

function UserDetails({
    user,
    subscriber,
    onClose,
    onDelete,
}: {
    user: DirectoryUser;
    subscriber: Subscriber | null;
    onClose: () => void;
    onDelete: (user: DirectoryUser) => void;
}) {
    const superAdmin = user.platform_role === 'super_admin';
    const suspended = user.account_status === 'suspended';
    const form = useForm({
        status: suspended ? 'active' : 'suspended',
        reason: '',
    });
    const [confirming, setConfirming] = useState(false);
    const submit = (event: FormEvent) => {
        event.preventDefault();
        if (!confirming) {
            setConfirming(true);
            return;
        }
        form.post(`/platform/users/${user.id}/status`, {
            preserveScroll: true,
            onFinish: () => setConfirming(false),
        });
    };
    return (
        <>
            <DialogHeader className="hq-dialog-head">
                <span
                    className="hq-avatar hq-user-dialog-avatar"
                    aria-hidden="true"
                >
                    {initials(user.name)}
                </span>
                <div>
                    <DialogTitle>{user.name}</DialogTitle>
                    <DialogDescription>
                        {user.email}
                        <span className="hq-user-dialog-tags">
                            <RoleBadge user={user} />
                            <StatusPill value={user.account_status} />
                        </span>
                    </DialogDescription>
                </div>
            </DialogHeader>
            <div className="hq-customer-form">
                <Section
                    icon={<UserRound size={15} aria-hidden="true" />}
                    title="Account"
                >
                    <dl className="hq-detail-grid">
                        <div>
                            <dt>Account ID</dt>
                            <dd className="font-mono">
                                {user.user_code ?? `#${user.id}`}
                            </dd>
                        </div>
                        <div>
                            <dt>Role</dt>
                            <dd>{roleLabel(user)}</dd>
                        </div>
                        <div>
                            <dt>Last login</dt>
                            <dd>
                                {user.last_login_at
                                    ? timestamp(user.last_login_at, true)
                                    : 'Never'}
                            </dd>
                        </div>
                        <div>
                            <dt>Registered</dt>
                            <dd>{timestamp(user.created_at, true)}</dd>
                        </div>
                        {subscriber && (
                            <div>
                                <dt>Phone</dt>
                                <dd>{subscriber.phone || 'Not provided'}</dd>
                            </div>
                        )}
                    </dl>
                </Section>
                <Section
                    icon={<Building2 size={15} aria-hidden="true" />}
                    title="Workspace"
                >
                    <dl className="hq-detail-grid">
                        <div>
                            <dt>Organization</dt>
                            <dd>{user.company_name ?? 'Not linked'}</dd>
                        </div>
                        <div>
                            <dt>Workspace status</dt>
                            <dd>
                                {user.workspace_status ? (
                                    <StatusPill value={user.workspace_status} />
                                ) : (
                                    'Not provisioned'
                                )}
                            </dd>
                        </div>
                        <div>
                            <dt>Subscription</dt>
                            <dd>
                                {superAdmin ? (
                                    'Exempt'
                                ) : (
                                    <StatusPill
                                        value={user.subscription_status}
                                    />
                                )}
                            </dd>
                        </div>
                        <div>
                            <dt>Workspace ID</dt>
                            <dd className="hq-detail-id font-mono">
                                {user.organisation_id ?? 'Not provisioned'}
                            </dd>
                        </div>
                    </dl>
                </Section>
                {subscriber && (
                    <SubscriptionDetails
                        key={`${subscriber.subscription_id}-${subscriber.subscription_status}-${subscriber.cancel_at_period_end}`}
                        user={subscriber}
                    />
                )}
                {superAdmin ? (
                    <p className="hq-dialog-note">
                        <ShieldCheck size={14} aria-hidden="true" /> The
                        designated Super Admin is protected and cannot be
                        suspended or deleted.
                    </p>
                ) : (
                    <Section
                        icon={<UserCog size={15} aria-hidden="true" />}
                        title="Account access"
                    >
                        <form onSubmit={submit} className="hq-grid-form">
                            <Field
                                name="access_status"
                                label="Account availability"
                                required
                                error={form.errors.status}
                            >
                                <select
                                    id="access_status"
                                    value={form.data.status}
                                    onChange={(e) => {
                                        setConfirming(false);
                                        form.setData('status', e.target.value);
                                    }}
                                >
                                    <option value="active">
                                        Active · can sign in
                                    </option>
                                    <option value="suspended">
                                        Suspended · access blocked
                                    </option>
                                </select>
                            </Field>
                            <Field
                                name="access_reason"
                                label="Reason"
                                required
                                error={form.errors.reason}
                            >
                                <Input
                                    id="access_reason"
                                    required
                                    maxLength={2000}
                                    placeholder="Why is access changing?"
                                    value={form.data.reason}
                                    onChange={(e) => {
                                        setConfirming(false);
                                        form.setData('reason', e.target.value);
                                    }}
                                />
                            </Field>
                            <div className="hq-span-2 hq-access-actions">
                                {confirming ? (
                                    <>
                                        <span role="alert">
                                            {form.data.status === 'suspended'
                                                ? `${user.name} will be blocked from signing in until reactivated.`
                                                : `${user.name} will be able to sign in again. Email verification still applies.`}
                                        </span>
                                        <Button
                                            type="button"
                                            variant="outline"
                                            size="sm"
                                            onClick={() => setConfirming(false)}
                                        >
                                            Cancel
                                        </Button>
                                        <Button
                                            type="submit"
                                            size="sm"
                                            disabled={form.processing}
                                        >
                                            {form.processing
                                                ? 'Saving…'
                                                : 'Confirm change'}
                                        </Button>
                                    </>
                                ) : (
                                    <Button
                                        type="submit"
                                        variant="outline"
                                        size="sm"
                                        disabled={
                                            form.data.status ===
                                            user.account_status
                                        }
                                    >
                                        Update account status
                                    </Button>
                                )}
                            </div>
                        </form>
                        {subscriber && <PasswordResetButton user={user} />}
                    </Section>
                )}
                <div className="hq-form-footer hq-user-dialog-footer">
                    {deletable(user) ? (
                        <Button
                            type="button"
                            variant="destructive"
                            onClick={() => onDelete(user)}
                        >
                            <Trash2 size={14} />
                            Delete {roleLabel(user)} account
                        </Button>
                    ) : (
                        <span className="hq-muted text-xs">
                            {user.is_owner
                                ? 'Workspace owner: cancel or transfer the subscription before deleting.'
                                : ''}
                        </span>
                    )}
                    <Button type="button" variant="outline" onClick={onClose}>
                        Close
                    </Button>
                </div>
            </div>
        </>
    );
}

/** Confirmation popup for deleting an Admin or Agent account. */
export function DeleteUserDialog({
    user,
    onClose,
    onDeleted,
}: {
    user: { id: number; name: string; email: string; role: string } | null;
    onClose: () => void;
    onDeleted: () => void;
}) {
    const [reason, setReason] = useState('');
    const [error, setError] = useState<string | null>(null);
    const [deleting, setDeleting] = useState(false);
    const close = () => {
        if (deleting) return;
        setReason('');
        setError(null);
        onClose();
    };
    const confirm = (event: FormEvent) => {
        event.preventDefault();
        if (!user) return;
        router.delete(`/platform/users/${user.id}`, {
            data: { reason },
            preserveScroll: true,
            onStart: () => setDeleting(true),
            onFinish: () => setDeleting(false),
            onError: (errors) =>
                setError(
                    Object.values(errors)[0] ?? 'The account was not deleted.',
                ),
            onSuccess: () => {
                setReason('');
                setError(null);
                onDeleted();
            },
        });
    };
    return (
        <Dialog
            open={user !== null}
            onOpenChange={(value) => {
                if (!value) close();
            }}
        >
            <DialogContent className="hq-dialog hq-delete-dialog">
                <DialogHead
                    danger
                    icon={<Trash2 size={18} />}
                    title={`Delete ${user?.role ?? ''} account?`}
                >
                    <strong>{user?.name}</strong> ({user?.email}) will be
                    deleted.
                </DialogHead>
                <form onSubmit={confirm} className="hq-customer-form">
                    <ul className="hq-delete-notes">
                        <li>
                            They lose access immediately, are removed from every
                            workspace and can no longer sign in.
                        </li>
                        <li>
                            Customers, tasks and audit history they worked on
                            are kept. Their email can be used for a new account.
                        </li>
                        <li>
                            <strong>This cannot be undone.</strong>
                        </li>
                    </ul>
                    <Field
                        name="delete_reason"
                        label="Reason for deletion"
                        required
                        error={error ?? undefined}
                    >
                        <textarea
                            id="delete_reason"
                            required
                            maxLength={2000}
                            value={reason}
                            onChange={(e) => setReason(e.target.value)}
                        />
                    </Field>
                    <div className="hq-form-footer">
                        <Button
                            type="button"
                            variant="outline"
                            disabled={deleting}
                            onClick={close}
                        >
                            Cancel
                        </Button>
                        <Button
                            type="submit"
                            variant="destructive"
                            disabled={deleting || reason.trim() === ''}
                        >
                            <Trash2 size={14} />
                            {deleting ? 'Deleting…' : 'Delete account'}
                        </Button>
                    </div>
                </form>
            </DialogContent>
        </Dialog>
    );
}
