import PublicNavbar from '@/components/public-navbar';
import { Form, Head, Link } from '@inertiajs/react';
import {
    ArrowRight,
    ChartNoAxesCombined,
    ListChecks,
    ShieldCheck,
    Sparkles,
    Users,
} from 'lucide-react';
import { useState } from 'react';
import { Spinner } from '@/components/ui/spinner';
import { store } from '@/routes/login';
import { request } from '@/routes/password';
import './login.css';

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
    const benefits = admin
        ? ([
              [
                  Users,
                  'Subscriber & organization management',
                  'Oversee registered organizations and their subscription status.',
              ],
              [
                  ListChecks,
                  'Subscription & payment oversight',
                  'Review subscription plans, pending payments, and billing activity.',
              ],
              [
                  ShieldCheck,
                  'Platform governance & security',
                  'Manage system-level settings, roles, and audit trails.',
              ],
          ] as const)
        : ([
              [
                  Users,
                  'Customer relationships, connected',
                  'Manage customer records, outreach and follow-ups in one place.',
              ],
              [
                  ListChecks,
                  'Team operations, simplified',
                  'Organize tasks and stay aligned across headquarters and branches.',
              ],
              [
                  ChartNoAxesCombined,
                  'Insights at your fingertips',
                  'Review performance, activity and reports with ease.',
              ],
          ] as const);
    return (
        <>
            <PublicNavbar />
            <Head title={admin ? 'Super Admin Login' : 'Subscriber Login'} />
            <div className={`sky-portal${admin ? ' sky-portal-admin' : ''}`}>
                <a href="#login-title" className="skip">
                    Skip to login
                </a>
                <div className="wrap">
                    <main className="main">
                        <section
                            className="intro"
                            aria-label="Platform introduction"
                        >
                            <div className="eyebrow">
                                <i className="dot" aria-hidden="true" />
                                {admin
                                    ? 'Restricted platform access'
                                    : 'Welcome back to SkyBound HQ'}
                            </div>
                            <h1>
                                {admin ? (
                                    <>
                                        One platform.
                                        <br />
                                        Complete control.
                                        <br />
                                        <em>SkyBound HQ.</em>
                                    </>
                                ) : (
                                    <>
                                        Your workspace.
                                        <br />
                                        Your team.
                                        <br />
                                        <em>Your command centre.</em>
                                    </>
                                )}
                            </h1>
                            <p>
                                {admin
                                    ? 'Access the platform control centre to manage subscriber organizations, billing, plans, and SkyBound HQ operations.'
                                    : 'Sign in to keep your customers, daily tasks and business operations moving — all from one connected workspace.'}
                            </p>
                            <div className="benefits">
                                {benefits.map(([Icon, title, description]) => (
                                    <div className="benefit" key={title}>
                                        <div
                                            className="benefiticon"
                                            aria-hidden="true"
                                        >
                                            <Icon />
                                        </div>
                                        <div>
                                            <strong>{title}</strong>
                                            <span>{description}</span>
                                        </div>
                                    </div>
                                ))}
                            </div>
                            <div className="note">
                                {admin
                                    ? 'This restricted portal is for authorized SkyBound HQ platform administrators only. Subscriber accounts must use the Subscriber Login portal.'
                                    : 'Secure subscriber access for organization administrators, branch administrators and authorized staff.'}
                            </div>
                        </section>
                        <section
                            className="authshell"
                            aria-labelledby="login-title"
                        >
                            <div className="authcard">
                                <div className="pill">
                                    <Sparkles size={13} aria-hidden="true" />
                                    <span>
                                        {admin
                                            ? 'SUPER ADMIN PORTAL'
                                            : 'SUBSCRIBER PORTAL'}
                                    </span>
                                </div>
                                <h2 id="login-title" tabIndex={-1}>
                                    {admin
                                        ? 'Platform administrator login'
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
                                                <label htmlFor="email">
                                                    Email address
                                                </label>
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
                                                        aria-invalid={
                                                            !!errors.email
                                                        }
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
                                                <label htmlFor="password">
                                                    Password
                                                </label>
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
                                                        aria-invalid={
                                                            !!errors.password
                                                        }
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
                                                            setShowPassword(
                                                                !showPassword,
                                                            )
                                                        }
                                                        aria-label={
                                                            showPassword
                                                                ? 'Hide password'
                                                                : 'Show password'
                                                        }
                                                        aria-pressed={
                                                            showPassword
                                                        }
                                                    >
                                                        {showPassword
                                                            ? 'Hide'
                                                            : 'Show'}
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
                                                        Protected administrator
                                                        access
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
                                                        href={request()}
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
                                                            ? 'Sign in to Admin Console'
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
                                        <ShieldCheck
                                            size={22}
                                            aria-hidden="true"
                                        />
                                        <div>
                                            <strong>Restricted access</strong>
                                            <span>
                                                Super Admin accounts must be
                                                provisioned by authorized
                                                platform operators. Access is
                                                limited to authorized
                                                administrators.
                                            </span>
                                        </div>
                                    </div>
                                ) : (
                                    <>
                                        <div className="separator">
                                            NEW TO SKYBOUND HQ?
                                        </div>
                                        <div className="signup">
                                            No subscription yet?{' '}
                                            <Link href="/pricing">
                                                Explore Plans →
                                            </Link>
                                        </div>
                                    </>
                                )}
                            </div>
                            <div className="adminnote">
                                {admin
                                    ? 'Customer or team member?'
                                    : 'Platform administrator?'}{' '}
                                <Link
                                    href={
                                        admin ? '/login' : '/super-admin/login'
                                    }
                                >
                                    {admin
                                        ? 'Subscriber Login'
                                        : 'Super Admin Login'}
                                </Link>
                            </div>
                        </section>
                    </main>
                    <footer className="footer">
                        <span>
                            © {new Date().getFullYear()} SkyBound HQ. All rights
                            reserved.
                        </span>
                        <div className="footerlinks">
                            <Link href="/legal/terms">Terms</Link>
                            <Link href="/legal/privacy">Privacy</Link>
                            <Link href="/">Home</Link>
                        </div>
                    </footer>
                </div>
            </div>
        </>
    );
}
