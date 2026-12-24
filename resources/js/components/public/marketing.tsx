import { Link } from '@inertiajs/react';
import { ArrowRight, Check, MessageCircle, PhoneCall, PhoneOff, Play, RotateCcw, ShieldCheck, UserRound } from 'lucide-react';
import { useEffect, useRef, useState, type ReactNode } from 'react';
import CheckoutLink from '@/components/checkout-link';

/** Shared building blocks for the public Home, Features and Plans pages. */

export function Section({
    id,
    alt = false,
    children,
    labelledBy,
}: {
    id?: string;
    alt?: boolean;
    children: ReactNode;
    labelledBy?: string;
}) {
    return (
        <section id={id} className={`mk-section${alt ? ' mk-alt' : ''}`} aria-labelledby={labelledBy}>
            <div className="mk-wrap">{children}</div>
        </section>
    );
}

export function SectionHead({ id, title, children }: { id: string; title: string; children?: ReactNode }) {
    return (
        <div className="mk-head">
            <h2 id={id}>{title}</h2>
            {children && <p>{children}</p>}
        </div>
    );
}

export function CheckList({ items, small = false }: { items: string[]; small?: boolean }) {
    return (
        <ul className={`mk-checks${small ? ' small' : ''}`}>
            {items.map((item) => (
                <li key={item}>
                    <Check aria-hidden="true" />
                    {item}
                </li>
            ))}
        </ul>
    );
}

const calls = [
    { name: 'Aisyah Rahman', initials: 'AR', detail: '+60 12-••• 4821 · Water Filter renewal', short: 'Water Filter · Renewal', answers: true, outcome: 'Interested' },
    { name: 'Ravi Kumar', initials: 'RK', detail: '+60 17-••• 6655 · Air Purifier', short: 'Air Purifier · New lead', answers: false, outcome: '' },
    { name: 'Daniel Lim', initials: 'DL', detail: '+60 19-••• 7766 · Aircond Inverter', short: 'Aircond · Follow up', answers: true, outcome: 'Call Back' },
    { name: 'Siti Nurhaliza', initials: 'SN', detail: '+60 13-••• 1440 · Water Filter', short: 'Water Filter · Expired', answers: true, outcome: 'Follow Up' },
];
const outcomes = ['Interested', 'Call Back', 'Follow Up', 'Not Interested'];
type Phase = 'ringing' | 'talking' | 'logged' | 'skipped';
const clock = (s: number) => `${String(Math.floor(s / 60)).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}`;

/**
 * The calling screen, playing a short loop: ring, answer, log the outcome, next customer.
 * Unanswered calls are skipped. Sample data only; nothing is dialed. Still for reduced motion.
 */
export function CallMock() {
    const [index, setIndex] = useState(0);
    const [phase, setPhase] = useState<Phase>('talking');
    const [tick, setTick] = useState(0);
    const [called, setCalled] = useState(38);
    const [still, setStill] = useState(true);
    const call = calls[index];

    useEffect(() => {
        const motion = window.matchMedia('(prefers-reduced-motion: reduce)');
        const update = () => setStill(motion.matches);
        update();
        motion.addEventListener('change', update);
        return () => motion.removeEventListener('change', update);
    }, []);

    useEffect(() => {
        if (still) return;
        const timer = window.setInterval(() => setTick((t) => t + 1), 1000);
        return () => window.clearInterval(timer);
    }, [still]);

    useEffect(() => {
        if (still) return;
        const next = () => {
            setIndex((i) => (i + 1) % calls.length);
            setCalled((c) => (c >= 119 ? 38 : c + 1));
            setPhase('ringing');
            setTick(0);
        };
        if (phase === 'ringing' && tick >= 2) {
            setPhase(call.answers ? 'talking' : 'skipped');
            setTick(0);
        } else if (phase === 'talking' && tick >= 4) {
            setPhase('logged');
            setTick(0);
        } else if ((phase === 'logged' && tick >= 3) || (phase === 'skipped' && tick >= 2)) {
            next();
        }
    }, [tick, phase, call.answers, still]);

    const status =
        phase === 'ringing' ? 'Ringing…' : phase === 'skipped' ? 'No answer · skipped' : `Connected · ${clock(phase === 'talking' ? tick + 38 : 42)}`;
    const upcoming = [1, 2, 3].map((offset) => calls[(index + offset) % calls.length]);

    return (
        <figure className="mk-mock">
            <div
                className="mk-mock-card"
                role="img"
                aria-label="The SkyBound HQ calling screen: customers are called one after another, unanswered numbers are skipped and each outcome is logged. Sample data."
            >
                <div className="mk-mock-top">
                    <strong>Auto dialer</strong>
                    <span className={`mk-live ${phase}`}>
                        <i aria-hidden="true" /> {status}
                    </span>
                </div>
                <div className="mk-mock-caller" key={index}>
                    <span className={`mk-avatar${phase === 'ringing' ? ' ringing' : ''}`} aria-hidden="true">
                        {call.initials}
                    </span>
                    <div>
                        <strong>{call.name}</strong>
                        <span>{call.detail}</span>
                    </div>
                </div>
                <div className="mk-mock-outcomes" aria-hidden="true">
                    {outcomes.map((o) => {
                        const on = phase === 'logged' && o === call.outcome;
                        return (
                            <span key={o} className={on ? 'on' : ''}>
                                {on && <Check />} {o}
                            </span>
                        );
                    })}
                </div>
                <div className="mk-mock-actions" aria-hidden="true">
                    <span className="end">
                        <PhoneOff /> End call
                    </span>
                    <span>
                        <MessageCircle /> WhatsApp
                    </span>
                </div>
                <div className="mk-mock-queue">
                    <div className="mk-mock-progress">
                        <span>Today</span>
                        <span>
                            <b>{called}</b> of 120 called
                        </span>
                    </div>
                    <div className="mk-bar" aria-hidden="true">
                        <span style={{ width: `${(called / 120) * 100}%` }} />
                    </div>
                    <ul>
                        {upcoming.map((item, position) => (
                            <li key={`${index}-${item.name}`}>
                                <PhoneCall aria-hidden="true" />
                                <div>
                                    <strong>{item.name}</strong>
                                    <span>{item.short}</span>
                                </div>
                                <em className={position === 0 ? 'next' : ''}>{position === 0 ? 'Next' : 'Queued'}</em>
                            </li>
                        ))}
                    </ul>
                </div>
            </div>
            <figcaption>Sample data</figcaption>
        </figure>
    );
}

/* ---------- Try-it demo: the visitor runs a sample queue. Simulation only; no calls are placed. ---------- */

type DemoResult = 'Interested' | 'Call Back' | 'Not Interested' | 'WhatsApp' | 'Skipped';
type DemoPhase = 'idle' | 'ringing' | 'connected' | 'done';
const demoQueue = [
    { name: 'Aisyah Rahman', product: 'Water Filter · renewal due', phone: '+60 12-••• 4821', answers: true },
    { name: 'Ravi Kumar', product: 'Air Purifier · new lead', phone: '+60 17-••• 6655', answers: false },
    { name: 'Daniel Lim', product: 'Aircond Inverter · follow up', phone: '+60 19-••• 7766', answers: true },
    { name: 'Siti Nurhaliza', product: 'Water Filter · expired', phone: '+60 13-••• 1440', answers: false },
    { name: 'Tan Wei Ming', product: 'Air Purifier · interested', phone: '+60 16-••• 3726', answers: true },
];
const initials = (name: string) =>
    name
        .split(' ')
        .map((part) => part[0])
        .join('')
        .slice(0, 2);

export function TryDemo() {
    const [phase, setPhase] = useState<DemoPhase>('idle');
    const [index, setIndex] = useState(0);
    const [seconds, setSeconds] = useState(0);
    const [results, setResults] = useState<DemoResult[]>([]);
    const timer = useRef<number | undefined>(undefined);
    const current = demoQueue[index];

    const advance = (result: DemoResult) => {
        setResults((list) => [...list, result]);
        setSeconds(0);
        if (index + 1 >= demoQueue.length) {
            setPhase('done');
        } else {
            setIndex(index + 1);
            setPhase('ringing');
        }
    };

    useEffect(() => {
        window.clearInterval(timer.current);
        // Ringing is fast-forwarded: 30 seconds without an answer pass in about 3 real seconds.
        if (phase === 'ringing') timer.current = window.setInterval(() => setSeconds((v) => v + 1), 100);
        if (phase === 'connected') timer.current = window.setInterval(() => setSeconds((v) => v + 1), 1000);
        return () => window.clearInterval(timer.current);
    }, [phase, index]);

    useEffect(() => {
        if (phase !== 'ringing') return;
        if (current.answers && seconds >= 12) {
            setSeconds(0);
            setPhase('connected');
        } else if (!current.answers && seconds >= 30) {
            advance('Skipped');
        }
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [seconds, phase]);

    const start = () => {
        setResults([]);
        setIndex(0);
        setSeconds(0);
        setPhase('ringing');
    };

    const live = phase === 'ringing' || phase === 'connected';
    const called = results.length + (live ? 1 : 0);
    const connected = results.filter((r) => r !== 'Skipped').length + (phase === 'connected' ? 1 : 0);
    const skipped = results.filter((r) => r === 'Skipped').length;
    const stateLabel = { idle: 'Ready', ringing: 'Dialing…', connected: 'Connected', done: 'Queue complete' }[phase];

    return (
        <div className="mk-demo">
            <div className="mk-demo-screen">
                <div className="mk-mock-top">
                    <strong>Auto dialer</strong>
                    <span className={`mk-live ${phase === 'connected' ? 'talking' : phase}`}>
                        <i aria-hidden="true" /> {stateLabel}
                    </span>
                </div>

                <div className="mk-demo-body" aria-live="polite">
                    {phase === 'idle' && (
                        <div className="mk-demo-empty">
                            <PhoneCall aria-hidden="true" />
                            <p>5 sample customers are waiting in the queue. Press start to see how the dialer works through them.</p>
                            <button type="button" className="mk-btn primary" onClick={start}>
                                <Play aria-hidden="true" /> Start demo
                            </button>
                        </div>
                    )}

                    {live && (
                        <div className="mk-demo-call" key={index}>
                            <div className="mk-mock-caller">
                                <span className={`mk-avatar${phase === 'ringing' ? ' ringing' : ''}`} aria-hidden="true">
                                    {initials(current.name)}
                                </span>
                                <div>
                                    <small>
                                        {phase === 'ringing' ? (current.answers ? 'Ringing…' : 'Ringing… (no answer)') : 'On the line'}
                                    </small>
                                    <strong>{current.name}</strong>
                                    <span>
                                        {current.phone} · {current.product}
                                    </span>
                                </div>
                                <b className="mk-demo-clock">00:{String(seconds).padStart(2, '0')}</b>
                            </div>
                            {phase === 'ringing' ? (
                                <div className="mk-demo-ring">
                                    <div className="mk-bar" aria-hidden="true">
                                        <span style={{ width: `${Math.min(seconds / 30, 1) * 100}%` }} />
                                    </div>
                                    <span>Skipped automatically after 30 seconds without an answer</span>
                                </div>
                            ) : (
                                <>
                                    <p className="mk-demo-hint">The customer answered. Pick an outcome to log it and call the next customer:</p>
                                    <div className="mk-demo-actions">
                                        {(['Interested', 'Call Back', 'Not Interested'] as DemoResult[]).map((result) => (
                                            <button type="button" key={result} onClick={() => advance(result)}>
                                                {result}
                                            </button>
                                        ))}
                                        <button type="button" className="wa" onClick={() => advance('WhatsApp')}>
                                            <MessageCircle aria-hidden="true" /> WhatsApp &amp; next
                                        </button>
                                    </div>
                                </>
                            )}
                        </div>
                    )}

                    {phase === 'done' && (
                        <div className="mk-demo-empty">
                            <Check aria-hidden="true" />
                            <p>
                                Queue complete: {demoQueue.length} customers called without dialing a single number by hand.
                            </p>
                            <button type="button" className="mk-btn secondary" onClick={start}>
                                <RotateCcw aria-hidden="true" /> Run again
                            </button>
                        </div>
                    )}
                </div>

                <dl className="mk-demo-stats">
                    <div>
                        <dt>Called</dt>
                        <dd>{called}</dd>
                    </div>
                    <div>
                        <dt>Connected</dt>
                        <dd>{connected}</dd>
                    </div>
                    <div>
                        <dt>Skipped</dt>
                        <dd>{skipped}</dd>
                    </div>
                </dl>
            </div>

            <ol className="mk-demo-queue" aria-label="Sample call queue">
                {demoQueue.map((customer, position) => {
                    const result = results[position];
                    const isCurrent = position === index && live;
                    return (
                        <li key={customer.name} className={isCurrent ? 'current' : ''}>
                            <span className="mk-demo-no">{position + 1}</span>
                            <div>
                                <strong>{customer.name}</strong>
                                <span>{customer.product}</span>
                            </div>
                            <em className={result ? (result === 'Skipped' ? 'skipped' : 'logged') : isCurrent ? 'live' : ''}>
                                {result ?? (isCurrent ? 'Calling' : 'Queued')}
                            </em>
                        </li>
                    );
                })}
            </ol>
        </div>
    );
}

export function Faq({ items, title = 'Questions', intro }: { items: { q: string; a: string }[]; title?: string; intro: string }) {
    return (
        <div className="mk-faq">
            <div>
                <h2 id="faq-title">{title}</h2>
                <p>{intro}</p>
            </div>
            <div className="mk-faq-list">
                {items.map(({ q, a }) => (
                    <details key={q}>
                        <summary>{q}</summary>
                        <p>{a}</p>
                    </details>
                ))}
            </div>
        </div>
    );
}

/** Closing band: one message, one primary action, plus the two sign-in routes. */
export function CtaBand({
    title,
    text,
    action,
    showPlans = true,
    showLogins = true,
}: {
    title: string;
    text: string;
    action?: ReactNode;
    showPlans?: boolean;
    showLogins?: boolean;
}) {
    return (
        <section className="mk-cta" aria-labelledby="cta-title">
            <div className="mk-wrap">
                <div>
                    <h2 id="cta-title">{title}</h2>
                    <p>{text}</p>
                </div>
                <div className="mk-cta-actions">
                    {action ?? (
                        <CheckoutLink className="mk-btn primary">
                            Get Started <ArrowRight aria-hidden="true" />
                        </CheckoutLink>
                    )}
                    {showPlans && (
                        <Link className="mk-btn ghost" href="/plans">
                            View plans
                        </Link>
                    )}
                </div>
                {showLogins && (
                    <div className="mk-cta-login">
                        <span>Already have an account?</span>
                        <nav aria-label="Sign in">
                            <Link href="/login">
                                <UserRound aria-hidden="true" />
                                <span>
                                    <strong>Subscriber login</strong>
                                    <small>Business owners and team members</small>
                                </span>
                                <ArrowRight aria-hidden="true" />
                            </Link>
                            <Link href="/super-admin/login">
                                <ShieldCheck aria-hidden="true" />
                                <span>
                                    <strong>Super Admin login</strong>
                                    <small>Authorized platform staff only</small>
                                </span>
                                <ArrowRight aria-hidden="true" />
                            </Link>
                        </nav>
                    </div>
                )}
            </div>
        </section>
    );
}
