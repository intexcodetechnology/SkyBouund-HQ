import { Head, Link } from '@inertiajs/react';
import {
    ArrowRight,
    Building2,
    ChartNoAxesCombined,
    ContactRound,
    Headset,
    ListChecks,
    ShieldCheck,
    UsersRound,
} from 'lucide-react';
import PublicNavbar from '@/components/public-navbar';
import '../../../css/landing.css';
import '../../../css/features.css';

const capabilities = [
    {
        Icon: Headset,
        title: 'Smart Calling / Auto Dialing',
        description:
            'Prepare calling workflows with customer context, lead outcomes and follow-up history. Live telephony integration is in progress.',
        items: [
            'Customer calling workspace',
            'Lead outcomes and conversation context',
            'Connected follow-up preparation',
        ],
    },
    {
        Icon: ContactRound,
        title: 'Customer Database & CRM',
        description:
            'Keep customer information organized, searchable and ready for your next conversation.',
        items: [
            'Excel customer import with validation',
            'Customer lifecycle and lead tracking',
            'Encrypted and masked IC details',
        ],
    },
    {
        Icon: ListChecks,
        title: 'Task Management',
        description:
            'Turn the next customer action into clear, assigned work that your team can follow through.',
        items: [
            'Assigned follow-up tasks',
            'Due dates and task status',
            'Customer-linked responsibilities',
        ],
    },
    {
        Icon: UsersRound,
        title: 'Agent Management',
        description:
            'Understand who belongs to each branch and keep team responsibilities visible.',
        items: [
            'Branch membership visibility',
            'Role-based access',
            'A shared operational workspace',
        ],
    },
    {
        Icon: ChartNoAxesCombined,
        title: 'Reports & Analytics',
        description:
            'Review customer and lead activity, filter operational reports and export the data you need.',
        items: [
            'Customer and lead summaries',
            'Filters for focused reporting',
            'Operational data exports',
        ],
    },
    {
        Icon: Building2,
        title: 'Headquarters & Branch Management',
        description:
            'Keep work organized across headquarters and branches, with access scoped to each authorized workspace.',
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
            <Head title="Features" />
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
                                        One connected workspace
                                    </p>
                                    <h1 id="features-title">
                                        Your customers.
                                        <br />
                                        Your team.
                                        <br />
                                        <span>A clearer way forward.</span>
                                    </h1>
                                    <p className="features-intro">
                                        Bring customer information, calling
                                        preparation, follow-ups and team
                                        visibility together in SkyBound HQ.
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
                                            href="#capabilities"
                                            className="btn secondary"
                                        >
                                            Explore Features
                                        </a>
                                    </div>
                                </div>
                                <figure
                                    className="features-workflow"
                                    aria-label="Customer profiles connect to follow-up tasks, team responsibilities and reporting."
                                >
                                    <div className="features-workflow-heading">
                                        <span>SkyBound HQ</span>
                                        <ShieldCheck
                                            size={20}
                                            aria-hidden="true"
                                        />
                                    </div>
                                    <h2>From information to action.</h2>
                                    <div className="features-flow-nodes">
                                        {[
                                            {
                                                Icon: ContactRound,
                                                label: 'Customer profiles',
                                            },
                                            {
                                                Icon: ListChecks,
                                                label: 'Follow-up tasks',
                                            },
                                            {
                                                Icon: UsersRound,
                                                label: 'Your team',
                                            },
                                        ].map(({ Icon, label }) => (
                                            <div
                                                className="features-flow-node"
                                                key={label}
                                            >
                                                <Icon
                                                    size={26}
                                                    aria-hidden="true"
                                                />
                                                <strong>{label}</strong>
                                            </div>
                                        ))}
                                    </div>
                                    <div className="features-flow-insights">
                                        <ChartNoAxesCombined aria-hidden="true" />
                                        <div>
                                            <strong>
                                                Shared operational visibility
                                            </strong>
                                            <span>
                                                Customer activity · Team
                                                responsibilities · Next steps
                                            </span>
                                        </div>
                                    </div>
                                    <figcaption>
                                        A connected workflow, with access scoped
                                        to your organization and branch.
                                    </figcaption>
                                </figure>
                            </section>
                            <section
                                id="capabilities"
                                className="features-capabilities"
                                aria-labelledby="capabilities-title"
                            >
                                <p className="features-eyebrow">
                                    Built around your daily work
                                </p>
                                <h2 id="capabilities-title">
                                    The capabilities behind your command centre.
                                </h2>
                                <p className="features-intro">
                                    Explore the platform. Available feature
                                    access and usage limits depend on your
                                    configured subscription plan.
                                </p>
                                <div className="features-grid">
                                    {capabilities.map(
                                        ({
                                            Icon,
                                            title,
                                            description,
                                            items,
                                        }) => (
                                            <article
                                                className="features-card"
                                                key={title}
                                            >
                                                <div className="features-icon">
                                                    <Icon aria-hidden="true" />
                                                </div>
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
                                        Find the right fit for your
                                        organization.
                                    </h2>
                                    <p>
                                        Review available plans, configured
                                        features and limits before getting
                                        started.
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
