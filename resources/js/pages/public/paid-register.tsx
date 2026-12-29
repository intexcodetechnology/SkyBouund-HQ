import { useForm, Head } from "@inertiajs/react";
import { useState } from "react";
import { Eye, EyeOff, LockKeyhole, UserPlus } from "lucide-react";
import PortalLoginLayout from "@/layouts/portal-login-layout";
import LegalLink from "@/components/legal-link";
import type { Order } from "@/pages/billing/types";

export default function PaidRegister({
    order,
    token,
    policyVersion,
}: {
    order: Order & { billing_details: Order["billing_details"] & { name: string } };
    token: string;
    policyVersion: string;
}) {
    const form = useForm({
        password: "",
        password_confirmation: "",
        terms: false,
        policy_version: policyVersion,
    });
    const [visible, setVisible] = useState({ password: false, password_confirmation: false });
    return (
        <PortalLoginLayout registration>
            <Head title="Create your account">
                <meta name="referrer" content="same-origin" />
            </Head>
            <div className="authcard">
                <div className="pill">SUBSCRIBER REGISTRATION</div>
                <h2 id="login-title" tabIndex={-1}>
                    Create your account
                </h2>
                <p className="muted">
                    Your payment is verified. Finish setting up your account to continue to email
                    verification.
                </p>
                <form
                    className="fields"
                    onSubmit={(e) => {
                        e.preventDefault();
                        form.post(`/onboarding/${order.id}/${token}`);
                    }}
                >
                    <div className="registration-summary">
                        <strong>Verified account details</strong>
                        <br />
                        {order.billing_details.name}
                        <br />
                        {order.billing_details.email}
                        <br />
                        {order.billing_details.company}
                        {order.snapshot.terms && <p>Plan terms: {order.snapshot.terms}</p>}
                    </div>
                    <p className="muted">
                        Use at least 12 characters, upper and lower case letters, a number, and a
                        symbol.
                    </p>
                    {(["password", "password_confirmation"] as const).map((key) => (
                        <div className="field" key={key}>
                            <label htmlFor={key}>
                                {key === "password" ? "Create password" : "Confirm password"}
                            </label>
                            <div className="inputwrap password">
                                <LockKeyhole className="field-icon" aria-hidden="true" />
                                <input
                                    id={key}
                                    name={key}
                                    type={visible[key] ? "text" : "password"}
                                    autoComplete="new-password"
                                    required
                                    minLength={12}
                                    maxLength={255}
                                    value={form.data[key]}
                                    onChange={(e) => form.setData(key, e.target.value)}
                                    aria-invalid={!!form.errors[key]}
                                    aria-describedby={form.errors[key] ? `${key}-error` : undefined}
                                />
                                <button
                                    type="button"
                                    className="showpass"
                                    aria-label={`${visible[key] ? "Hide" : "Show"} ${key === "password" ? "password" : "confirm password"}`}
                                    aria-pressed={visible[key]}
                                    onClick={() => setVisible({ ...visible, [key]: !visible[key] })}
                                >
                                    {visible[key] ? <EyeOff size={20} /> : <Eye size={20} />}
                                </button>
                            </div>
                            {form.errors[key] && (
                                <p className="field-error" id={`${key}-error`} role="alert">
                                    {form.errors[key]}
                                </p>
                            )}
                        </div>
                    ))}
                    <label className="registration-terms">
                        <input
                            type="checkbox"
                            required
                            checked={form.data.terms}
                            onChange={(e) => form.setData("terms", e.target.checked)}
                        />
                        <span>
                            I accept the <LegalLink policy="terms" /> and{" "}
                            <LegalLink policy="privacy" /> ({policyVersion}).
                        </span>
                    </label>
                    {Object.entries(form.errors)
                        .filter(([key]) => key !== "password" && key !== "password_confirmation")
                        .map(([key, error]) => (
                            <p className="field-error" role="alert" key={key}>
                                {error}
                            </p>
                        ))}
                    <button
                        className="loginbtn"
                        disabled={form.processing}
                        aria-busy={form.processing}
                    >
                        <UserPlus aria-hidden="true" />
                        {form.processing ? "Creating account…" : "Register & Verify Email"}
                    </button>
                    <p className="muted">Your workspace activates after email verification.</p>
                </form>
            </div>
        </PortalLoginLayout>
    );
}
