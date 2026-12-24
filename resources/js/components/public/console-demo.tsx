import {
    AirVent,
    Check,
    Clock,
    Droplets,
    IdCard,
    ListOrdered,
    MessageCircle,
    Package,
    Pause,
    PhoneCall,
    Play,
    Save,
    ArrowRight,
    Wind,
} from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import '../../../css/console-demo.css';

/* ------------------------------------------------------------------ */
/* An interactive copy of the calling console, filled with made-up     */
/* customers and products. Nothing here talks to the server.           */
/* ------------------------------------------------------------------ */

type Customer = {
    id: number;
    name: string;
    phone: string;
    ic: string;
    status: string;
    product: string;
    address: string;
    installed: string;
    expires: string;
    contract: string;
    dnc?: boolean;
};

const customers: Customer[] = [
    { id: 1, name: 'NUR AISYAH BINTI RAZAK', phone: '+60 12-300 1001', ic: '4402', status: 'New', product: 'AquaPure Mini (Basic)', address: 'No 12, Jalan Contoh 3, Taman Demo, 43000 Kajang, Selangor', installed: '2023-03-14', expires: '2026-03-14', contract: '3 years' },
    { id: 2, name: 'LIM WEI JIE', phone: '+60 16-300 1002', ic: '7719', status: 'Call Back', product: 'BreezeAir 200', address: '8, Lorong Sampel 2, Bandar Contoh, 14000 Bukit Mertajam, Pulau Pinang', installed: '2022-07-02', expires: '2027-07-02', contract: '5 years' },
    { id: 3, name: 'MUTHU A/L RAMASAMY', phone: '+60 17-300 1003', ic: '0583', status: 'No Answer', product: 'CoolCare Service Plan', address: '21, Jalan Ujian 5, Taman Percubaan, 30100 Ipoh, Perak', installed: '2024-01-20', expires: '2026-01-20', contract: '2 years' },
    { id: 4, name: 'ROSLAN BIN ISMAIL', phone: '+60 19-300 1004', ic: '3361', status: 'Not Interested', product: '—', address: 'Lot 4, Kampung Contoh, 16000 Kota Bharu, Kelantan', installed: '', expires: '', contract: '', dnc: true },
    { id: 5, name: 'SITI HAJAR BINTI KAMAL', phone: '+60 11-3000 1005', ic: '9024', status: 'Follow Up', product: 'AquaPure Pro', address: 'B-3-7, Residensi Demo, 50450 Kuala Lumpur', installed: '2021-11-09', expires: '2026-11-09', contract: '5 years' },
    { id: 6, name: 'DANIEL TAN KAH MENG', phone: '+60 12-300 1006', ic: '1148', status: 'Interested', product: 'BreezeAir 350', address: '15, Jalan Model 7, Taman Sampel, 81300 Skudai, Johor', installed: '2023-09-30', expires: '2028-09-30', contract: '5 years' },
    { id: 7, name: 'PRIYA DEVI A/P GANESAN', phone: '+60 13-300 1007', ic: '6650', status: 'New', product: '—', address: '33, Jalan Rekaan 1, Seksyen Demo, 40000 Shah Alam, Selangor', installed: '', expires: '', contract: '' },
    { id: 8, name: 'HAKIM BIN YUSRI', phone: '+60 14-300 1008', ic: '2297', status: 'Call Back', product: 'CoolCare Service Plan', address: '6, Jalan Contoh 9, Taman Uji, 25200 Kuantan, Pahang', installed: '2024-05-05', expires: '2026-05-05', contract: '2 years' },
];

const catalogue = [
    { key: 'water', label: 'Water Filter', Icon: Droplets, models: [['AquaPure Mini', 79], ['AquaPure Pro', 129], ['AquaPure Hot & Cold', 169]] },
    { key: 'air', label: 'Air Purifier', Icon: Wind, models: [['BreezeAir 200', 99], ['BreezeAir 350', 149]] },
    { key: 'aircond', label: 'Aircond Service', Icon: AirVent, models: [['CoolCare Basic', 49], ['CoolCare Plus', 89]] },
] as const;

const statuses = ['New', 'No Answer', 'Call Back', 'Follow Up', 'Interested', 'Not Interested', 'Closed'];
const reminders = ['12 months', '6 months', '1 month'];

type CallState = 'ringing' | 'connected';

const pretty = (iso: string) => (iso ? iso.split('-').reverse().join('/') : '—');

export default function ConsoleDemo() {
    const callable = customers.filter((c) => !c.dnc);
    const [picked, setPicked] = useState<number[]>(callable.map((c) => c.id));
    const [selected, setSelected] = useState<Customer>(customers[0]);
    const [status, setStatus] = useState(customers[0].status);
    const [reminder, setReminder] = useState<string | null>(null);
    const [remark, setRemark] = useState('');
    const [saved, setSaved] = useState(false);
    const [running, setRunning] = useState(false);
    const [timer, setTimer] = useState(30);
    const [call, setCall] = useState<{ id: number; state: CallState } | null>(null);
    const [category, setCategory] = useState<(typeof catalogue)[number]['key']>('water');
    const [model, setModel] = useState(0);
    const [consent, setConsent] = useState(false);
    const [sent, setSent] = useState(false);

    const models = catalogue.find((c) => c.key === category)!.models;
    const [modelName, price] = models[Math.min(model, models.length - 1)];

    const choose = (customer: Customer) => {
        setSelected(customer);
        setStatus(customer.status);
        setReminder(null);
        setRemark('');
        setSaved(false);
        setConsent(false);
        setSent(false);
    };

    const queue = useMemo(() => callable.filter((c) => picked.includes(c.id)), [picked]);
    const nextAfter = (id: number) => {
        if (!queue.length) return null;
        const i = queue.findIndex((c) => c.id === id);
        return queue[(i + 1) % queue.length];
    };

    // The demo dialer: ring for a moment, connect, then move on after a short pause.
    useEffect(() => {
        if (!running) return;
        if (!call) {
            const first = queue[0];
            if (!first) return setRunning(false);
            choose(first);
            setCall({ id: first.id, state: 'ringing' });
            return;
        }
        const t = window.setTimeout(
            () => {
                if (call.state === 'ringing') return setCall({ ...call, state: 'connected' });
                const next = nextAfter(call.id);
                if (!next) return setRunning(false);
                choose(next);
                setCall({ id: next.id, state: 'ringing' });
            },
            call.state === 'ringing' ? 1600 : 3800,
        );
        return () => window.clearTimeout(t);
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [running, call, queue]);

    const callNow = (customer: Customer) => {
        choose(customer);
        setCall({ id: customer.id, state: 'ringing' });
    };
    const proceed = () => {
        const next = nextAfter(selected.id) ?? callable[0];
        choose(next);
        if (running || call) setCall({ id: next.id, state: 'ringing' });
    };

    const firstName = selected.name.split(' ').slice(0, 2).join(' ');
    const message = `Hello ${firstName}, thank you for your time today. Here are the details of the product we discussed:\n\n📌 *${modelName}*\n💰 Price: RM ${price.toFixed(2)} / month\n\nReply to this message if you would like to book an installation.`;
    const [draft, setDraft] = useState(message);
    useEffect(() => setDraft(message), [message]);

    return (
        <div className="cd-window" aria-label="Interactive demo of the SkyBound HQ calling console, with sample data">
            <div className="cd-chrome" aria-hidden="true">
                <i />
                <i />
                <i />
                <span>SkyBound HQ · Auto Dialling</span>
                <b>Demo · sample data</b>
            </div>
            <div className="cd-grid">
                {/* ---------------- Call queue ---------------- */}
                <section className="cd-panel">
                    <header className="cd-head">
                        <h3>
                            <ListOrdered aria-hidden="true" /> Call Queue
                        </h3>
                        <span className="cd-pill" data-state={running ? 'run' : 'idle'}>
                            {running ? 'Calling' : 'Ready'}
                        </span>
                    </header>
                    <p className="cd-intro">Tick the customers to call, or press the phone button to call one now. Click a name to open their details.</p>
                    <div className="cd-pickbar">
                        <span>
                            <b>{picked.length}</b> of {callable.length} selected
                        </span>
                        <span>
                            <button type="button" onClick={() => setPicked(callable.map((c) => c.id))}>
                                Select all
                            </button>
                            <button type="button" onClick={() => setPicked([])}>
                                Clear
                            </button>
                        </span>
                    </div>
                    <ol className="cd-queue">
                        {customers.map((c, i) => {
                            const live = call?.id === c.id ? call.state : null;
                            return (
                                <li key={c.id} className="cd-row" data-open={selected.id === c.id} data-dnc={!!c.dnc}>
                                    <input
                                        type="checkbox"
                                        aria-label={`Include ${c.name}`}
                                        checked={picked.includes(c.id)}
                                        disabled={c.dnc}
                                        onChange={() => setPicked((p) => (p.includes(c.id) ? p.filter((x) => x !== c.id) : [...p, c.id]))}
                                    />
                                    <button type="button" className="cd-open" onClick={() => choose(c)}>
                                        <span className="cd-num">{i + 1}</span>
                                        <span className="cd-who">
                                            <strong>{c.name}</strong>
                                            <small>{c.phone}</small>
                                        </span>
                                    </button>
                                    {c.dnc ? (
                                        <span className="cd-tag dnc">Do not call</span>
                                    ) : live ? (
                                        <span className={`cd-tag ${live}`}>{live === 'ringing' ? 'Ringing…' : 'Connected'}</span>
                                    ) : (
                                        <span />
                                    )}
                                    <button type="button" className="cd-call" aria-label={`Call ${c.name}`} disabled={c.dnc} onClick={() => callNow(c)}>
                                        <PhoneCall aria-hidden="true" />
                                    </button>
                                </li>
                            );
                        })}
                    </ol>
                    <div className="cd-controls">
                        <label className="cd-timer">
                            <span>
                                <Clock aria-hidden="true" /> Auto-Dial Timer
                            </span>
                            <select value={timer} onChange={(e) => setTimer(Number(e.target.value))}>
                                {[15, 30, 45, 60].map((s) => (
                                    <option key={s} value={s}>
                                        {s}s{s === 30 ? ' (default)' : ''}
                                    </option>
                                ))}
                            </select>
                        </label>
                        <div className="cd-two">
                            <button type="button" className="cd-btn gold" disabled={running || !picked.length} onClick={() => { setCall(null); setRunning(true); }}>
                                <Play aria-hidden="true" /> Start Auto Call
                            </button>
                            <button type="button" className="cd-btn grey" disabled={!running} onClick={() => setRunning(false)}>
                                <Pause aria-hidden="true" /> Pause
                            </button>
                        </div>
                        <p className="cd-foot">Unanswered calls move on after {timer}s. Demo calls are simulated.</p>
                    </div>
                </section>

                {/* ---------------- Customer information ---------------- */}
                <section className="cd-panel">
                    <header className="cd-head">
                        <h3>
                            <IdCard aria-hidden="true" /> Customer Information
                        </h3>
                        <span className="cd-pill gold">Details active</span>
                    </header>
                    <div className="cd-selected" key={selected.id}>
                        <small>Selected customer</small>
                        <strong>{selected.name}</strong>
                        <span>{selected.phone}</span>
                        <i data-state={call?.id === selected.id ? call.state : 'idle'} aria-hidden="true" />
                    </div>
                    <div className="cd-form">
                        <label>
                            Customer IC
                            <input readOnly value={`••••••••${selected.ic}`} />
                        </label>
                        <label>
                            Status
                            <select value={status} onChange={(e) => { setStatus(e.target.value); setSaved(false); }}>
                                {statuses.map((s) => (
                                    <option key={s}>{s}</option>
                                ))}
                            </select>
                        </label>
                        <label className="wide">
                            Existing Product
                            <input readOnly value={selected.product} />
                        </label>
                        <label className="wide">
                            Customer Address
                            <textarea readOnly rows={2} value={selected.address} />
                        </label>
                        <div className="wide cd-three">
                            <label>
                                Date Installed
                                <input readOnly value={pretty(selected.installed)} />
                            </label>
                            <label>
                                Date Expired
                                <input readOnly value={pretty(selected.expires)} />
                            </label>
                            <label>
                                Contract
                                <input readOnly value={selected.contract || '—'} />
                            </label>
                        </div>
                        <div className="wide">
                            <span className="cd-label">Reminder &amp; Remark</span>
                            <div className="cd-three">
                                {reminders.map((r) => (
                                    <button key={r} type="button" className="cd-chip" aria-pressed={reminder === r} onClick={() => setReminder(reminder === r ? null : r)}>
                                        {r}
                                    </button>
                                ))}
                            </div>
                        </div>
                        <label className="wide">
                            Agent Remark
                            <input placeholder="e.g. Prefers a call after 6 pm" value={remark} onChange={(e) => { setRemark(e.target.value); setSaved(false); }} />
                        </label>
                    </div>
                    <div className="cd-actions">
                        <button type="button" className="cd-btn gold" onClick={() => setSaved(true)}>
                            {saved ? <Check aria-hidden="true" /> : <Save aria-hidden="true" />} {saved ? 'Saved' : 'Save Profile'}
                        </button>
                        <button type="button" className="cd-btn soft" onClick={proceed}>
                            Proceed Next Call <ArrowRight aria-hidden="true" />
                        </button>
                    </div>
                    {saved && (
                        <p className="cd-foot" role="status">
                            Demo only: the status, reminder and remark would be saved to this customer.
                        </p>
                    )}
                </section>

                {/* ---------------- Product recommendations ---------------- */}
                <section className="cd-panel">
                    <header className="cd-head">
                        <h3>
                            <Package aria-hidden="true" /> Product Recommendations
                        </h3>
                        <span className="cd-pill soft">WhatsApp ready</span>
                    </header>
                    <p className="cd-intro">Pick a category and model to fill the WhatsApp message with its details.</p>
                    <h4 className="cd-step">1. Choose product category</h4>
                    <div className="cd-cats">
                        {catalogue.map(({ key, label, Icon }) => (
                            <button key={key} type="button" aria-pressed={category === key} onClick={() => { setCategory(key); setModel(0); setSent(false); }}>
                                <Icon aria-hidden="true" /> {label}
                            </button>
                        ))}
                    </div>
                    <h4 className="cd-step">2. Choose specific model</h4>
                    <select className="cd-select" value={model} onChange={(e) => { setModel(Number(e.target.value)); setSent(false); }}>
                        {models.map(([name, p], i) => (
                            <option key={name} value={i}>
                                {name} (RM {p.toFixed(2)} / month)
                            </option>
                        ))}
                    </select>
                    <div className="cd-product">
                        <span aria-hidden="true">{modelName.split(' ')[0]}</span>
                        <div>
                            <strong>{modelName}</strong>
                            <small>RM {price.toFixed(2)} / month</small>
                        </div>
                    </div>
                    <h4 className="cd-step">WhatsApp message</h4>
                    <label className="cd-consent">
                        <input type="checkbox" checked={consent} onChange={(e) => { setConsent(e.target.checked); setSent(false); }} />
                        I have confirmed permission to contact this customer.
                    </label>
                    <textarea className="cd-message" rows={7} value={draft} onChange={(e) => setDraft(e.target.value)} />
                    <button type="button" className="cd-btn whatsapp" disabled={!consent || !!selected.dnc} onClick={() => setSent(true)}>
                        <MessageCircle aria-hidden="true" /> Send to WhatsApp
                    </button>
                    <p className="cd-foot" role="status">
                        {selected.dnc
                            ? 'This customer is marked Do Not Call, so WhatsApp is blocked.'
                            : sent
                              ? 'Demo only: in the real system WhatsApp opens with this message ready to send.'
                              : consent
                                ? 'Ready to send.'
                                : 'Tick the permission box to enable sending.'}
                    </p>
                </section>
            </div>
        </div>
    );
}
