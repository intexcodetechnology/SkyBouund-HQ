import { Form, Head, Link } from '@inertiajs/react';
import { ArrowRight, ShieldCheck, Sparkles } from 'lucide-react';
import { useState } from 'react';
import { Spinner } from '@/components/ui/spinner';
import PortalLoginLayout from '@/layouts/portal-login-layout';
import { store } from '@/routes/login';

type Props = {
    status?: string;
    canResetPassword: boolean;
    portal?: 'super_admin' | 'subscriber';
};
export default function Login({
    status,
    canResetPassword,
    portal = 'subscriber',
}: Props) {
    const admin = portal === 'super_admin';
    const [showPassword, setShowPassword] = useState(false);
    return (
        <>
            <Head title={admin ? 'Super Admin Login' : 'Subscriber Login'} />
            <PortalLoginLayout admin={admin}>
                <div className="authcard">
                    <div className="pill">
                        <Sparkles size={13} aria-hidden="true" />
                        <span>
                            {admin ? 'SUPER ADMIN PORTAL' : 'SUBSCRIBER PORTAL'}
                        </span>
                    </div>
                    <h2 id="login-title" tabIndex={-1}>
                        {admin
                            ? 'Sign in to Super Admin'
                            : 'Sign in to your account'}
                    </h2>
                    <p className="muted">
                        {admin
                            ? 'Sign in using your authorized platform administrator credentials.'
                            : 'Enter your registered email and password to continue to SkyBound HQ.'}
                    </p>
                    <Form
                        {...store.form()}
                        resetOnSuccess={['password']}
                        className="fields"
                    >
                        {({ processing, errors }) => (
                            <>
                                <input
                                    type="hidden"
                                    name="portal"
                                    value={portal}
                                />
                                {status && (
                                    <div
                                        className="feedback info"
                                        role="status"
                                    >
                                        {status}
                                    </div>
                                )}
                                <div className="field">
                                    <label htmlFor="email">Email address</label>
                                    <div className="inputwrap">
                                        <input
                                            id="email"
                                            name="email"
                                            type="email"
                                            inputMode="email"
                                            autoComplete="username"
                                            placeholder={
                                                admin
                                                    ? 'admin@yourcompany.com'
                                                    : 'you@company.com'
                                            }
                                            required
                                            maxLength={254}
                                            aria-invalid={!!errors.email}
                                            aria-describedby={
                                                errors.email
                                                    ? 'email-error'
                                                    : undefined
                                            }
                                        />
                                    </div>
                                    {errors.email && (
                                        <p
                                            id="email-error"
                                            className="field-error"
                                            role="alert"
                                        >
                                            {errors.email}
                                        </p>
                                    )}
                                </div>
                                <div className="field">
                                    <label htmlFor="password">Password</label>
                                    <div className="inputwrap password">
                                        <input
                                            id="password"
                                            name="password"
                                            type={
                                                showPassword
                                                    ? 'text'
                                                    : 'password'
                                            }
                                            autoComplete="current-password"
                                            placeholder="Enter your password"
                                            required
                                            aria-invalid={!!errors.password}
                                            aria-describedby={
                                                errors.password
                                                    ? 'password-error'
                                                    : undefined
                                            }
                                        />
                                        <button
                                            className="showpass"
                                            type="button"
                                            onClick={() =>
                                                setShowPassword(!showPassword)
                                            }
                                            aria-label={
                                                showPassword
                                                    ? 'Hide password'
                                                    : 'Show password'
                                            }
                                            aria-pressed={showPassword}
                                        >
                                            {showPassword ? 'Hide' : 'Show'}
                                        </button>
                                    </div>
                                    {errors.password && (
                                        <p
                                            id="password-error"
                                            className="field-error"
                                            role="alert"
                                        >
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
                                            />{' '}
                                            Remember me
                                        </label>
                                    )}
                                    {canResetPassword && (
                                        <Link
                                            className="textlink"
                                            href={
                                                admin
                                                    ? '/forgot-password?portal=super_admin'
                                                    : '/forgot-password?portal=subscriber'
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
                                            {admin
                                                ? 'Sign in to Admin Portal'
                                                : 'Sign in to Workspace'}
                                            <ArrowRight
                                                size={17}
                                                aria-hidden="true"
                                            />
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
                                    Super Admin accounts must be provisioned by
                                    authorized platform operators. Access is
                                    limited to authorized administrators.
                                </span>
                            </div>
                        </div>
                    ) : (
                        <>
                            <div className="separator">NEW TO SKYBOUND HQ?</div>
                            <div className="signup">
                                No subscription yet?{' '}
                                <Link href="/plans">
                                    Explore Subscription Plans →
                                </Link>
                                <Link href="/subscription/resume">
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
