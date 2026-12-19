import { router, useForm } from '@inertiajs/react';
import {
    Armchair,
    Building2,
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
import { timestamp } from '@/components/platform-ui';
import { Input } from '@/components/ui/input';
import { Field } from '@/components/workspace';
import '../../css/customer-dialogs.css';
import '../../css/platform-users.css';

export type Seats = {
    plan: string | null;
    plan_users: number;
    extra: number;
    limit: number | null;
    used: number;
};

export type Workspace = {
    id: string;
    name: string;
    seats: Seats;
    branches: { id: string; name: string }[];
};

export type DirectoryUser = {
    id: number;
    name: string;
    email: string;
    account_status: string;
    platform_role: string | null;
    workspace_role: 'admin' | 'agent' | null;
    is_owner: number | boolean;
    company_name: string | null;
    organisation_id: string | null;
    workspace_status: string | null;
    subscription_status: string | null;
    created_at: string;
    last_login_at: string | null;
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
};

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
    seats: Seats;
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

/** Super Admin form for adding an Admin to an existing workspace branch. */
export function AddUserDialog({
    open,
    onOpenChange,
    workspaces,
}: {
    open: boolean;
    onOpenChange: (open: boolean) => void;
    workspaces: Workspace[];
}) {
    const form = useForm({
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
    const full =
        workspace?.seats.limit != null &&
        workspace.seats.used >= workspace.seats.limit;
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
        form.post('/platform/users', {
            preserveScroll: true,
            onSuccess: () => close(false),
        });
    };
    return (
        <Dialog open={open} onOpenChange={close}>
            <DialogContent className="hq-dialog hq-customer-dialog">
                <DialogHead icon={<UserPlus size={18} />} title="Add Admin">
                    The new Admin joins an existing workspace and uses one of
                    its seats. They verify their email before signing in. Fields
                    marked * are required.
                </DialogHead>
                {workspaces.length === 0 ? (
                    <p className="hq-dialog-note">
                        No active organization is available yet. An organization
                        is created when a subscriber activates a workspace.
                    </p>
                ) : (
                    <form onSubmit={submit} className="hq-customer-form">
                        <Section
                            icon={<Building2 size={15} aria-hidden="true" />}
                            title="Workspace"
                        >
                            <div className="hq-grid-form">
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
                                                (w) => w.id === e.target.value,
                                            );
                                            form.setData((data) => ({
                                                ...data,
                                                organisation_id: e.target.value,
                                                branch_id:
                                                    org?.branches[0]?.id ?? '',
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
                                {workspace && (
                                    <div className="hq-span-2">
                                        <SeatMeter seats={workspace.seats} />
                                        {full && (
                                            <p
                                                className="hq-seat-warning"
                                                role="alert"
                                            >
                                                All seats are in use. Add extra
                                                seats with Manage seats first.
                                            </p>
                                        )}
                                    </div>
                                )}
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
                                                showPassword
                                                    ? 'text'
                                                    : 'password'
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
                                        type={
                                            showPassword ? 'text' : 'password'
                                        }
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
                                    Share it with the new Admin privately. They
                                    can change it in their profile settings.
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
                                disabled={form.processing || full}
                            >
                                <UserPlus size={14} />
                                {form.processing ? 'Adding…' : 'Add Admin'}
                            </Button>
                        </div>
                    </form>
                )}
            </DialogContent>
        </Dialog>
    );
}

/** Super Admin form for granting a workspace extra paid accounts on top of its plan. */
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
        extra_user_seats: first?.seats.extra ?? 0,
        reason: '',
    });
    const workspace = workspaces.find(
        (w) => w.id === form.data.organisation_id,
    );
    const extra = Number(form.data.extra_user_seats || 0);
    // Seats cannot drop below the accounts already in use.
    const minimum = workspace
        ? Math.max(0, workspace.seats.used - workspace.seats.plan_users)
        : 0;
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
        form.transform(({ extra_user_seats, reason }) => ({
            extra_user_seats,
            reason,
        }));
        form.post(
            `/platform/organizations/${form.data.organisation_id}/seats`,
            { preserveScroll: true, onSuccess: () => close(false) },
        );
    };
    const changed = workspace && extra !== workspace.seats.extra;
    return (
        <Dialog open={open} onOpenChange={close}>
            <DialogContent className="hq-dialog hq-customer-dialog">
                <DialogHead icon={<Armchair size={18} />} title="Manage seats">
                    A plan includes a number of accounts, the Admin's own
                    account included. When a workspace pays for more, add them
                    here as extra seats.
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
                                <div className="hq-span-2">
                                    <Field
                                        name="seats_organisation"
                                        label="Organization"
                                        required
                                    >
                                        <select
                                            id="seats_organisation"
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
                                                    extra_user_seats:
                                                        org?.seats.extra ?? 0,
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
                                </div>
                                {workspace && (
                                    <div className="hq-span-2">
                                        <SeatMeter
                                            seats={workspace.seats}
                                            extra={extra}
                                        />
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
                                            max={100000}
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
                                                  0) + extra}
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

/** Account details, access control and deletion for one user. */
export function UserDetailsDialog({
    user,
    onClose,
    onDelete,
}: {
    user: DirectoryUser | null;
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
    onClose,
    onDelete,
}: {
    user: DirectoryUser;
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
                            <dd className="font-mono">#{user.id}</dd>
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
