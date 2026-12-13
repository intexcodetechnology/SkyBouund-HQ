import {
    BellRing,
    CalendarClock,
    Check,
    ChevronDown,
    ContactRound,
    FileSpreadsheet,
    History,
    KeyRound,
    LockKeyhole,
    MessageCircle,
    PhoneCall,
    PhoneIncoming,
    RefreshCw,
    UserPlus,
} from 'lucide-react';
import { useState, type ReactNode } from 'react';
import {
    FollowUpPicture,
    ImportPicture,
    ProfilePicture,
} from '@/components/public/feature-visuals';

/* ------------------------------------------------------------------ */
/* Hero showcase: one window, three views of a call (sample data).     */
/* ------------------------------------------------------------------ */

export function HeroShowcase({ dialer }: { dialer: ReactNode }) {
    const views = [
        { key: 'dialer', label: 'Auto dialer', Icon: PhoneCall },
        { key: 'profile', label: 'Customer on screen', Icon: ContactRound },
        { key: 'whatsapp', label: 'WhatsApp follow-up', Icon: MessageCircle },
    ] as const;
    const [view, setView] = useState<(typeof views)[number]['key']>('dialer');

    return (
        <div className="home-showcase">
            <div
                className="home-showcase-tabs"
                role="tablist"
                aria-label="Product views"
            >
                {views.map(({ key, label, Icon }) => (
                    <button
                        key={key}
                        type="button"
                        role="tab"
                        aria-selected={view === key}
                        className={view === key ? 'active' : ''}
                        onClick={() => setView(key)}
                    >
                        <Icon aria-hidden="true" />
                        {label}
                    </button>
                ))}
            </div>
            <div className="home-showcase-body">
                {view === 'dialer' && dialer}
                {view !== 'dialer' && (
                    <div className="visual home-showcase-pane" key={view}>
                        <div className="windowbar">
                            <span className="windowtitle">
                                {view === 'profile'
                                    ? 'Customer answered · profile opened'
                                    : 'Outcome logged · follow-up'}
                            </span>
                            <span className="home-wave" aria-hidden="true">
                                {Array.from({ length: 9 }, (_, i) => (
                                    <i
                                        key={i}
                                        style={{
                                            animationDelay: `${i * 0.11}s`,
                                        }}
                                    />
                                ))}
                            </span>
                        </div>
                        {view === 'profile' ? (
                            <ProfilePicture />
                        ) : (
                            <FollowUpPicture />
                        )}
                        <small className="home-sample">
                            Illustration with sample data
                        </small>
                    </div>
                )}
            </div>
        </div>
    );
}

/* ------------------------------------------------------------------ */
/* Use cases with sample call conversations.                           */
/* ------------------------------------------------------------------ */

const useCases = [
    {
        key: 'renewal',
        Icon: RefreshCw,
        title: 'Renewal reminders',
        copy: 'Call every customer whose contract or filter is due before they switch to someone else.',
        lines: [
            [
                'agent',
                'Hi Puan Aisyah, this is Farah from SkyBound Water. Your filter contract ends next month, so I wanted to share our renewal offer.',
            ],
            ['customer', 'Oh, is it already? What is the price for renewal?'],
            [
                'agent',
                'For existing customers it is RM 89 a month, including two free services a year. I can WhatsApp you the details now.',
            ],
            ['customer', 'Okay, send it to me first.'],
        ],
        outcome: 'Interested',
        next: 'WhatsApp brochure sent · follow-up in 2 days',
    },
    {
        key: 'leads',
        Icon: UserPlus,
        title: 'New lead follow-up',
        copy: 'Reach new leads within minutes, while they still remember asking about your product.',
        lines: [
            [
                'agent',
                'Hello Encik Daniel, you asked about our air purifier on our website this morning. Is now a good time?',
            ],
            ['customer', 'Yes, I was comparing a few models for my office.'],
            [
                'agent',
                'How big is the office? I can recommend the right model and arrange a free demo.',
            ],
            [
                'customer',
                'Around 1,200 square feet. A demo next week would be good.',
            ],
        ],
        outcome: 'Follow Up',
        next: 'Demo task created for next Tuesday',
    },
    {
        key: 'expiring',
        Icon: CalendarClock,
        title: 'Expiring contracts',
        copy: 'Work through your Expiring Soon list in one session instead of chasing it at month end.',
        lines: [
            [
                'agent',
                'Hi Mr Tan, your aircond service package expires on the 30th. Would you like to extend it?',
            ],
            ['customer', 'I am not sure yet, I need to check with my wife.'],
            [
                'agent',
                'No problem. When is a good time for me to call you back?',
            ],
            ['customer', 'Try me on Friday afternoon.'],
        ],
        outcome: 'Call Back',
        next: 'Callback scheduled · Friday 3:00 pm',
    },
    {
        key: 'winback',
        Icon: History,
        title: 'Win-back calls',
        copy: 'Reconnect with customers who said "not now" months ago, with their full history on screen.',
        lines: [
            [
                'agent',
                'Hi Cik Siti, we spoke in March about the water filter. We now have a package without installation fee.',
            ],
            [
                'customer',
                'Actually we just moved house, so maybe now is a good time.',
            ],
            [
                'agent',
                'Congratulations! I will send you the new package and book an installation slot.',
            ],
            ['customer', 'Great, thank you.'],
        ],
        outcome: 'Interested',
        next: 'Installation task assigned to Johor branch',
    },
] as const;

export function UseCases() {
    const [active, setActive] = useState(0);
    const current = useCases[active];

    return (
        <div className="home-usecases">
            <div
                className="home-usecase-list"
                role="tablist"
                aria-label="Calling use cases"
            >
                {useCases.map(({ key, Icon, title, copy }, index) => (
                    <button
                        key={key}
                        type="button"
                        role="tab"
                        aria-selected={active === index}
                        className={active === index ? 'active' : ''}
                        onClick={() => setActive(index)}
                    >
                        <Icon aria-hidden="true" />
                        <span>
                            <strong>{title}</strong>
                            {active === index && <small>{copy}</small>}
                        </span>
                    </button>
                ))}
            </div>
            <div className="home-call" key={current.key} role="tabpanel">
                <div className="home-call-head">
                    <span className="home-call-icon">
                        <PhoneIncoming aria-hidden="true" />
                    </span>
                    <div>
                        <strong>{current.title}</strong>
                        <small>
                            Sample conversation · agent calling via SkyBound HQ
                        </small>
                    </div>
                    <span className="home-wave" aria-hidden="true">
                        {Array.from({ length: 7 }, (_, i) => (
                            <i
                                key={i}
                                style={{ animationDelay: `${i * 0.13}s` }}
                            />
                        ))}
                    </span>
                </div>
                <ol className="home-transcript">
                    {current.lines.map(([who, text], index) => (
                        <li
                            key={index}
                            className={who}
                            style={{ animationDelay: `${index * 0.35}s` }}
                        >
                            <span>
                                {who === 'agent' ? 'Agent' : 'Customer'}
                            </span>
                            <p>{text}</p>
                        </li>
                    ))}
                </ol>
                <div className="home-call-result">
                    <span className="home-outcome">
                        <Check aria-hidden="true" /> {current.outcome}
                    </span>
                    <span>{current.next}</span>
                </div>
            </div>
        </div>
    );
}

/* ------------------------------------------------------------------ */
/* Small blocks                                                        */
/* ------------------------------------------------------------------ */

export const securityPoints = [
    {
        Icon: LockKeyhole,
        title: 'Encrypted customer data',
        copy: 'IC numbers are encrypted in the database and only shown masked on screen.',
    },
    {
        Icon: KeyRound,
        title: 'Branch and role access',
        copy: 'Agents only see their own branch. Managers and admins get exactly the rights they need.',
    },
    {
        Icon: BellRing,
        title: 'Audit trail',
        copy: 'Imports, edits, exports and outcome changes are recorded with who did them and when.',
    },
];

export function StartPicture({ kind }: { kind: 'import' | 'track' }) {
    if (kind === 'import') {
        return (
            <div className="home-start-pic">
                <span className="home-start-file">
                    <FileSpreadsheet aria-hidden="true" /> customers.xlsx
                </span>
                <ImportPicture />
            </div>
        );
    }
    const pipeline = [
        ['New', 10, 'new'],
        ['Interested', 5, 'interested'],
        ['Call Back', 2, 'callback'],
        ['Follow Up', 3, 'follow_up'],
        ['Not Interested', 1, 'not_interested'],
        ['Closed', 3, 'closed'],
    ] as const;
    const total = pipeline.reduce((sum, [, n]) => sum + n, 0);
    return (
        <div className="home-start-pic">
            <strong className="home-start-title">Lead pipeline</strong>
            <div className="home-pipe" aria-hidden="true">
                {pipeline.map(([label, n, key]) => (
                    <span
                        key={label}
                        className={`hq-pipe-${key}`}
                        style={{ width: `${(n / total) * 100}%` }}
                    />
                ))}
            </div>
            <ul className="home-pipe-legend">
                {pipeline.map(([label, n, key]) => (
                    <li key={label}>
                        <i className={`hq-pipe-${key}`} />
                        {label} <b>{n}</b>
                    </li>
                ))}
            </ul>
            <small className="home-sample">Illustration with sample data</small>
        </div>
    );
}

const faqs = [
    {
        q: 'What is auto-dialing?',
        a: 'Instead of agents typing each number, SkyBound HQ calls your customer list one after another. When someone answers, the agent sees that customer’s profile straight away. Numbers that do not answer within 30 seconds are skipped, so nobody waits on dead calls.',
    },
    {
        q: 'Do I need to change how my team works?',
        a: 'No. Import the Excel sheet you already use, and the system cleans up phone numbers and status wording automatically. Agents keep talking to customers; they just stop dialing by hand.',
    },
    {
        q: 'Can it send WhatsApp messages?',
        a: 'Yes. After a call, agents can open a WhatsApp chat with that customer from the same screen to send details or a brochure.',
    },
    {
        q: 'What happens to customers marked Do Not Call?',
        a: 'They are kept out of the call queue and the call and WhatsApp buttons are blocked for them.',
    },
    {
        q: 'Can I run more than one branch?',
        a: 'Yes. Headquarters can manage several branches, and each branch only sees its own customers and tasks.',
    },
    {
        q: 'How is pricing calculated?',
        a: 'Plans are per organization with limits on users, agents and branches. See the Plans page for the current options.',
    },
];

export function Faq() {
    return (
        <div className="home-faq">
            {faqs.map(({ q, a }) => (
                <details key={q}>
                    <summary>
                        {q}
                        <ChevronDown aria-hidden="true" />
                    </summary>
                    <p>{a}</p>
                </details>
            ))}
        </div>
    );
}
