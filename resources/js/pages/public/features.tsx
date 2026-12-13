import { Head, Link } from '@inertiajs/react';
import {
    ArrowRight,
    Building2,
    ChartNoAxesCombined,
    ContactRound,
    Headset,
    ListChecks,
    UsersRound,
} from 'lucide-react';
import PublicNavbar from '@/components/public-navbar';
import {
    CardArt,
    DialerDemo,
    HowItWorks,
} from '@/components/public/feature-visuals';
import '../../../css/landing.css';
import '../../../css/features.css';

const capabilities = [
    {
        Icon: Headset,
        title: 'Smart Calling / Auto Dialing',
        featured: true,
        description:
            'The core of SkyBound HQ. Load your customer list and the dialer calls through it for you, one customer after another, so your agents spend their time talking instead of dialing.',
        items: [
            'Automatic call queue that dials customers one by one',
            'Unanswered calls skipped after 30 seconds',
            'Customer profile, product and history shown the moment they answer',
            'One-click outcome logging, then straight to the next call',
            'WhatsApp follow-up from the same screen',
            'Do Not Call customers kept out of the queue',
        ],
    },
    {
        Icon: ContactRound,
        title: 'Customer Database & CRM',
        art: 'crm',
        description:
            'Your call list, organized and ready to dial. Import customers from Excel and keep every record up to date after each call.',
        items: [
            'Excel customer import with auto-correction',
            'Customer lifecycle and lead outcome tracking',
            'Encrypted and masked IC details',
        ],
    },
    {
        Icon: ListChecks,
        title: 'Task Management',
        art: 'tasks',
        description:
            'Never miss a callback. Turn every "call me later" into an assigned follow-up with a due date.',
        items: [
            'Callback and follow-up tasks',
            'Due dates and task status',
            'Linked to the customer and their last call',
        ],
    },
    {
        Icon: UsersRound,
        title: 'Agent Management',
        art: 'agents',
        description:
            'Organize your calling team by branch and give each agent the access they need, nothing more.',
        items: [
            'Agents grouped by branch',
            'Role-based access',
            'One shared calling workspace',
        ],
    },
    {
        Icon: ChartNoAxesCombined,
        title: 'Reports & Analytics',
        art: 'reports',
        description:
            'See how your calling is converting: lead outcomes, pipeline and customer activity in one place.',
        items: [
            'Lead pipeline and outcome summaries',
            'Filters for focused reporting',
            'CSV exports',
        ],
    },
    {
        Icon: Building2,
        title: 'Headquarters & Branch Management',
        art: 'branches',
        description:
            'Run calling teams across headquarters and branches, with each team seeing only its own customers.',
        items: [
            'Organization and branch structure',
            'Branch-scoped customer records',
            'Consistent access controls',
        ],
    },
];

export default function Features() {
    return (
        <>
            <Head title="Auto-Dialing Features" />
            <PublicNavbar />
            <div className="sky-landing sky-features">
                <div className="page">
                    <div className="public-container">
                        <main id="features-main">
                            <section
                                className="features-hero"
                                aria-labelledby="features-title"
                            >
                                <div>
                                    <p className="features-eyebrow">
                                        Auto-dialing CRM
                                    </p>
                                    <h1 id="features-title">
                                        Your call list.
                                        <br />
                                        Dialed for you.
                                        <br />
                                        <span>More time selling.</span>
                                    </h1>
                                    <p className="features-intro">
                                        SkyBound HQ dials your customers
                                        automatically, shows who is on the line
                                        and keeps every outcome, callback and
                                        WhatsApp follow-up in one place, so your
                                        agents only spend time on real
                                        conversations.
                                    </p>
                                    <div className="features-actions">
                                        <Link
                                            href="/plans"
                                            className="btn primary"
                                        >
                                            Explore Plans{' '}
                                            <ArrowRight aria-hidden="true" />
                                        </Link>
                                        <a
                                            href="#demo"
                                            className="btn secondary"
                                        >
                                            Try the Demo
                                        </a>
                                    </div>
                                </div>
                                <HowItWorks />
                            </section>
                            <section
                                id="demo"
                                className="fv-demo-section"
                                aria-labelledby="demo-title"
                            >
                                <p className="features-eyebrow">
                                    Try it yourself
                                </p>
                                <h2 id="demo-title">
                                    See the dialer work through a call list.
                                </h2>
                                <p className="features-intro">
                                    An interactive demo with sample customers.
                                    No real calls are made.
                                </p>
                                <DialerDemo />
                            </section>
                            <section
                                id="capabilities"
                                className="features-capabilities"
                                aria-labelledby="capabilities-title"
                            >
                                <p className="features-eyebrow">
                                    Built around every call
                                </p>
                                <h2 id="capabilities-title">
                                    Everything your calling team needs.
                                </h2>
                                <p className="features-intro">
                                    Auto-dialing at the centre, with your
                                    customers, follow-ups, team and reports
                                    around it. Available features and usage
                                    limits depend on your subscription plan.
                                </p>
                                <div className="features-grid">
                                    {capabilities.map(
                                        ({
                                            Icon,
                                            title,
                                            description,
                                            items,
                                            featured,
                                            art,
                                        }) => (
                                            <article
                                                className={`features-card${featured ? ' features-card-featured' : ''}`}
                                                key={title}
                                            >
                                                <div className="features-icon">
                                                    <Icon aria-hidden="true" />
                                                </div>
                                                {featured && (
                                                    <span className="features-core">
                                                        Core feature
                                                    </span>
                                                )}
                                                {art && <CardArt kind={art} />}
                                                <h3>{title}</h3>
                                                <p>{description}</p>
                                                <ul>
                                                    {items.map((item) => (
                                                        <li key={item}>
                                                            {item}
                                                        </li>
                                                    ))}
                                                </ul>
                                            </article>
                                        ),
                                    )}
                                </div>
                            </section>
                            <section className="cta">
                                <div>
                                    <h2>
                                        Ready to put your call list on
                                        autopilot?
                                    </h2>
                                    <p>
                                        Pick a plan for your calling team and
                                        start auto-dialing your customers.
                                    </p>
                                </div>
                                <Link href="/plans" className="btn primary">
                                    View Plans <ArrowRight aria-hidden="true" />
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
                                <a href="/plans#faq">FAQs</a>
                            </div>
                        </footer>
                    </div>
                </div>
            </div>
        </>
    );
}
