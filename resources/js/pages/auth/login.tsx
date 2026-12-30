import { Form, Head, Link } from "@inertiajs/react";
import {
    Eye,
    EyeOff,
    LockKeyhole,
    Mail,
    ShieldCheck,
    LogIn,
} from "lucide-react";
import { useState } from "react";
import { Spinner } from "@/components/ui/spinner";
import PortalLoginLayout from "@/layouts/portal-login-layout";
import { store } from "@/routes/login";
import CheckoutLink from "@/components/checkout-link";

type Props = {
    status?: string;
    canResetPassword: boolean;
    portal?: "super_admin" | "subscriber";
};
export default function Login({ status, canResetPassword, portal = "subscriber" }: Props) {
    const admin = portal === "super_admin";
    const [showPassword, setShowPassword] = useState(false);
    return (
        <>
            <Head title={admin ? "Super Admin Login" : "Subscriber Login"} />
            <PortalLoginLayout admin={admin}>
                <div className="authcard">
                    <div className="pill">
                        <span>{admin ? "SUPER ADMIN LOGIN" : "SUBSCRIBER LOGIN"}</span>
                    </div>
                    <h2 id="login-title" tabIndex={-1}>
                        {admin ? "Welcome back, Administrator" : "Sign in to your account"}
                    </h2>
                    <p className="muted">
                        {admin
                            ? "Sign in using your authorized platform administrator credentials."
                            : "Access your customers, tasks and business workspace anytime, anywhere with SkyBound HQ."}
                    </p>
                    <Form {...store.form()} resetOnSuccess={["password"]} className="fields">
                        {({ processing, errors }) => (
                            <>
                                <input type="hidden" name="portal" value={portal} />
                                {status && (
                                    <div className="feedback info" role="status">
                                        {status}
                                    </div>
                                )}
                                <div className="field">
                                    <label htmlFor="email">Email address</label>
                                    <div className="inputwrap">
                                        <Mail className="field-icon" aria-hidden="true" />
                                        <input
                                            id="email"
                                            name="email"
                                            type="email"
                                            inputMode="email"
                                            autoComplete="username"
                                            placeholder={
                                                admin ? "admin@yourcompany.com" : "you@company.com"
                                            }
                                            required
                                            maxLength={254}
                                            aria-invalid={!!errors.email}
                                            aria-describedby={
                                                errors.email ? "email-error" : undefined
                                            }
                                        />
                                    </div>
                                    {errors.email && (
                                        <p id="email-error" className="field-error" role="alert">
                                            {errors.email}
                                        </p>
                                    )}
                                </div>
                                <div className="field">
                                    <label htmlFor="password">Password</label>
                                    <div className="inputwrap password">
                                        <LockKeyhole className="field-icon" aria-hidden="true" />
                                        <input
                                            id="password"
                                            name="password"
                                            type={showPassword ? "text" : "password"}
                                            autoComplete="current-password"
                                            placeholder="Enter your password"
                                            required
                                            aria-invalid={!!errors.password}
                                            aria-describedby={
                                                errors.password ? "password-error" : undefined
                                            }
                                        />
                                        <button
                                            className="showpass"
                                            type="button"
                                            onClick={() => setShowPassword(!showPassword)}
                                            aria-label={
                                                showPassword ? "Hide password" : "Show password"
                                            }
                                            aria-pressed={showPassword}
                                        >
                                            {showPassword ? (
                                                <EyeOff size={20} aria-hidden="true" />
                                            ) : (
                                                <Eye size={20} aria-hidden="true" />
                                            )}
                                        </button>
                                    </div>
                                    {errors.password && (
                                        <p id="password-error" className="field-error" role="alert">
                                            {errors.password}
                                        </p>
                                    )}
                                </div>
                                <div className="assists">
                                    {admin ? (
                                        <span className="securehint">
                                            Protected administrator access
                                        </span>
                                    ) : (
                                        <label className="remember">
                                            <input
                                                id="remember"
                                                name="remember"
                                                type="checkbox"
                                                value="1"
                                            />{" "}
                                            Remember me
                                        </label>
                                    )}
                                    {canResetPassword && (
                                        <Link
                                            className="textlink"
                                            href={
                                                admin
                                                    ? "/forgot-password?portal=super_admin"
                                                    : "/forgot-password?portal=subscriber"
                                            }
                                        >
                                            Forgot password?
                                        </Link>
                                    )}
                                </div>
                                <button
                                    className="loginbtn"
                                    type="submit"
                                    disabled={processing}
                                    aria-busy={processing}
                                    data-test="login-button"
                                >
                                    {processing ? (
                                        <>
                                            <Spinner /> Signing in…
                                        </>
                                    ) : (
                                        <>
                                <LogIn size={18} aria-hidden="true" /> Sign In
                            </>
                                    )}
                                </button>
                            </>
                        )}
                    </Form>
                    {admin ? (
                        <div className="admin-security">
                            <ShieldCheck size={22} aria-hidden="true" />
                            <div>
                                <strong>Restricted access</strong>
                                <span>
                                    Super Admin accounts must be provisioned by authorized platform
                                    operators. Access is limited to authorized administrators.
                                </span>
                            </div>
                        </div>
                    ) : (
                        <>
                            <div className="signup">
                                Don't have an account? <CheckoutLink>Get Started</CheckoutLink>
                                <Link className="resume-registration" href="/subscription/resume">
                                    Already paid? Resume registration
                                </Link>
                            </div>
                        </>
                    )}
                </div>
            </PortalLoginLayout>
        </>
    );
}
