import { Head, Link } from '@inertiajs/react';
import {
    ArrowRight,
    Check,
    ChartNoAxesCombined,
    ContactRound,
    ListChecks,
    MessageCircle,
    PhoneCall,
    PhoneOff,
    SkipForward,
    ShieldCheck,
    UsersRound,
} from 'lucide-react';
import { useEffect, useState } from 'react';
import PublicNavbar from '@/components/public-navbar';
import { CardArt } from '@/components/public/feature-visuals';
import {
    Faq,
    HeroShowcase,
    StartPicture,
    UseCases,
    securityPoints,
} from '@/components/public/home-sections';
import '../../../css/landing.css';
import '../../../css/features.css';

const callList = [
    {
        name: 'Aisyah Rahman',
        initials: 'AR',
        detail: '+60 12-••• 4821 · Water Filter renewal',
        product: 'Water Filter · Renewal',
        answers: true,
        outcome: 'Interested',
    },
    {
        name: 'Ravi Kumar',
        initials: 'RK',
        detail: '+60 17-••• 6655 · Air Purifier',
        product: 'Air Purifier · New lead',
        answers: false,
        outcome: 'Skipped',
    },
    {
        name: 'Daniel Lim',
        initials: 'DL',
        detail: '+60 19-••• 7766 · Aircond Inverter',
        product: 'Aircond · Follow up',
        answers: true,
        outcome: 'Call Back',
    },
    {
        name: 'Siti Nurhaliza',
        initials: 'SN',
        detail: '+60 13-••• 1440 · Water Filter',
        product: 'Water Filter · Expired',
        answers: true,
        outcome: 'Follow Up',
    },
];
const outcomeChips = ['Interested', 'Call Back', 'Follow Up', 'Not Interested'];

/** Hero picture: a dialer session that plays by itself (sample data, no calls are placed). */
function DialerPreview() {
    const [index, setIndex] = useState(0);
    const [phase, setPhase] = useState<'ringing' | 'connected' | 'logged'>(
        'ringing',
    );
    const [seconds, setSeconds] = useState(0);
    const [called, setCalled] = useState(38);
    const customer = callList[index];

    useEffect(() => {
        if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
            setPhase('connected');
            setSeconds(18);
            return;
        }
        const timer = window.setInterval(() => setSeconds((s) => s + 1), 1000);
        return () => window.clearInterval(timer);
    }, []);

    useEffect(() => {
        if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
            return;
        }
        const next = () => {
            setIndex((i) => (i + 1) % callList.length);
            setCalled((c) => (c >= 119 ? 38 : c + 1));
            setPhase('ringing');
            setSeconds(0);
        };
        if (phase === 'ringing' && customer.answers && seconds >= 3) {
            setPhase('connected');
            setSeconds(0);
        } else if (phase === 'ringing' && !customer.answers && seconds >= 4) {
            next();
        } else if (phase === 'connected' && seconds >= 4) {
            setPhase('logged');
        } else if (phase === 'logged' && seconds >= 6) {
            next();
        }
    }, [seconds, phase, customer.answers]);

    const state =
        phase === 'ringing'
            ? customer.answers
                ? 'Ringing…'
                : seconds >= 2
                  ? 'No answer · skipping'
                  : 'Ringing…'
            : 'Now talking';
    const clock =
        phase === 'ringing'
            ? `00:${String(Math.min(seconds * 8, 30)).padStart(2, '0')}`
            : `00:${String(seconds + 12).padStart(2, '0')}`;
    const upcoming = [1, 2, 3].map(
        (offset) => callList[(index + offset) % callList.length],
    );

    return (
        <div
            className="visual dialer"
            role="img"
            aria-label="Animated illustration of the SkyBound HQ auto-dialer: customers are called one after another, unanswered calls are skipped and each outcome is logged. Sample data, not live platform data."
        >
            <div className="windowbar">
                <span className="windowtitle">Auto Dialer · Live session</span>
                <span className={`dial-state ${phase}`}>
                    <i aria-hidden="true" />
                    {phase === 'ringing' ? 'Dialing' : 'Connected'}
                </span>
            </div>
            <div className={`nowcalling ${phase}`} key={index}>
                <div className="caller">
                    <span
                        className={`avatar ${phase === 'ringing' ? 'ringing' : ''}`}
                        aria-hidden="true"
                    >
                        {customer.initials}
                        {phase === 'ringing' && (
                            <>
                                <b />
                                <b />
                            </>
                        )}
                    </span>
                    <div>
                        <small>{state}</small>
                        <strong>{customer.name}</strong>
                        <span>{customer.detail}</span>
                    </div>
                    <span className="timer">{clock}</span>
                </div>
                <div className="outcomes" aria-hidden="true">
                    {outcomeChips.map((chip) => (
                        <span
                            key={chip}
                            className={
                                phase === 'logged' && chip === customer.outcome
                                    ? chip === 'Not Interested'
                                        ? 'bad picked'
                                        : 'good picked'
                                    : ''
                            }
                        >
                            {phase === 'logged' &&
                                chip === customer.outcome && <Check />}
                            {chip}
                        </span>
                    ))}
                </div>
                <div className="callactions" aria-hidden="true">
                    <span className="hangup">
                        <PhoneOff /> End call
                    </span>
                    <span className="wa">
                        <MessageCircle /> WhatsApp
                    </span>
                    <span className="next">
                        <SkipForward /> Next customer
                    </span>
                </div>
            </div>
            <div className="queue">
                <div className="queuehead">
                    <strong>Call queue</strong>
                    <small>
                        Illustrative auto-dialer preview — sample data
                    </small>
                </div>
                <div className="queuebar" aria-hidden="true">
                    <span style={{ width: `${(called / 120) * 100}%` }} />
                </div>
                <p className="queuecount">
                    <b>{called}</b> of <b>120</b> customers called today
                </p>
                <ul>
                    {upcoming.map((item, position) => (
                        <li key={`${index}-${item.name}`}>
                            <PhoneCall aria-hidden="true" />
                            <div>
                                <strong>{item.name}</strong>
                                <span>{item.product}</span>
                            </div>
                            <em className={position === 0 ? 'next' : 'queued'}>
                                {position === 0 ? 'Next' : 'Queued'}
                            </em>
                        </li>
                    ))}
                </ul>
            </div>
        </div>
    );
}

const benefits = [
    {
        n: '01',
        title: 'Talk more, dial less',
        copy: 'The dialer works through your list for you. Agents spend their day in conversations, not typing numbers or waiting on rings.',
    },
    {
        n: '02',
        title: 'No time lost on unanswered calls',
        copy: 'No answer in 30 seconds? The call is skipped and the next customer is dialed straight away.',
    },
    {
        n: '03',
        title: 'Every outcome captured',
        copy: 'One click logs Interested, Call Back or Not Interested, creates the follow-up task and keeps your pipeline up to date.',
    },
];

const industries = [
    'Water filters',
    'Air purifiers',
    'Aircond servicing',
    'Home appliances',
    'Insurance renewals',
    'Solar & energy',
];

export default function Landing() {
    return (
        <>
            <PublicNavbar />
            <div className="sky-landing home">
                <Head title="Auto-Dialing CRM for Sales Teams" />
                <a className="skip-link" href="#main-content">
                    Skip to content
                </a>
                <div className="page">
                    <div className="public-container container">
                        <main id="main-content">
                            <section className="home-hero" id="home">
                                <div className="eyebrow">
                                    <span className="dot" />
                                    Auto-dialing CRM for sales teams
                                </div>
                                <h1>
                                    Auto-dial your customer list.
                                    <br />
                                    <em>Close more sales.</em>
                                </h1>
                                <p>
                                    SkyBound HQ calls your customers one by one,
                                    skips unanswered numbers and puts the right
                                    profile on screen the moment someone picks
                                    up.
                                </p>
                                <div className="heroactions">
                                    <a className="btn secondary" href="#access">
                                        Log in
                                    </a>
                                    <Link className="btn primary" href="/plans">
                                        Start auto-dialing{' '}
                                        <ArrowRight aria-hidden="true" />
                                    </Link>
                                </div>
                                <HeroShowcase dialer={<DialerPreview />} />
                                <div className="home-industries">
                                    <span>
                                        Built for teams that sell by phone
                                    </span>
                                    <ul>
                                        {industries.map((item) => (
                                            <li key={item}>{item}</li>
                                        ))}
                                    </ul>
                                </div>
                            </section>

                            <section
                                className="home-section"
                                aria-labelledby="benefits-title"
                            >
                                <p className="features-eyebrow">
                                    Why auto-dialing
                                </p>
                                <h2 id="benefits-title">
                                    Call more customers in the same working day.
                                </h2>
                                <div className="home-benefits">
                                    {benefits.map((item) => (
                                        <article
                                            key={item.n}
                                            className="interactive-card"
                                        >
                                            <span>{item.n}</span>
                                            <h3>{item.title}</h3>
                                            <p>{item.copy}</p>
                                        </article>
                                    ))}
                                </div>
                            </section>

                            <section
                                className="home-section"
                                aria-labelledby="usecases-title"
                            >
                                <p className="features-eyebrow">Use cases</p>
                                <h2 id="usecases-title">
                                    One dialer for every kind of sales call.
                                </h2>
                                <p className="features-intro">
                                    Pick a use case to see how a typical call
                                    goes, and what SkyBound HQ does with the
                                    result.
                                </p>
                                <UseCases />
                            </section>

                            <section
                                className="home-section"
                                aria-labelledby="platform-title"
                            >
                                <p className="features-eyebrow">The platform</p>
                                <h2 id="platform-title">
                                    Everything around the call, in one place.
                                </h2>
                                <div
                                    className="features home-platform"
                                    id="features"
                                >
                                    {[
                                        {
                                            icon: ContactRound,
                                            art: 'crm',
                                            title: 'Customer database',
                                            copy: 'Import from Excel, track lifecycle and lead outcomes, and keep IC details encrypted.',
                                        },
                                        {
                                            icon: ListChecks,
                                            art: 'tasks',
                                            title: 'Callbacks & tasks',
                                            copy: 'Every "call me later" becomes an assigned task with a due date.',
                                        },
                                        {
                                            icon: UsersRound,
                                            art: 'agents',
                                            title: 'Agents & branches',
                                            copy: 'Group your calling team by branch with role-based access.',
                                        },
                                        {
                                            icon: ChartNoAxesCombined,
                                            art: 'reports',
                                            title: 'Reports',
                                            copy: 'See how calls convert, filter by status and export to CSV.',
                                        },
                                    ].map((feature) => (
                                        <article
                                            className="feature interactive-card"
                                            key={feature.title}
                                        >
                                            <CardArt kind={feature.art} />
                                            <div className="fi">
                                                <feature.icon aria-hidden="true" />
                                            </div>
                                            <strong>{feature.title}</strong>
                                            <p>{feature.copy}</p>
                                        </article>
                                    ))}
                                </div>
                            </section>

                            <section
                                className="home-section"
                                aria-labelledby="security-title"
                            >
                                <p className="features-eyebrow">Security</p>
                                <h2 id="security-title">
                                    Customer data you can trust your team with.
                                </h2>
                                <div className="home-security">
                                    {securityPoints.map(
                                        ({ Icon, title, copy }) => (
                                            <article key={title}>
                                                <Icon aria-hidden="true" />
                                                <h3>{title}</h3>
                                                <p>{copy}</p>
                                            </article>
                                        ),
                                    )}
                                </div>
                            </section>

                            <section
                                className="home-section"
                                aria-labelledby="start-title"
                            >
                                <p className="features-eyebrow">Get started</p>
                                <h2 id="start-title">
                                    From spreadsheet to first call in one
                                    afternoon.
                                </h2>
                                <div className="home-start">
                                    <article>
                                        <div>
                                            <h3>Import your call list</h3>
                                            <p>
                                                Upload the Excel sheet your team
                                                already uses. Phone numbers and
                                                statuses are corrected for you,
                                                and you review every row before
                                                it is saved.
                                            </p>
                                            <Link
                                                className="btn primary"
                                                href="/plans"
                                            >
                                                Choose a plan{' '}
                                                <ArrowRight aria-hidden="true" />
                                            </Link>
                                        </div>
                                        <StartPicture kind="import" />
                                    </article>
                                    <article>
                                        <div>
                                            <h3>Watch your pipeline move</h3>
                                            <p>
                                                Every call outcome updates the
                                                dashboard, so managers see which
                                                leads are interested, waiting
                                                for a callback or closed.
                                            </p>
                                            <Link
                                                className="btn secondary"
                                                href="/features"
                                            >
                                                See all features{' '}
                                                <ArrowRight aria-hidden="true" />
                                            </Link>
                                        </div>
                                        <StartPicture kind="track" />
                                    </article>
                                </div>
                            </section>

                            <section
                                className="home-section home-faq-section"
                                aria-labelledby="faq-title"
                            >
                                <p className="features-eyebrow">FAQ</p>
                                <h2 id="faq-title">
                                    Frequently asked questions
                                </h2>
                                <Faq />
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
                                                href="/plans"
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
                            </section>

                            <section className="cta" id="get-started">
                                <div>
                                    <h2>Put your call list on autopilot.</h2>
                                    <p>
                                        Choose a plan for your calling team and
                                        make your first auto-dialed call today.
                                    </p>
                                </div>
                                <div className="home-cta-actions">
                                    <a className="btn secondary" href="#access">
                                        Log in
                                    </a>
                                    <Link className="btn primary" href="/plans">
                                        Start auto-dialing{' '}
                                        <ArrowRight aria-hidden="true" />
                                    </Link>
                                </div>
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
