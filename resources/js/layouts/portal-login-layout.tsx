import type { ReactNode } from 'react';
import {
    ChartNoAxesCombined,
    ListChecks,
    ShieldCheck,
    Users,
} from 'lucide-react';
import AppLogo from '@/components/app-logo';
import '../../css/login.css';

/** Dedicated public login layout: intentionally does not render PublicNavbar. */
export default function PortalLoginLayout({
    admin,
    children,
}: {
    admin: boolean;
    children: ReactNode;
}) {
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
                        <div className="login-brand">
                            <AppLogo />
                        </div>
                        <div className="eyebrow">
                            <i className="dot" aria-hidden="true" />
                            {admin
                                ? 'Restricted platform access'
                                : 'Welcome back to SkyBound HQ'}
                        </div>
                        <h1>
                            {admin ? (
                                <>
                                    Platform management.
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
                        {children}
                    </section>
                </main>
            </div>
        </div>
    );
}
