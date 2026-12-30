import { Link, router, useForm } from "@inertiajs/react";
import { ContactRound, UserPlus, UserRound } from "lucide-react";
import { useState } from "react";
import {
    Dialog,
    DialogContent,
    DialogDescription,
    DialogHeader,
    DialogTitle,
} from "@/components/ui/dialog";
import { useWorkspaceClock } from "@/hooks/use-workspace-clock";

export type TeamUser = {
    id: number;
    code: string | null;
    name: string;
    email: string;
    phone: string | null;
    job_title: string | null;
    department: string | null;
    location: string | null;
    email_verified_at: string | null;
    last_login_at: string | null;
    joined_at: string | null;
    group_id: string | null;
    group_name: string | null;
    manager_user_id: number | null;
    manager_name: string | null;
    status: string;
    customers: number;
};
const fields = [
    { key: "name", label: "Full name", max: 255, required: true },
    { key: "phone", label: "Phone number", max: 30 },
    { key: "job_title", label: "Job title", max: 100 },
    { key: "department", label: "Department", max: 100 },
    { key: "location", label: "Location", max: 150 },
] as const;

function Status({ user }: { user: TeamUser }) {
    const status = user.email_verified_at ? user.status : "invited";
    return (
        <span className="subscriber-billing-status" data-status={status}>
            {status}
        </span>
    );
}

export default function UsersSection({ team, available }: { team: TeamUser[]; available: number }) {
    const [inviting, setInviting] = useState(false);
    const [selected, setSelected] = useState<number | null>(null);
    const invite = useForm({ email: "" });
    const user = team.find((item) => item.id === selected);
    return (
        <section className="subscriber-billing-section" aria-labelledby="team-heading">
            <div className="subscriber-billing-heading">
                <div>
                    <h3 id="team-heading">
                        <ContactRound size={19} aria-hidden="true" />
                        Users
                    </h3>
                    <p>The accounts under your Admin account. Open one to see or change it.</p>
                </div>
                <button
                    type="button"
                    className="subscriber-billing-button is-primary"
                    disabled={available < 1}
                    onClick={() => {
                        invite.reset();
                        invite.clearErrors();
                        setInviting(true);
                    }}
                >
                    <UserPlus size={15} aria-hidden="true" />
                    Add user
                </button>
            </div>
            {available < 1 && (
                <p className="subscriber-billing-note">
                    No seat is free. Add a seat before adding another user.
                </p>
            )}
            {team.length ? (
                team.map((item) => (
                    <button
                        type="button"
                        key={item.id}
                        className="subscriber-billing-user"
                        aria-label={`Manage ${item.name}`}
                        onClick={() => setSelected(item.id)}
                    >
                        <span className="subscriber-billing-icon">
                            <UserRound size={19} aria-hidden="true" />
                        </span>
                        <span className="subscriber-billing-transaction-name">
                            <strong>{item.name}</strong>
                            <small>
                                {item.code} · {item.email}
                            </small>
                        </span>
                        <Status user={item} />
                    </button>
                ))
            ) : (
                <p className="subscriber-billing-empty">No users yet.</p>
            )}
            <Dialog open={inviting} onOpenChange={setInviting}>
                <DialogContent className="subscriber-billing-dialog">
                    <DialogHeader>
                        <DialogTitle>Add user</DialogTitle>
                        <DialogDescription>
                            We email an invitation. The user then sets their own name and password.
                        </DialogDescription>
                    </DialogHeader>
                    <form
                        onSubmit={(event) => {
                            event.preventDefault();
                            invite.post("/agents", {
                                preserveScroll: true,
                                onSuccess: () => setInviting(false),
                            });
                        }}
                    >
                        <label className="subscriber-billing-field">
                            Email
                            <input
                                type="email"
                                required
                                maxLength={255}
                                value={invite.data.email}
                                onChange={(event) => invite.setData("email", event.target.value)}
                            />
                        </label>
                        {invite.errors.email && (
                            <p role="alert" className="subscriber-billing-error">
                                {invite.errors.email}
                            </p>
                        )}
                        <div className="subscriber-billing-dialog-actions">
                            <button
                                type="button"
                                className="subscriber-billing-button"
                                onClick={() => setInviting(false)}
                            >
                                Cancel
                            </button>
                            <button
                                className="subscriber-billing-button is-primary"
                                disabled={invite.processing}
                            >
                                Send invitation
                            </button>
                        </div>
                    </form>
                </DialogContent>
            </Dialog>
            {user && <UserDialog key={user.id} user={user} onClose={() => setSelected(null)} />}
        </section>
    );
}

function UserDialog({ user, onClose }: { user: TeamUser; onClose: () => void }) {
    const { date, dateTime } = useWorkspaceClock();
    const [view, setView] = useState<"details" | "edit" | "remove">("details");
    const [busy, setBusy] = useState(false);
    const form = useForm({
        name: user.name,
        phone: user.phone ?? "",
        job_title: user.job_title ?? "",
        department: user.department ?? "",
        location: user.location ?? "",
        // Sent back unchanged: the server clears the group and supervisor when they are missing.
        group_id: user.group_id,
        manager_user_id: user.manager_user_id,
    });
    const options = {
        preserveScroll: true,
        onStart: () => setBusy(true),
        onFinish: () => setBusy(false),
    };
    const active = user.status === "active";
    return (
        <Dialog open onOpenChange={(open) => !open && onClose()}>
            <DialogContent className="subscriber-billing-dialog">
                <DialogHeader>
                    <DialogTitle>{view === "remove" ? `Remove ${user.name}?` : user.name}</DialogTitle>
                    <DialogDescription>
                        {view === "remove"
                            ? "They can no longer sign in, and this cannot be undone. Their customers and open tasks move to you, and their seat becomes free."
                            : user.email}
                    </DialogDescription>
                </DialogHeader>
                {view === "details" && (
                    <>
                        <Status user={user} />
                        <dl className="subscriber-billing-info">
                            {[
                                ["User ID", user.code],
                                ["Phone number", user.phone],
                                ["Job title", user.job_title],
                                ["Department", user.department],
                                ["Location", user.location],
                                ["Reports to", user.manager_name],
                                ["Group", user.group_name],
                                ["Customers", String(user.customers)],
                                ["Added on", date(user.joined_at)],
                                [
                                    "Last login",
                                    user.last_login_at ? dateTime(user.last_login_at) : "Never",
                                ],
                            ].map(([label, value]) => (
                                <div key={label}>
                                    <dt>{label}</dt>
                                    <dd>{value || "Not provided"}</dd>
                                </div>
                            ))}
                        </dl>
                        <div className="subscriber-billing-dialog-actions">
                            <Link href={`/agents/${user.id}`} className="subscriber-billing-button">
                                View work
                            </Link>
                            {user.email_verified_at ? (
                                <button
                                    type="button"
                                    className="subscriber-billing-button"
                                    disabled={busy}
                                    onClick={() =>
                                        router.post(`/agents/${user.id}/password-reset`, {}, options)
                                    }
                                >
                                    Reset password
                                </button>
                            ) : (
                                <button
                                    type="button"
                                    className="subscriber-billing-button"
                                    disabled={busy}
                                    onClick={() =>
                                        router.post(`/agents/${user.id}/verification`, {}, options)
                                    }
                                >
                                    Resend invitation
                                </button>
                            )}
                            <button
                                type="button"
                                className="subscriber-billing-button"
                                disabled={busy}
                                onClick={() =>
                                    router.post(
                                        `/agents/${user.id}/status`,
                                        { status: active ? "suspended" : "active" },
                                        options,
                                    )
                                }
                            >
                                {active ? "Suspend" : "Activate"}
                            </button>
                            <button
                                type="button"
                                className="subscriber-billing-button is-danger"
                                onClick={() => setView("remove")}
                            >
                                Remove
                            </button>
                            <button
                                type="button"
                                className="subscriber-billing-button is-primary"
                                onClick={() => setView("edit")}
                            >
                                Edit
                            </button>
                        </div>
                    </>
                )}
                {view === "edit" && (
                    <form
                        onSubmit={(event) => {
                            event.preventDefault();
                            form.patch(`/agents/${user.id}`, {
                                preserveScroll: true,
                                onSuccess: () => setView("details"),
                            });
                        }}
                    >
                        <div className="subscriber-billing-edit-grid">
                            {fields.map((field) => (
                                <label key={field.key}>
                                    {field.label}
                                    <input
                                        required={"required" in field}
                                        maxLength={field.max}
                                        value={form.data[field.key]}
                                        onChange={(event) =>
                                            form.setData(field.key, event.target.value)
                                        }
                                    />
                                    {form.errors[field.key] && (
                                        <span role="alert" className="subscriber-billing-error">
                                            {form.errors[field.key]}
                                        </span>
                                    )}
                                </label>
                            ))}
                        </div>
                        <div className="subscriber-billing-dialog-actions">
                            <button
                                type="button"
                                className="subscriber-billing-button"
                                onClick={() => setView("details")}
                            >
                                Cancel
                            </button>
                            <button
                                className="subscriber-billing-button is-primary"
                                disabled={form.processing}
                            >
                                Save
                            </button>
                        </div>
                    </form>
                )}
                {view === "remove" && (
                    <div className="subscriber-billing-dialog-actions">
                        <button
                            type="button"
                            className="subscriber-billing-button"
                            onClick={() => setView("details")}
                        >
                            Keep user
                        </button>
                        <button
                            type="button"
                            className="subscriber-billing-button is-danger"
                            disabled={busy}
                            onClick={() =>
                                router.delete(`/agents/${user.id}`, { ...options, onSuccess: onClose })
                            }
                        >
                            Remove user
                        </button>
                    </div>
                )}
            </DialogContent>
        </Dialog>
    );
}
