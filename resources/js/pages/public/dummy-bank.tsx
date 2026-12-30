import { Link, router, useForm } from "@inertiajs/react";
import { useCallback, useState } from "react";
import {
    Check,
    CreditCard,
    Landmark,
    ShieldCheck,
    Ban,
    ArrowLeft,
} from "lucide-react";
import SubscriptionShell from "@/components/subscription-shell";
import CheckoutTimer, { type Timer } from "@/components/checkout-timer";
import PaymentSuccess from "@/components/payment-success";
import { Button } from "@/components/ui/button";
import {
    Dialog,
    DialogContent,
    DialogDescription,
    DialogFooter,
    DialogHeader,
    DialogTitle,
} from "@/components/ui/dialog";
import { money } from "@/components/billing-ui";
import type { Order, Payment } from "@/pages/billing/types";
import "../../../css/dummy-payments.css";

export default function DummyBank({
    order,
    payment,
    invoice,
    registrationUrl,
    backupAvailable = false,
    timer = null,
}: {
    order: Order;
    payment: Payment | null;
    invoice: { id: string; number: string } | null;
    registrationUrl: string | null;
    backupAvailable?: boolean;
    /** Only for extra agents: these payments must be finished before the time runs out. */
    timer?: Timer | null;
}) {
    const checkout = useForm({
        payment_method: "",
        bank: "",
        test_profile: "skybound_synthetic_card_v1",
        scenario: "paid",
        use_saved_methods: false,
        backup_scenario: "paid",
    });
    const result = useForm({
        payment_id: payment?.id ?? "",
        outcome: "pending",
    });
    // What to do once the customer confirms the cancellation.
    const [confirming, setConfirming] = useState<{ proceed: () => void } | null>(null);
    const askCancel = useCallback((proceed: () => void) => setConfirming({ proceed }), []);
    const paid =
        payment?.status === "paid" &&
        ["pending_registration", "pending_verification", "active", "completed"].includes(
            order.status,
        );
    if (paid && payment)
        return (
            <PaymentSuccess
                order={order}
                payment={payment}
                invoice={invoice}
                registrationUrl={registrationUrl}
            />
        );
    const pending = payment?.status === "pending";
    const cancelled = order.purchase_type === "extra_users" && order.status === "cancelled";
    const card = pending
        ? payment.payment_method === "dummy_card"
        : checkout.data.payment_method === "dummy_card";
    const submitOutcome = (outcome: string) => {
        result.transform((data) => ({
            ...data,
            payment_id: payment!.id,
            outcome,
        }));
        result.post(`/checkout/${order.id}/outcome`);
    };
    const outcomes = (allowDeclined: boolean) => (
        <>
            <option value="paid">Payment Successful</option>
            {allowDeclined && <option value="declined">Payment Declined</option>}
            <option value="failed">Payment Failed</option>
            <option value="cancelled">Payment Cancelled</option>
            <option value="pending">Payment Pending</option>
        </>
    );
    return (
        <SubscriptionShell
            showTestNotice={false}
            title={
                pending
                    ? card
                        ? "Test card payment status"
                        : "Simulated bank authorization"
                    : cancelled
                      ? "Payment cancelled"
                      : "Choose your payment method"
            }
        >
            {timer && <CheckoutTimer orderId={order.id} timer={timer} onLeave={askCancel} />}
            <div className="dummy-test-banner">
                <ShieldCheck size={18} aria-hidden="true" />
                <p>
                    <strong>TEST PAYMENT GATEWAY — NO REAL MONEY WILL BE CHARGED</strong>
                    <span>Simulation only. No live card or FPX provider is connected.</span>
                </p>
            </div>
            {order.organisation_id && order.purchase_type !== "extra_users" && (
                <p className="dummy-renewal-note">
                    Subscription renewal test. Card renewal scenarios simulate a recurring cycle;
                    FPX requires a separate authorized payment each time. No financial charge is
                    scheduled.
                </p>
            )}
            <dl className="subscription-summary dummy-payment-summary">
                <dt>Merchant</dt>
                <dd>SkyBound HQ</dd>
                <dt>Subscription</dt>
                <dd>{order.snapshot.name}</dd>
                <dt>Billing interval</dt>
                <dd>{order.cycle === "yearly" ? "Yearly" : "Monthly"}</dd>
                <dt>Subscription amount</dt>
                <dd>{money(order.snapshot.total)}</dd>
                <dt>Customer</dt>
                <dd>{order.billing_details.name ?? order.billing_details.company}</dd>
                <dt>Checkout reference</dt>
                <dd>{order.id}</dd>
                {pending && (
                    <>
                        <dt>Payment method</dt>
                        <dd>{card ? "Dummy Credit / Debit Card" : "Dummy FPX Online Banking"}</dd>
                        {!card && (
                            <>
                                <dt>Fictional bank</dt>
                                <dd>{payment.bank_name ?? payment.review_note}</dd>
                            </>
                        )}
                    </>
                )}
                <dt>Payment status</dt>
                <dd role="status">{cancelled ? "cancelled" : (payment?.status ?? "Awaiting payment method")}</dd>
            </dl>
            {!pending && order.status !== "pending_payment" ? (
                <p role="status" className="dummy-pending-note">
                    {cancelled ? (
                        "This payment was cancelled because the time ran out or the payment page was closed. No money was taken and no agents were added. Go back to Agent Management to start again."
                    ) : (
                        <>
                            This checkout is closed ({order.status}). Its payment record is
                            preserved. Return to Billing or Plans to start an authorized new
                            checkout.
                        </>
                    )}
                </p>
            ) : pending ? (
                <form
                    className="subscription-form"
                    onSubmit={(e) => {
                        e.preventDefault();
                        submitOutcome(result.data.outcome);
                    }}
                >
                    <p className="dummy-pending-note">
                        {payment.simulation_scenario === "pending"
                            ? "This transaction is pending. No access has been activated. It stays pending until you explicitly complete or cancel the simulation." + (timer ? " It is cancelled automatically when the time runs out." : "")
                            : "Authorize or cancel this fictional transaction. Never enter real banking passwords, card credentials or OTPs."}
                    </p>
                    <label>
                        Test outcome
                        <select
                            value={result.data.outcome}
                            onChange={(e) => result.setData("outcome", e.target.value)}
                        >
                            {outcomes(card)}
                        </select>
                    </label>
                    <button className="subscription-button" disabled={result.processing}>
                        <ShieldCheck aria-hidden="true" />
                        Authorize Test Payment
                    </button>
                    <button
                        type="button"
                        className="dummy-secondary-button"
                        disabled={result.processing}
                        onClick={() => askCancel(() => submitOutcome("cancelled"))}
                    >
                        <Ban aria-hidden="true" />
                        Cancel Test Payment
                    </button>
                    {Object.values(result.errors).map((error) => (
                        <p key={error} className="subscription-error">
                            {error}
                        </p>
                    ))}
                </form>
            ) : (
                <form
                    className="subscription-form"
                    onSubmit={(e) => {
                        e.preventDefault();
                        checkout.transform((data) => ({
                            ...data,
                            use_saved_methods:
                                data.payment_method === "dummy_card" && data.use_saved_methods,
                            bank: data.payment_method === "dummy_fpx" ? data.bank : null,
                            test_profile:
                                data.payment_method === "dummy_card" ? data.test_profile : null,
                            scenario: data.payment_method === "dummy_card" ? data.scenario : null,
                        }));
                        checkout.post(`/checkout/${order.id}/payment`);
                    }}
                >
                    {payment?.status === "failed" && (
                        <p role="alert" className="subscription-error">
                            {payment.simulation_scenario === "declined"
                                ? "The test card was declined."
                                : "The simulated payment failed."}{" "}
                            No subscription was activated or extended. Select a method below to
                            retry.
                        </p>
                    )}
                    {payment?.status === "cancelled" && (
                        <p role="status">
                            Payment cancelled. Your details are preserved. You can select a method
                            and retry.
                        </p>
                    )}
                    <fieldset className="dummy-methods">
                        <legend>
                            Payment method <span aria-hidden="true">*</span>
                        </legend>
                        {[
                            {
                                value: "dummy_card",
                                title: "Credit / Debit Card",
                                description: "Pay securely using your credit or debit card.",
                                note: "Test simulation · future authorized recurring billing",
                                Icon: CreditCard,
                            },
                            {
                                value: "dummy_fpx",
                                title: "FPX Online Banking",
                                description: "Pay through your preferred Malaysian bank.",
                                note: "Test simulation · one-time payment / manual renewal",
                                Icon: Landmark,
                            },
                        ].map(({ value, title, description, note, Icon }) => (
                            <label
                                key={value}
                                className={`dummy-method animated-card${checkout.data.payment_method === value ? " is-selected" : ""}`}
                            >
                                <input
                                    type="radio"
                                    name="payment_method"
                                    value={value}
                                    checked={checkout.data.payment_method === value}
                                    required
                                    onChange={() => checkout.setData("payment_method", value)}
                                />
                                <Icon size={24} strokeWidth={1.6} aria-hidden="true" />
                                <strong>{title}</strong>
                                <span>{description}</span>
                                <small>{note}</small>
                                {checkout.data.payment_method === value && (
                                    <Check
                                        className="dummy-method-check"
                                        size={16}
                                        aria-hidden="true"
                                    />
                                )}
                            </label>
                        ))}
                    </fieldset>
                    {checkout.data.payment_method === "dummy_card" && (
                        <div className="dummy-card-fields">
                            <h2>TEST CARD PAYMENT — DO NOT ENTER REAL CARD DETAILS</h2>
                            <p>
                                Fixed, non-numeric tokens only. These read-only fields cannot accept
                                payment credentials and are never submitted.
                            </p>
                            <div>
                                <label>
                                    Cardholder Name
                                    <input readOnly value="SKYBOUND TEST USER" autoComplete="off" />
                                </label>
                                <label>
                                    Test Card Number
                                    <input readOnly value="SB-TEST-CARD-ONLY" autoComplete="off" />
                                </label>
                                <label>
                                    Expiry Date
                                    <input readOnly value="TEST-EXPIRY" autoComplete="off" />
                                </label>
                                <label>
                                    CVV
                                    <input readOnly value="TEST-CVV" autoComplete="off" />
                                </label>
                            </div>
                            <label>
                                Test scenario
                                <select
                                    value={checkout.data.scenario}
                                    onChange={(e) => checkout.setData("scenario", e.target.value)}
                                >
                                    {outcomes(true)}
                                </select>
                            </label>
                            {backupAvailable && (
                                <>
                                    <label className="subscription-accept">
                                        <input
                                            type="checkbox"
                                            checked={checkout.data.use_saved_methods}
                                            onChange={(event) =>
                                                checkout.setData(
                                                    "use_saved_methods",
                                                    event.target.checked,
                                                )
                                            }
                                        />{" "}
                                        Simulate saved default and backup test cards
                                    </label>
                                    {checkout.data.use_saved_methods && (
                                        <label>
                                            Backup card test outcome
                                            <select
                                                value={checkout.data.backup_scenario}
                                                onChange={(event) =>
                                                    checkout.setData(
                                                        "backup_scenario",
                                                        event.target.value,
                                                    )
                                                }
                                            >
                                                {outcomes(true)}
                                            </select>
                                        </label>
                                    )}
                                    <p>
                                        A failed or declined default test card triggers the selected
                                        backup simulation. Pending or cancelled payments never
                                        trigger fallback. No money moves.
                                    </p>
                                </>
                            )}
                        </div>
                    )}
                    {checkout.data.payment_method === "dummy_fpx" && (
                        <label>
                            Dummy bank
                            <select
                                required
                                value={checkout.data.bank}
                                onChange={(e) => checkout.setData("bank", e.target.value)}
                            >
                                <option value="">Select a fictional bank</option>
                                {["Demo Bank A", "Demo Bank B", "Demo Bank C", "Demo Bank D"].map(
                                    (bank) => (
                                        <option key={bank}>{bank}</option>
                                    ),
                                )}
                            </select>
                        </label>
                    )}
                    <button
                        className="subscription-button"
                        disabled={checkout.processing || !checkout.data.payment_method}
                    >
                        <CreditCard aria-hidden="true" />
                        {card ? "Pay Now — Test Payment" : "Continue to Online Banking"}
                    </button>
                    {Object.values(checkout.errors).map((error) => (
                        <p key={error} className="subscription-error">
                            {error}
                        </p>
                    ))}
                </form>
            )}
            <p className="dummy-back-link">
                {timer ? (
                    <button
                        type="button"
                        className="dummy-secondary-button"
                        onClick={() =>
                            askCancel(() => router.post(`/checkout/${order.id}/cancel`))
                        }
                    >
                        <Ban aria-hidden="true" />
                        Cancel and Go Back
                    </button>
                ) : order.purchase_type === "extra_users" ? (
                    <Link href="/agents">Back to Agent Management</Link>
                ) : (
                    <Link href={order.organisation_id ? "/billing" : "/plans"}>
                        {order.organisation_id ? "Back to Billing" : "Back to Plans"}
                    </Link>
                )}
            </p>
            <Dialog
                open={Boolean(confirming) && order.status === "pending_payment"}
                onOpenChange={(open) => !open && setConfirming(null)}
            >
                <DialogContent className="sm:max-w-sm">
                    <DialogHeader>
                        <DialogTitle>Cancel this payment?</DialogTitle>
                        <DialogDescription>
                            {timer
                                ? "Your payment is not finished. If you cancel, no money is taken and no agents are added."
                                : "Your payment is not finished. If you cancel, no money is taken."}
                        </DialogDescription>
                    </DialogHeader>
                    <DialogFooter>
                        <Button variant="outline" onClick={() => setConfirming(null)}>
                            <ArrowLeft aria-hidden="true" />
                            Keep Paying
                        </Button>
                        <Button
                            variant="destructive"
                            onClick={() => {
                                setConfirming(null);
                                confirming?.proceed();
                            }}
                        >
                            <Ban aria-hidden="true" />
                            Cancel Payment
                        </Button>
                    </DialogFooter>
                </DialogContent>
            </Dialog>
        </SubscriptionShell>
    );
}
