import { router } from "@inertiajs/react";
import { Minus, Plus, UsersRound } from "lucide-react";
import { useState } from "react";
import { money } from "@/components/billing-ui";
import {
    Dialog,
    DialogContent,
    DialogDescription,
    DialogHeader,
    DialogTitle,
} from "@/components/ui/dialog";
import { useWorkspaceClock } from "@/hooks/use-workspace-clock";

export type SeatPlan = {
    /** Extra seats paid for on top of the plan. */
    extra: number;
    included: number;
    /** Extra seats nobody uses, so they can be given up. */
    removable: number;
    /** Extra seats that end at the next renewal. */
    reduction: number;
    rate: number;
    dummy_enabled: boolean;
    renewal_amount: number;
    renewal_users: number;
    renews_on: string | null;
};
export type SeatUsage = { purchased: number; occupied: number; available: number };

export default function SeatsSection({
    org,
    plan,
    usage,
}: {
    org: string;
    plan: SeatPlan;
    usage: SeatUsage;
}) {
    const { date } = useWorkspaceClock();
    const [mode, setMode] = useState<"add" | "reduce" | null>(null);
    const [quantity, setQuantity] = useState(1);
    const [busy, setBusy] = useState(false);
    const [error, setError] = useState("");
    const min = mode === "add" ? 1 : 0;
    const max = mode === "add" ? 50 : plan.removable;
    const canAdd = plan.rate > 0 && plan.dummy_enabled;
    const open = (next: "add" | "reduce") => {
        setQuantity(next === "add" ? 1 : Math.min(plan.reduction || 1, plan.removable));
        setError("");
        setMode(next);
    };
    const submit = () =>
        router.post(
            `/billing/organisations/${org}/seats`,
            { action: mode, quantity },
            {
                preserveScroll: true,
                onStart: () => setBusy(true),
                onFinish: () => setBusy(false),
                onSuccess: () => setMode(null),
                onError: (errors) => setError(Object.values(errors).map(String).join(" ")),
            },
        );
    return (
        <section className="subscriber-billing-section" aria-labelledby="seats-heading">
            <div className="subscriber-billing-heading">
                <div>
                    <h3 id="seats-heading">
                        <UsersRound size={19} aria-hidden="true" />
                        User seats
                    </h3>
                    <p>Each user needs one seat. Your Admin account uses one too.</p>
                </div>
                <div className="subscriber-billing-actions">
                    <button
                        type="button"
                        className="subscriber-billing-button"
                        disabled={plan.removable < 1 && plan.reduction < 1}
                        onClick={() => open("reduce")}
                    >
                        <Minus size={15} aria-hidden="true" />
                        Remove seats
                    </button>
                    <button
                        type="button"
                        className="subscriber-billing-button is-primary"
                        disabled={!canAdd}
                        onClick={() => open("add")}
                    >
                        <Plus size={15} aria-hidden="true" />
                        Add seats
                    </button>
                </div>
            </div>
            <dl className="subscriber-billing-facts">
                <div>
                    <dt>In use</dt>
                    <dd>
                        {usage.occupied} of {usage.purchased}
                    </dd>
                </div>
                <div>
                    <dt>Free for your team</dt>
                    <dd>{usage.available}</dd>
                </div>
                <div>
                    <dt>Included in plan</dt>
                    <dd>{plan.included}</dd>
                </div>
                <div>
                    <dt>Extra seats</dt>
                    <dd>{plan.extra}</dd>
                </div>
                <div>
                    <dt>Next renewal</dt>
                    <dd>
                        {money(plan.renewal_amount)} for {plan.renewal_users} users
                    </dd>
                </div>
            </dl>
            {plan.reduction > 0 && (
                <p className="subscriber-billing-note" role="status">
                    {plan.reduction} extra seat{plan.reduction > 1 ? "s" : ""} will be removed on{" "}
                    {date(plan.renews_on)}. You can use {plan.reduction > 1 ? "them" : "it"} until
                    then.
                </p>
            )}
            {plan.extra < 1 && (
                <p className="subscriber-billing-note">
                    You have no extra seats to remove. The {plan.included} seats in your plan stay
                    with the plan.
                </p>
            )}
            {plan.extra > 0 && plan.removable < 1 && (
                <p className="subscriber-billing-note">
                    All extra seats are in use. Remove a user first, then remove the seat.
                </p>
            )}
            {!canAdd && (
                <p className="subscriber-billing-note">
                    Extra seats cannot be bought right now. Contact the Super Admin.
                </p>
            )}
            <Dialog open={mode !== null} onOpenChange={(value) => !value && setMode(null)}>
                <DialogContent className="subscriber-billing-dialog">
                    <DialogHeader>
                        <DialogTitle>{mode === "add" ? "Add seats" : "Remove seats"}</DialogTitle>
                        <DialogDescription>
                            {mode === "add"
                                ? "New seats are ready as soon as the payment goes through."
                                : `Removed seats end on ${date(plan.renews_on)}, when your paid period ends. There is no refund for the current period.`}
                        </DialogDescription>
                    </DialogHeader>
                    <div className="subscriber-billing-stepper">
                        <span>{mode === "add" ? "Seats to add" : "Extra seats to remove"}</span>
                        <button
                            type="button"
                            aria-label="One fewer seat"
                            disabled={quantity <= min}
                            onClick={() => setQuantity(quantity - 1)}
                        >
                            <Minus size={15} />
                        </button>
                        <output aria-live="polite">{quantity}</output>
                        <button
                            type="button"
                            aria-label="One more seat"
                            disabled={quantity >= max}
                            onClick={() => setQuantity(quantity + 1)}
                        >
                            <Plus size={15} />
                        </button>
                    </div>
                    {mode === "add" ? (
                        <p className="subscriber-billing-note">
                            {quantity} × {money(plan.rate)} per month ={" "}
                            <strong>{money(plan.rate * quantity)}</strong> before any tax, due today. The
                            same amount is added to each monthly renewal. TEST payment: no real money
                            is charged.
                        </p>
                    ) : (
                        <p className="subscriber-billing-note">
                            Choose 0 to keep all your extra seats at the next renewal.
                        </p>
                    )}
                    {error && (
                        <p role="alert" className="subscriber-billing-error">
                            {error}
                        </p>
                    )}
                    <div className="subscriber-billing-dialog-actions">
                        <button
                            type="button"
                            className="subscriber-billing-button"
                            onClick={() => setMode(null)}
                        >
                            Cancel
                        </button>
                        <button
                            type="button"
                            className="subscriber-billing-button is-primary"
                            disabled={busy}
                            onClick={submit}
                        >
                            {mode === "add" ? "Continue to payment" : "Save"}
                        </button>
                    </div>
                </DialogContent>
            </Dialog>
        </section>
    );
}
