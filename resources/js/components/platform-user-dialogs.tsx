import { router, useForm } from '@inertiajs/react';
import {
    Building2,
    KeyRound,
    ShieldCheck,
    Trash2,
    UserCog,
    UserRound,
    X,
    Check,
    RefreshCw,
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
    /** The branches this Admin works in, and their group in each. */
    branches: { branch_id: string; group_id: string | null }[];
};

export type Workspace = {
    id: string;
    name: string;
    seats: Seats;
    branches: {
        id: string;
        name: string;
        groups: { id: string; name: string }[];
    }[];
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

/** Emails the user a link to choose a new password. */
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
                    <X aria-hidden="true" />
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
                      ? 'Confirm and Send'
                      : 'Send Password Reset'}
            </Button>
        </div>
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
                        <div>
                            <dt>Phone</dt>
                            <dd>{user.phone || 'Not provided'}</dd>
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
                                            <X aria-hidden="true" />
                                            Cancel
                                        </Button>
                                        <Button
                                            type="submit"
                                            size="sm"
                                            disabled={form.processing}
                                        >
                                            <Check aria-hidden="true" />
                                            {form.processing
                                                ? 'Saving…'
                                                : 'Confirm Change'}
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
                                        <RefreshCw aria-hidden="true" />
                                        Update Status
                                    </Button>
                                )}
                            </div>
                        </form>
                        <PasswordResetButton user={user} />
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
                            Delete {roleLabel(user)} Account
                        </Button>
                    ) : (
                        <span className="hq-muted text-xs">
                            {user.is_owner
                                ? 'Workspace owner: cancel or transfer the subscription before deleting.'
                                : ''}
                        </span>
                    )}
                    <Button type="button" variant="outline" onClick={onClose}>
                        <X aria-hidden="true" />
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
    return (
        <DeleteDialog
            url={user && `/platform/users/${user.id}`}
            title={`Delete ${user?.role ?? ''} account?`}
            submit="Delete Account"
            onClose={onClose}
            onDeleted={onDeleted}
            notes={
                <>
                    <li>
                        They lose access immediately, are removed from every
                        workspace and can no longer sign in.
                    </li>
                    <li>
                        Customers, tasks and audit history they worked on are
                        kept. Their email can be used for a new account.
                    </li>
                </>
            }
        >
            <strong>{user?.name}</strong> ({user?.email}) will be deleted.
        </DeleteDialog>
    );
}

export function DeleteOrganizationDialog({
    organization,
    onClose,
}: {
    organization: { id: string; name?: string } | null;
    onClose: () => void;
}) {
    return (
        <DeleteDialog
            url={organization && `/platform/organizations/${organization.id}`}
            title="Delete organization?"
            submit="Delete Organization"
            onClose={onClose}
            onDeleted={onClose}
            notes={
                <>
                    <li>
                        Every Admin and Agent in it loses access to the
                        workspace immediately.
                    </li>
                    <li>
                        Its subscription is cancelled now, including any paid
                        time left. No refund is made.
                    </li>
                    <li>
                        Invoices, payments, customers and user accounts are
                        kept.
                    </li>
                </>
            }
        >
            <strong>{organization?.name}</strong> will be deleted.
        </DeleteDialog>
    );
}

/** Asks for a reason, then sends the delete request. Open while `url` is set. */
function DeleteDialog({
    url,
    title,
    submit,
    notes,
    children,
    onClose,
    onDeleted,
}: {
    url: string | null;
    title: string;
    submit: string;
    notes: ReactNode;
    children: ReactNode;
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
        if (!url) return;
        router.delete(url, {
            data: { reason },
            preserveScroll: true,
            onStart: () => setDeleting(true),
            onFinish: () => setDeleting(false),
            onError: (errors) =>
                setError(
                    Object.values(errors)[0] ?? 'Nothing was deleted.',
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
            open={url !== null}
            onOpenChange={(value) => {
                if (!value) close();
            }}
        >
            <DialogContent className="hq-dialog hq-delete-dialog">
                <DialogHead
                    danger
                    icon={<Trash2 size={18} />}
                    title={title}
                >
                    {children}
                </DialogHead>
                <form onSubmit={confirm} className="hq-customer-form">
                    <ul className="hq-delete-notes">
                        {notes}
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
                            <X aria-hidden="true" />
                            Cancel
                        </Button>
                        <Button
                            type="submit"
                            variant="destructive"
                            disabled={deleting || reason.trim() === ''}
                        >
                            <Trash2 size={14} />
                            {deleting ? 'Deleting…' : submit}
                        </Button>
                    </div>
                </form>
            </DialogContent>
        </Dialog>
    );
}
