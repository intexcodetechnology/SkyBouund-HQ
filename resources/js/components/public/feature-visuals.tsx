import {
    Check,
    ContactRound,
    MessageCircle,
    PhoneCall,
    Play,
    RotateCcw,
    Upload,
} from 'lucide-react';
import { useEffect, useRef, useState, type ReactNode } from 'react';

const prefersReducedMotion = () =>
    typeof window !== 'undefined' &&
    window.matchMedia('(prefers-reduced-motion: reduce)').matches;

/* ---------- Step pictures (illustrations built from UI, sample data) ---------- */

export function ImportPicture() {
    const rows = [
        ['Aisyah Rahman', '012-345 6789', '+60123456789'],
        ['Daniel Lim', '0198887766', '+60198887766'],
        ['Ravi Kumar', '60177776655', '+60177776655'],
    ];
    return (
        <div className="fv-pic fv-sheet">
            <div className="fv-sheet-bar">
                <span>customers.xlsx</span>
                <em>3 rows · 0 errors</em>
            </div>
            {rows.map(([name, raw, fixed], index) => (
                <div
                    className="fv-sheet-row"
                    key={name}
                    style={{ animationDelay: `${index * 0.25}s` }}
                >
                    <b>{name}</b>
                    <s>{raw}</s>
                    <span>{fixed}</span>
                    <Check aria-hidden="true" />
                </div>
            ))}
        </div>
    );
}

function DialPicture() {
    return (
        <div className="fv-pic fv-dial">
            <div className="fv-phone">
                <span className="fv-rings" aria-hidden="true">
                    <i />
                    <i />
                </span>
                <PhoneCall aria-hidden="true" />
            </div>
            <div className="fv-dial-info">
                <small>Dialing automatically</small>
                <strong>Daniel Lim</strong>
                <span>Next: Siti Nurhaliza · Ravi Kumar</span>
            </div>
            <div className="fv-countdown" aria-hidden="true">
                <span />
            </div>
            <em>Skips after 30 s with no answer</em>
        </div>
    );
}

export function ProfilePicture() {
    return (
        <div className="fv-pic fv-profile">
            <div className="fv-profile-head">
                <span className="fv-avatar">AR</span>
                <div>
                    <strong>Aisyah Rahman</strong>
                    <span>Connected · 00:42</span>
                </div>
                <i className="fv-live">LIVE</i>
            </div>
            <dl>
                <div>
                    <dt>Product</dt>
                    <dd>Water Filter AP-1511</dd>
                </div>
                <div>
                    <dt>Installed</dt>
                    <dd>Jan 2021</dd>
                </div>
                <div>
                    <dt>Expiry</dt>
                    <dd className="warn">Expiring soon</dd>
                </div>
                <div>
                    <dt>Last outcome</dt>
                    <dd>Call Back</dd>
                </div>
            </dl>
        </div>
    );
}

export function FollowUpPicture() {
    return (
        <div className="fv-pic fv-follow">
            <div className="fv-outcome-row">
                <span className="on">Interested</span>
                <span>Call Back</span>
                <span>Not Interested</span>
            </div>
            <div className="fv-bubble">
                <MessageCircle aria-hidden="true" />
                <p>
                    Hi Aisyah, thank you for your time! Here are the details of
                    the new water filter package we discussed.
                </p>
            </div>
            <div className="fv-next">
                Next customer in <b>3</b>…
            </div>
        </div>
    );
}

const steps: {
    Icon: typeof Upload;
    title: string;
    copy: string;
    picture: ReactNode;
}[] = [
    {
        Icon: Upload,
        title: 'Import your call list',
        copy: 'Upload customers from Excel. Phone numbers and statuses are cleaned up automatically.',
        picture: <ImportPicture />,
    },
    {
        Icon: PhoneCall,
        title: 'The dialer calls for you',
        copy: 'Customers are dialed one by one. No answer in 30 seconds? It moves on to the next.',
        picture: <DialPicture />,
    },
    {
        Icon: ContactRound,
        title: 'Profile pops up on answer',
        copy: 'Name, product, installation and last outcome appear the moment they pick up.',
        picture: <ProfilePicture />,
    },
    {
        Icon: MessageCircle,
        title: 'Log it, follow up, next',
        copy: 'Record the outcome, send a WhatsApp or schedule a callback, then dial the next customer.',
        picture: <FollowUpPicture />,
    },
];

/** Clickable "How auto-dialing works" stepper that plays itself until the visitor interacts. */
export function HowItWorks() {
    const [active, setActive] = useState(0);
    const [auto, setAuto] = useState(true);

    useEffect(() => {
        if (!auto || prefersReducedMotion()) {
            return;
        }
        const timer = window.setInterval(
            () => setActive((current) => (current + 1) % steps.length),
            4500,
        );
        return () => window.clearInterval(timer);
    }, [auto]);

    return (
        <figure
            className="features-workflow fv-how"
            onMouseEnter={() => setAuto(false)}
            onMouseLeave={() => setAuto(true)}
        >
            <div className="features-workflow-heading">
                <span>How auto-dialing works</span>
                <span className="fv-step-count">
                    Step {active + 1} of {steps.length}
                </span>
            </div>
            <h2>From call list to closed deal.</h2>
            <div className="fv-stage" aria-live="polite">
                <div className="fv-stage-inner" key={active}>
                    {steps[active].picture}
                </div>
            </div>
            <div className="fv-tabs" role="tablist" aria-label="Steps">
                {steps.map(({ Icon, title, copy }, index) => (
                    <button
                        type="button"
                        role="tab"
                        key={title}
                        aria-selected={active === index}
                        className={active === index ? 'active' : ''}
                        onClick={() => {
                            setActive(index);
                            setAuto(false);
                        }}
                    >
                        <span className="features-step-icon">
                            <Icon size={18} aria-hidden="true" />
                        </span>
                        <span className="fv-tab-text">
                            <small>Step {index + 1}</small>
                            <strong>{title}</strong>
                            {active === index && <span>{copy}</span>}
                        </span>
                        {active === index && auto && (
                            <i className="fv-progress" aria-hidden="true" />
                        )}
                    </button>
                ))}
            </div>
            <figcaption>
                Illustration with sample data. Then it repeats, automatically,
                until the queue is done.
            </figcaption>
        </figure>
    );
}

/* ---------- Try-it dialer demo (simulation only, no calls are placed) ---------- */

type DemoCustomer = {
    name: string;
    product: string;
    phone: string;
    answers: boolean;
};
type Result =
    | 'Interested'
    | 'Call Back'
    | 'Not Interested'
    | 'WhatsApp'
    | 'Skipped';

const demoQueue: DemoCustomer[] = [
    {
        name: 'Aisyah Rahman',
        product: 'Water Filter · renewal due',
        phone: '+60 12-••• 4821',
        answers: true,
    },
    {
        name: 'Ravi Kumar',
        product: 'Air Purifier · new lead',
        phone: '+60 17-••• 6655',
        answers: false,
    },
    {
        name: 'Daniel Lim',
        product: 'Aircond Inverter · follow up',
        phone: '+60 19-••• 7766',
        answers: true,
    },
    {
        name: 'Siti Nurhaliza',
        product: 'Water Filter · expired',
        phone: '+60 13-••• 1440',
        answers: false,
    },
    {
        name: 'Tan Wei Ming',
        product: 'Air Purifier · interested',
        phone: '+60 16-••• 3726',
        answers: true,
    },
];

type Phase = 'idle' | 'ringing' | 'connected' | 'done';

export function DialerDemo() {
    const [phase, setPhase] = useState<Phase>('idle');
    const [index, setIndex] = useState(0);
    const [seconds, setSeconds] = useState(0);
    const [results, setResults] = useState<Result[]>([]);
    const tick = useRef<number | undefined>(undefined);
    const current = demoQueue[index];

    function advance(result: Result) {
        setResults((list) => [...list, result]);
        setSeconds(0);
        if (index + 1 >= demoQueue.length) {
            setPhase('done');
        } else {
            setIndex(index + 1);
            setPhase('ringing');
        }
    }

    useEffect(() => {
        window.clearInterval(tick.current);
        if (phase === 'ringing') {
            // Ringing is fast-forwarded: 30 "seconds" of no answer pass in about 3 real seconds.
            tick.current = window.setInterval(() => {
                setSeconds((value) => value + 1);
            }, 100);
        } else if (phase === 'connected') {
            tick.current = window.setInterval(
                () => setSeconds((value) => value + 1),
                1000,
            );
        }
        return () => window.clearInterval(tick.current);
    }, [phase, index]);

    useEffect(() => {
        if (phase !== 'ringing') {
            return;
        }
        if (current.answers && seconds >= 12) {
            setSeconds(0);
            setPhase('connected');
        } else if (!current.answers && seconds >= 30) {
            advance('Skipped');
        }
    }, [seconds, phase]);

    function start() {
        setResults([]);
        setIndex(0);
        setSeconds(0);
        setPhase('ringing');
    }

    const called =
        results.length + (phase === 'done' || phase === 'idle' ? 0 : 1);
    const connected =
        results.filter((r) => r !== 'Skipped').length +
        (phase === 'connected' ? 1 : 0);
    const skipped = results.filter((r) => r === 'Skipped').length;
    const clock = `00:${String(seconds).padStart(2, '0')}`;

    return (
        <div className="fv-demo">
            <div className="fv-demo-screen">
                <div className="fv-demo-top">
                    <span>Auto Dialer</span>
                    <span className={`fv-demo-state ${phase}`}>
                        {phase === 'idle' && 'Ready'}
                        {phase === 'ringing' && 'Dialing…'}
                        {phase === 'connected' && 'Connected'}
                        {phase === 'done' && 'Queue complete'}
                    </span>
                </div>

                {phase === 'idle' && (
                    <div className="fv-demo-empty">
                        <PhoneCall aria-hidden="true" />
                        <p>
                            5 sample customers are waiting in the queue. Press
                            start and see how the dialer works through them.
                        </p>
                        <button
                            type="button"
                            className="btn primary"
                            onClick={start}
                        >
                            <Play aria-hidden="true" /> Start demo
                        </button>
                    </div>
                )}

                {(phase === 'ringing' || phase === 'connected') && (
                    <div className="fv-demo-call" key={index}>
                        <div className="fv-demo-caller">
                            <span
                                className={`fv-avatar ${phase === 'ringing' ? 'ringing' : ''}`}
                            >
                                {current.name
                                    .split(' ')
                                    .map((part) => part[0])
                                    .join('')}
                            </span>
                            <div>
                                <small>
                                    {phase === 'ringing'
                                        ? current.answers
                                            ? 'Ringing…'
                                            : 'Ringing… (no answer)'
                                        : 'On the line'}
                                </small>
                                <strong>{current.name}</strong>
                                <span>
                                    {current.phone} · {current.product}
                                </span>
                            </div>
                            <b className="fv-clock">{clock}</b>
                        </div>
                        {phase === 'ringing' && (
                            <div className="fv-ringbar" aria-hidden="true">
                                <span
                                    style={{
                                        width: `${Math.min(seconds / 30, 1) * 100}%`,
                                    }}
                                />
                                <em>Auto-skip at 30 s</em>
                            </div>
                        )}
                        {phase === 'connected' && (
                            <>
                                <p className="fv-demo-hint">
                                    The customer answered. Choose an outcome to
                                    log it and dial the next customer:
                                </p>
                                <div className="fv-demo-actions">
                                    {(
                                        [
                                            'Interested',
                                            'Call Back',
                                            'Not Interested',
                                        ] as Result[]
                                    ).map((result) => (
                                        <button
                                            type="button"
                                            key={result}
                                            className={`fv-outcome ${result === 'Interested' ? 'good' : result === 'Not Interested' ? 'bad' : ''}`}
                                            onClick={() => advance(result)}
                                        >
                                            {result}
                                        </button>
                                    ))}
                                    <button
                                        type="button"
                                        className="fv-outcome wa"
                                        onClick={() => advance('WhatsApp')}
                                    >
                                        <MessageCircle aria-hidden="true" />{' '}
                                        WhatsApp &amp; next
                                    </button>
                                </div>
                            </>
                        )}
                    </div>
                )}

                {phase === 'done' && (
                    <div className="fv-demo-empty">
                        <Check aria-hidden="true" />
                        <p>
                            Queue complete: {demoQueue.length} customers called
                            without dialing a single number by hand.
                        </p>
                        <button
                            type="button"
                            className="btn secondary"
                            onClick={start}
                        >
                            <RotateCcw aria-hidden="true" /> Run again
                        </button>
                    </div>
                )}

                <div className="fv-demo-stats">
                    <div>
                        <b>{called}</b>
                        <span>Called</span>
                    </div>
                    <div>
                        <b>{connected}</b>
                        <span>Connected</span>
                    </div>
                    <div>
                        <b>{skipped}</b>
                        <span>Skipped</span>
                    </div>
                </div>
            </div>

            <ol className="fv-demo-queue" aria-label="Sample call queue">
                {demoQueue.map((customer, position) => {
                    const result = results[position];
                    const isCurrent =
                        position === index &&
                        (phase === 'ringing' || phase === 'connected');
                    return (
                        <li
                            key={customer.name}
                            className={isCurrent ? 'current' : ''}
                        >
                            <span className="fv-q-num">{position + 1}</span>
                            <div>
                                <strong>{customer.name}</strong>
                                <span>{customer.product}</span>
                            </div>
                            <em
                                className={
                                    result
                                        ? result.toLowerCase().replace(' ', '-')
                                        : isCurrent
                                          ? 'live'
                                          : ''
                                }
                            >
                                {result ?? (isCurrent ? 'Calling' : 'Queued')}
                            </em>
                        </li>
                    );
                })}
            </ol>
        </div>
    );
}

/* ---------- Small illustrations for the capability cards ---------- */

export function CardArt({ kind }: { kind: string }) {
    switch (kind) {
        case 'crm':
            return (
                <div className="fv-art fv-art-crm" aria-hidden="true">
                    {['Active', 'Expiring Soon', 'Pending'].map((status) => (
                        <div key={status}>
                            <i />
                            <span />
                            <em className={status.split(' ')[0].toLowerCase()}>
                                {status}
                            </em>
                        </div>
                    ))}
                </div>
            );
        case 'tasks':
            return (
                <div className="fv-art fv-art-tasks" aria-hidden="true">
                    {[
                        ['Call back Daniel', 'Today', true],
                        ['Send brochure', 'Tomorrow', false],
                        ['Follow up Siti', 'Fri', false],
                    ].map(([title, due, done]) => (
                        <div key={String(title)} className={done ? 'done' : ''}>
                            <i>{done && <Check />}</i>
                            <span>{title}</span>
                            <em>{due}</em>
                        </div>
                    ))}
                </div>
            );
        case 'agents':
            return (
                <div className="fv-art fv-art-agents" aria-hidden="true">
                    {['AR', 'DL', 'SN', 'TW'].map((initials, index) => (
                        <span key={initials} className={index < 3 ? 'on' : ''}>
                            {initials}
                        </span>
                    ))}
                    <em>3 agents on calls</em>
                </div>
            );
        case 'reports':
            return (
                <div className="fv-art fv-art-reports" aria-hidden="true">
                    {[38, 62, 45, 80, 58, 92, 70].map((height, index) => (
                        <span
                            key={index}
                            style={{
                                height: `${height}%`,
                                animationDelay: `${index * 0.07}s`,
                            }}
                        />
                    ))}
                </div>
            );
        case 'branches':
            return (
                <div className="fv-art fv-art-branches" aria-hidden="true">
                    <span className="hq">HQ</span>
                    <div>
                        <span>KL</span>
                        <span>Penang</span>
                        <span>Johor</span>
                    </div>
                </div>
            );
        default:
            return null;
    }
}
