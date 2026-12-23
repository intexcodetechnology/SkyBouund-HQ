import { Head, Link } from '@inertiajs/react';
import {
    ArrowRight,
    BellRing,
    ChartNoAxesCombined,
    ContactRound,
    KeyRound,
    ListChecks,
    LockKeyhole,
    UsersRound,
} from 'lucide-react';
import CheckoutLink from '@/components/checkout-link';
import PublicNavbar from '@/components/public-navbar';
import ConsoleDemo from '@/components/public/console-demo';
import { CallMock, CtaBand, Faq, Section, SectionHead } from '@/components/public/marketing';
import '../../../css/marketing.css';

const steps = [
    {
        title: 'Import your call list',
        copy: 'Upload the Excel sheet your team already uses. Phone numbers and statuses are cleaned up, and you check every row before it is saved.',
    },
    {
        title: 'Start dialing',
        copy: 'SkyBound HQ calls customers one after another. Numbers that do not answer within 30 seconds are skipped. When someone picks up, their profile is already on screen.',
    },
    {
        title: 'Log the outcome',
        copy: 'One click records Interested, Call Back or Not Interested. A callback becomes a task with a due date, and WhatsApp is one click away.',
    },
];

const platform = [
    { Icon: ContactRound, title: 'Customer database', copy: 'Import from Excel, track each customer’s status and keep IC numbers encrypted.' },
    { Icon: ListChecks, title: 'Callbacks & tasks', copy: 'Every “call me later” becomes an assigned task with a due date.' },
    { Icon: UsersRound, title: 'Agents & branches', copy: 'Group your calling team by branch. Each person gets only the access they need.' },
    { Icon: ChartNoAxesCombined, title: 'Reports', copy: 'See how calls convert, filter by status and export to CSV.' },
];

const security = [
    { Icon: LockKeyhole, title: 'Encrypted customer data', copy: 'IC numbers are encrypted in the database and shown masked on screen.' },
    { Icon: KeyRound, title: 'Branch and role access', copy: 'Agents see only their own branch. Managers and admins get exactly the rights they need.' },
    { Icon: BellRing, title: 'Audit trail', copy: 'Imports, edits, exports and outcome changes are recorded with who did them and when.' },
];

const industries = ['Water filters', 'Air purifiers', 'Aircond servicing', 'Home appliances', 'Insurance renewals', 'Solar & energy'];

const faqs = [
    {
        q: 'What is auto-dialing?',
        a: 'Instead of agents typing each number, SkyBound HQ calls your customer list one after another. When someone answers, the agent sees that customer’s profile straight away. Numbers that do not answer within 30 seconds are skipped.',
    },
    {
        q: 'Do I need to change how my team works?',
        a: 'No. Import the Excel sheet you already use, and the system cleans up phone numbers and status wording. Agents keep talking to customers; they just stop dialing by hand.',
    },
    {
        q: 'Can it send WhatsApp messages?',
        a: 'Yes. After a call, agents can open a WhatsApp chat with that customer from the same screen to send details or a brochure.',
    },
    {
        q: 'What happens to customers marked Do Not Call?',
        a: 'They are kept out of the call queue, and the call and WhatsApp buttons are blocked for them.',
    },
    {
        q: 'Can I run more than one branch?',
        a: 'Yes. Headquarters can manage several branches, and each branch only sees its own customers and tasks.',
    },
    {
        q: 'How is pricing calculated?',
        a: 'Plans are per organization, with limits on users, agents and branches. See the Plans page for the current options.',
    },
];

export default function Landing() {
    return (
        <>
            <Head title="Auto-Dialing CRM for Sales Teams" />
            <PublicNavbar />
            <div className="mk">
                <a className="skip-link" href="#main-content">
                    Skip to content
                </a>
                <main id="main-content">
                    <section className="mk-hero" aria-labelledby="hero-title">
                        <div className="mk-wrap mk-hero-grid">
                            <div>
                                <p className="mk-kicker">Auto-dialing CRM for sales teams</p>
                                <h1 id="hero-title">
                                    Auto-dial your customer list.
                                    <br />
                                    <mark>Close more sales.</mark>
                                </h1>
                                <p className="mk-lead">
                                    SkyBound HQ calls your customers one by one, skips numbers that don’t answer and shows the
                                    right customer profile the moment someone picks up.
                                </p>
                                <div className="mk-actions">
                                    <CheckoutLink className="mk-btn primary">
                                        Get Started <ArrowRight aria-hidden="true" />
                                    </CheckoutLink>
                                    <Link className="mk-btn secondary" href="/features">
                                        See how it works
                                    </Link>
                                </div>
                            </div>
                            <CallMock />
                        </div>
                    </section>

                    <div className="mk-industries">
                        <div className="mk-wrap">
                            <span>Built for teams that sell by phone</span>
                            <ul>
                                {industries.map((item) => (
                                    <li key={item}>{item}</li>
                                ))}
                            </ul>
                        </div>
                    </div>

                    <section className="mk-section" id="demo" aria-labelledby="demo-title">
                        <div className="mk-wrap">
                            <SectionHead id="demo-title" title="See the system in action">
                                This is the calling screen your agents work in. Try it: tick customers, press Start Auto Call, pick a
                                product and watch the WhatsApp message fill in. Everything here is sample data.
                            </SectionHead>
                        </div>
                        <div className="mk-wrap mk-demo-wrap">
                            <ConsoleDemo />
                        </div>
                    </section>

                    <Section alt labelledBy="steps-title">
                        <SectionHead id="steps-title" title="How it works">
                            From spreadsheet to first call in one afternoon.
                        </SectionHead>
                        <ol className="mk-steps">
                            {steps.map((step, i) => (
                                <li key={step.title}>
                                    <span className="mk-step-no">{i + 1}</span>
                                    <h3>{step.title}</h3>
                                    <p>{step.copy}</p>
                                </li>
                            ))}
                        </ol>
                    </Section>

                    <Section labelledBy="platform-title">
                        <div className="mk-split">
                            <div className="mk-head">
                                <h2 id="platform-title">Everything around the call, in one place.</h2>
                                <p>Your customers, follow-ups, team and reports live next to the dialer, so nothing gets lost between calls.</p>
                                <Link className="mk-link" href="/features">
                                    See all features <ArrowRight aria-hidden="true" />
                                </Link>
                            </div>
                            <div className="mk-items">
                                {platform.map(({ Icon, title, copy }) => (
                                    <div key={title}>
                                        <Icon aria-hidden="true" />
                                        <h3>{title}</h3>
                                        <p>{copy}</p>
                                    </div>
                                ))}
                            </div>
                        </div>
                    </Section>

                    <Section alt labelledBy="security-title">
                        <SectionHead id="security-title" title="Customer data you can trust your team with" />
                        <div className="mk-cols">
                            {security.map(({ Icon, title, copy }) => (
                                <div key={title}>
                                    <Icon aria-hidden="true" />
                                    <h3>{title}</h3>
                                    <p>{copy}</p>
                                </div>
                            ))}
                        </div>
                    </Section>

                    <Section labelledBy="faq-title">
                        <Faq items={faqs} intro="Short answers about how SkyBound HQ works." />
                    </Section>

                    <CtaBand
                        title="Put your call list on autopilot."
                        text="Choose a plan for your calling team and make your first auto-dialed call today."
                    />
                </main>
            </div>
        </>
    );
}
