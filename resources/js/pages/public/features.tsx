import { Head } from '@inertiajs/react';
import {
    ArrowRight,
    Building2,
    ChartNoAxesCombined,
    ContactRound,
    ListChecks,
    ShieldCheck,
    UsersRound,
} from 'lucide-react';
import CheckoutLink from '@/components/checkout-link';
import PublicNavbar from '@/components/public-navbar';
import { CallMock, CheckList, CtaBand, Section, SectionHead, TryDemo } from '@/components/public/marketing';
import '../../../css/marketing.css';

const dialing = [
    'Calls your customer list one by one',
    'Skips numbers that don’t answer within 30 seconds',
    'Shows the customer’s profile, product and history when they answer',
    'One click to log the outcome, then on to the next call',
    'WhatsApp follow-up from the same screen',
    'Keeps Do Not Call customers out of the queue',
];

const capabilities = [
    {
        Icon: ContactRound,
        title: 'Customer database',
        copy: 'Your call list, organized and ready to dial. Import customers from Excel and keep every record up to date after each call.',
        items: ['Excel import with automatic clean-up', 'Customer status and lead outcome tracking', 'Encrypted, masked IC numbers'],
    },
    {
        Icon: ListChecks,
        title: 'Callbacks & tasks',
        copy: 'Turn every “call me later” into an assigned follow-up with a due date.',
        items: ['Callback and follow-up tasks', 'Due dates and task status', 'Linked to the customer and their last call'],
    },
    {
        Icon: UsersRound,
        title: 'Agent management',
        copy: 'Organize your calling team and give each agent the access they need, nothing more.',
        items: ['Agents grouped by branch', 'Role-based access', 'One shared calling workspace'],
    },
    {
        Icon: ChartNoAxesCombined,
        title: 'Reports & analytics',
        copy: 'See how your calling converts: lead outcomes, pipeline and customer activity in one place.',
        items: ['Pipeline and outcome summaries', 'Filters for focused reports', 'CSV export'],
    },
    {
        Icon: Building2,
        title: 'Headquarters & branches',
        copy: 'Run calling teams across headquarters and branches, with each team seeing only its own customers.',
        items: ['Organization and branch structure', 'Branch-scoped customer records', 'Consistent access controls'],
    },
    {
        Icon: ShieldCheck,
        title: 'Security & audit',
        copy: 'Customer data stays protected, and every important change can be traced.',
        items: ['Encrypted customer data', 'Audit trail of imports, edits and exports', 'Restricted Super Admin portal'],
    },
];

export default function Features() {
    return (
        <>
            <Head title="Auto-Dialing Features" />
            <PublicNavbar />
            <div className="mk">
                <main id="features-main">
                    <section className="mk-hero mk-hero-narrow" aria-labelledby="features-title">
                        <div className="mk-wrap">
                            <p className="mk-kicker">Features</p>
                            <h1 id="features-title">
                                Your call list, dialed for you.
                                <br />
                                <mark>More time selling.</mark>
                            </h1>
                            <p className="mk-lead">
                                SkyBound HQ dials your customers, shows who is on the line and keeps every outcome, callback and
                                WhatsApp follow-up in one place.
                            </p>
                            <div className="mk-actions">
                                <CheckoutLink className="mk-btn primary">
                                    Get Started <ArrowRight aria-hidden="true" />
                                </CheckoutLink>
                                <a className="mk-btn secondary" href="#demo">
                                    Try the demo
                                </a>
                            </div>
                        </div>
                    </section>

                    <Section alt labelledBy="dialer-title">
                        <div className="mk-feature">
                            <div>
                                <span className="mk-tag">Core feature</span>
                                <h2 id="dialer-title">Smart calling &amp; auto-dialing</h2>
                                <p>
                                    Load your customer list and the dialer works through it for you, one customer after another,
                                    so agents spend their time talking instead of dialing.
                                </p>
                                <CheckList items={dialing} />
                            </div>
                            <CallMock />
                        </div>
                    </Section>

                    <Section id="demo" labelledBy="demo-title">
                        <SectionHead id="demo-title" title="Try it yourself">
                            Run a sample call queue and see what your agents would see. No real calls are made.
                        </SectionHead>
                        <TryDemo />
                    </Section>

                    <Section alt labelledBy="capabilities-title">
                        <SectionHead id="capabilities-title" title="Everything else your calling team needs">
                            Available features and usage limits depend on your subscription plan.
                        </SectionHead>
                        <div className="mk-cards">
                            {capabilities.map(({ Icon, title, copy, items }) => (
                                <article key={title} className="mk-card">
                                    <Icon aria-hidden="true" />
                                    <h3>{title}</h3>
                                    <p>{copy}</p>
                                    <CheckList items={items} small />
                                </article>
                            ))}
                        </div>
                    </Section>

                    <CtaBand
                        title="Ready to put your call list on autopilot?"
                        text="Pick a plan for your calling team and start auto-dialing your customers."
                    />
                </main>
            </div>
        </>
    );
}
