import { Head, Link } from '@inertiajs/react';
import {
    ArrowDown,
    ArrowRight,
    Check,
    ChartNoAxesCombined,
    Headset,
    ListChecks,
    ShieldCheck,
    UsersRound,
} from 'lucide-react';
import PublicNavbar from '@/components/public-navbar';
import '../../../css/landing.css';

function WorkspacePreview() {
    return (
        <div
            className="visual"
            role="img"
            aria-label="Illustrative SkyBound HQ dashboard preview with sample customer, lead and team statistics. Not live platform data."
        >
            <div className="windowbar">
                <span className="windowtitle">Overview / Headquarters</span>
                <span className="windowdots" aria-hidden="true">
                    <i />
                    <i />
                    <i />
                </span>
            </div>
            <div className="metricrow">
                {[
                    ['Customers', '1,284'],
                    ['Active leads', '328'],
                    ['Team members', '24'],
                ].map(([label, value]) => (
                    <div className="metric" key={label}>
                        <span>{label}</span>
                        <strong>{value}</strong>
                    </div>
                ))}
            </div>
            <div className="chartpanel">
                <strong>Performance overview</strong>
                <small>Illustrative dashboard preview — sample data</small>
                <svg
                    className="chart"
                    viewBox="0 0 470 140"
                    preserveAspectRatio="none"
                    aria-hidden="true"
                >
                    <defs>
                        <linearGradient
                            id="landing-chart-area"
                            x1="0"
                            y1="0"
                            x2="0"
                            y2="1"
                        >
                            <stop
                                stopColor="var(--primary)"
                                stopOpacity=".37"
                            />
                            <stop
                                offset="1"
                                stopColor="var(--primary)"
                                stopOpacity="0"
                            />
                        </linearGradient>
                    </defs>
                    <path
                        d="M0 120H470 M0 85H470 M0 50H470 M0 15H470"
                        stroke="white"
                        strokeOpacity=".07"
                        fill="none"
                    />
                    <path
                        d="M0 122 C40 110 60 116 100 96 S160 108 200 71 S270 85 315 48 S390 60 470 14 L470 140 L0 140Z"
                        fill="url(#landing-chart-area)"
                    />
                    <path
                        d="M0 122 C40 110 60 116 100 96 S160 108 200 71 S270 85 315 48 S390 60 470 14"
                        stroke="var(--primary)"
                        strokeWidth="3"
                        strokeLinecap="round"
                        fill="none"
                    />
                </svg>
            </div>
            <div className="flowstrip">
                <div>Smart Calling</div>
                <div>Task Tracking</div>
                <div>Analytics</div>
            </div>
        </div>
    );
}

export default function Landing() {
    return (
        <>
            <PublicNavbar />
            <div className="sky-landing">
                <Head title="Your Command Centre" />
                <a className="skip-link" href="#main-content">
                    Skip to content
                </a>
                <div className="page">
                    <div className="public-container container">
                        <main id="main-content">
                            <section className="hero" id="home">
                                <div>
                                    <div className="eyebrow">
                                        <span className="dot" />
                                        One platform. Complete control.
                                    </div>
                                    <h1>
                                        Your business.
                                        <br />
                                        Your team.
                                        <br />
                                        <em>One command centre.</em>
                                    </h1>
                                    <p>
                                        Bring customer relationships, smart
                                        calling, team tasks and performance
                                        insights together in one streamlined
                                        workspace built for growing businesses.
                                    </p>
                                    <div className="heroactions">
                                        <Link
                                            className="btn primary"
                                            href="/pricing"
                                        >
                                            Start with SkyBound HQ{' '}
                                            <ArrowRight aria-hidden="true" />
                                        </Link>
                                        <a
                                            className="btn secondary"
                                            href="#access"
                                        >
                                            Explore Login Options{' '}
                                            <ArrowDown aria-hidden="true" />
                                        </a>
                                    </div>
                                    <div className="trust">
                                        {[
                                            'Centralized operations',
                                            'Team collaboration',
                                            'Secure access',
                                        ].map((label) => (
                                            <span key={label}>
                                                <Check
                                                    className="check"
                                                    aria-hidden="true"
                                                />
                                                {label}
                                            </span>
                                        ))}
                                    </div>
                                </div>
                                <WorkspacePreview />
                            </section>
                            <section className="section" id="access">
                                <div className="sectionhead">
                                    <div className="kicker">
                                        Access SkyBound HQ
                                    </div>
                                    <h2>Choose your login portal</h2>
                                    <p>
                                        Dedicated access for subscribers and
                                        platform administrators — with the right
                                        tools and permissions for each account.
                                    </p>
                                </div>
                                <div className="login-grid">
                                    <article className="login-card interactive-card">
                                        <div className="iconbox">
                                            <UsersRound aria-hidden="true" />
                                        </div>
                                        <h3>Subscriber Login</h3>
                                        <p>
                                            For business owners, organization
                                            administrators and team members
                                            using SkyBound HQ to manage daily
                                            operations.
                                        </p>
                                        <Link
                                            className="btn green"
                                            href="/login"
                                        >
                                            Continue as Subscriber{' '}
                                            <ArrowRight aria-hidden="true" />
                                        </Link>
                                        <div className="tiny">
                                            New here?{' '}
                                            <Link
                                                href="/pricing"
                                                className="plans-link"
                                            >
                                                View subscription plans
                                            </Link>
                                        </div>
                                    </article>
                                    <article className="login-card admin interactive-card">
                                        <div className="iconbox">
                                            <ShieldCheck aria-hidden="true" />
                                        </div>
                                        <h3>Super Admin Login</h3>
                                        <p>
                                            Restricted access for authorized
                                            SkyBound HQ platform administrators
                                            to manage subscribers, payments and
                                            settings.
                                        </p>
                                        <Link
                                            className="btn admin-btn"
                                            href="/super-admin/login"
                                        >
                                            Continue as Super Admin{' '}
                                            <ArrowRight aria-hidden="true" />
                                        </Link>
                                        <div className="tiny">
                                            Authorized platform personnel only
                                        </div>
                                    </article>
                                </div>
                                <div className="features" id="features">
                                    {[
                                        {
                                            icon: Headset,
                                            title: 'Smart Calling & CRM',
                                            copy: 'Bring customer profiles, calling workflows and follow-ups into a connected workspace.',
                                        },
                                        {
                                            icon: ListChecks,
                                            title: 'Team & Task Management',
                                            copy: 'Organize tasks, assign responsibilities and keep every branch aligned.',
                                        },
                                        {
                                            icon: ChartNoAxesCombined,
                                            title: 'Reports & Insights',
                                            copy: 'Make business decisions with organized operational data and clear reporting.',
                                        },
                                    ].map((feature) => (
                                        <article
                                            className="feature interactive-card"
                                            key={feature.title}
                                        >
                                            <div className="fi">
                                                <feature.icon aria-hidden="true" />
                                            </div>
                                            <strong>{feature.title}</strong>
                                            <p>{feature.copy}</p>
                                        </article>
                                    ))}
                                </div>
                            </section>
                            <section className="cta" id="get-started">
                                <div>
                                    <h2>Ready to take control?</h2>
                                    <p>
                                        Select a plan, create your account and
                                        get started with SkyBound HQ.
                                    </p>
                                </div>
                                <Link className="btn primary" href="/pricing">
                                    Explore Subscription Plans{' '}
                                    <ArrowRight aria-hidden="true" />
                                </Link>
                            </section>
                        </main>
                        <footer>
                            <span>
                                © {new Date().getFullYear()} SkyBound HQ. All
                                rights reserved.
                            </span>
                            <div>
                                <Link href="/legal/terms">Terms</Link>
                                <Link href="/legal/privacy">Privacy</Link>
                                <Link href="/login">Account Help</Link>
                            </div>
                        </footer>
                    </div>
                </div>
            </div>
        </>
    );
}
