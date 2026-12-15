import { Head, router } from '@inertiajs/react';
import {
    BedDouble,
    Clock,
    GlassWater,
    IdCard,
    ListOrdered,
    MessageCircle,
    Package,
    PackageOpen,
    PhoneCall,
    Pause,
    Play,
    ShieldAlert,
    Snowflake,
    UserRoundSearch,
    Wind,
    type LucideIcon,
} from 'lucide-react';
import { useEffect, useState, type CSSProperties } from 'react';
import { Button } from '@/components/ui/button';
import { DialerCustomerForm } from '@/components/dialer-customer-form';
import { Panel, Empty } from '@/components/workspace';
import type { Customer } from '@/pages/customers';
import type { WhatsAppTemplate } from '@/components/task-tools';
import type { Product } from '@/pages/products';

/** Seconds the dialer waits on each customer before moving on. */
const RING_DEFAULT = 30;
const RING_CHOICES = [10, 15, 20, 30, 45, 60, 90, 120];
const RING_STORAGE_KEY = 'skybound.autodial.seconds';

function storedRingSeconds() {
    if (typeof window === 'undefined') return RING_DEFAULT;
    const saved = Number(window.localStorage.getItem(RING_STORAGE_KEY));
    return RING_CHOICES.includes(saved) ? saved : RING_DEFAULT;
}

type CallState = 'idle' | 'calling' | 'done' | 'missed' | 'skipped';
type DialerState = 'ready' | 'running' | 'paused' | 'finished';

const CALL_LABEL: Record<CallState, string> = {
    idle: 'Not contacted',
    calling: 'Calling...',
    done: 'Called',
    missed: 'No answer',
    skipped: 'Skipped',
};
const DIALER_LABEL: Record<DialerState, string> = {
    ready: 'Ready',
    running: 'Call Active',
    paused: 'Paused',
    finished: 'Finished',
};

function categoryIcon(name: string): LucideIcon {
    const key = name.toLowerCase();
    if (key.includes('udara') || key.includes('air purifier')) return Wind;
    if (key.includes('aircond') || key.includes('air cond')) return Snowflake;
    if (key.includes('air') || key.includes('water')) return GlassWater;
    if (key.includes('mattress') || key.includes('tilam')) return BedDouble;
    return Package;
}

function money(product: Product) {
    const currency = product.currency === 'MYR' ? 'RM' : product.currency;
    return `${currency} ${product.monthly_price} / month`;
}

// Fixed, decorative bar heights for the idle call-history waveform.
const WAVE = [
    0.9, 1.4, 2.2, 1.6, 2.8, 3.4, 2.4, 1.8, 2.9, 3.8, 3.1, 2.2, 1.5, 2.4, 3.2,
    2.6, 1.7, 2.8, 3.6, 2.7, 1.9, 1.3, 2.1, 2.9, 2.3, 1.6, 1.2, 1.8, 1.4, 0.9,
];

export default function AutoDialing({
    customers,
    selected: loaded,
    products,
    whatsapp,
    callingPreferences,
    outcomes,
}: {
    customers: Customer[];
    selected: Customer | null;
    products: Product[];
    whatsapp: WhatsAppTemplate;
    callingPreferences?: {
        start: string;
        end: string;
        retry_minutes: number;
        max_attempts: number;
    };
}) {
    const [model, setModel] = useState('');
    const [copied, setCopied] = useState('');
    const [templateId, setTemplateId] = useState('');
    const { auth } = usePage<{ auth: { user: { name: string } } }>().props;
    const product = products.find((p) => p.id === model);
    const templateBody =
        whatsapp.templates?.find((t) => t.id === templateId)?.body ??
        whatsapp.body;
    const resolvedBody = templateBody.replace(
        /\{\{\s*(customer_name|product_name|agent_name)\s*\}\}/g,
        (_, key: string) =>
            ({
                customer_name: selected?.display_name ?? 'Customer',
                product_name: product?.name ?? 'Product',
                agent_name: auth.user.name,
            })[key as 'customer_name' | 'product_name' | 'agent_name'],
    );
    const message = product
        ? `${resolvedBody}\n\n${product.name}\nMYR ${product.monthly_price} / month\n${product.description ?? ''}`.trim()
        : resolvedBody;
    const waPhone = selected?.phone.replace(/\D/g, '');
    async function copyMessage() {
        try {
            await navigator.clipboard.writeText(message);
            setCopied('WhatsApp message copied.');
        } catch {
            setCopied('Clipboard access failed. Select and copy the message.');
        }
    }
    async function copyProduct() {
        if (!product) return;
        try {
            await navigator.clipboard.writeText(
                `${product.name}\nMYR ${product.monthly_price} / month\n${product.description ?? ''}`,
            );
            setCopied('Product information copied.');
        } catch {
            setCopied(
                'Clipboard access failed. Select and copy the product text below.',
            );
        }
    }
    const facts: [string, string, boolean][] = selected
        ? [
              ['IC Number', selected.masked_ic, true],
              ['Lifecycle', selected.lifecycle_status, false],
              [
                  'Existing Product',
                  selected.installations[0]?.legacy_product_name ?? '—',
                  false,
              ],
              [
                  'Installation',
                  selected.installations[0]?.installed_on ?? '—',
                  true,
              ],
              ['Expiry', selected.installations[0]?.expires_on ?? '—', true],
          ]
        : [];
    return (
        <>
            <Head title="Auto Dialing" />
            <div className="hq-line-status">
                <span className="hq-line-led" aria-hidden="true">
                    <ShieldAlert size={17} />
                </span>
                <p>
                    <strong>Telephony not connected.</strong> The queue walks
                    through customers on a {ringSeconds}-second timer, but no
                    real calls are placed until Asterisk / SIP.js is connected.
                </p>
            </div>
            {callingPreferences && (
                <p className="hq-subtitle mb-5">
                    Manual calling preferences: {callingPreferences.start}–
                    {callingPreferences.end} · Retry after{' '}
                    {callingPreferences.retry_minutes} minutes · Up to{' '}
                    {callingPreferences.max_attempts} attempts. Automatic
                    enforcement remains pending telephony integration. Do Not
                    Call restrictions always apply.
                </p>
            )}

            <div className="hq-dial-grid">
                {/* ---------- Call Queue ---------- */}
                <section className="hq-panel hq-dial-panel animated-card">
                    <header className="hq-dial-head">
                        <h2>
                            <ListOrdered size={18} /> Call Queue
                        </h2>
                        <span className="hq-dial-pill" data-state={dialer}>
                            {DIALER_LABEL[dialer]}
                        </span>
                    </header>
                    <p className="hq-dial-intro">
                        Tick the customers you want to call, or press the phone
                        button to call one now. Click a name to view their
                        details.
                    </p>
                    {callable.length > 0 && (
                        <div className="hq-dial-pickbar">
                            <span>
                                <b>{picked.length}</b> of {callable.length}{' '}
                                selected to call
                            </span>
                            <span>
                                <button
                                    type="button"
                                    onClick={() =>
                                        setPicked(callable.map((c) => c.id))
                                    }
                                >
                                    Select all
                                </button>
                                <button
                                    type="button"
                                    onClick={() => setPicked([])}
                                >
                                    Clear
                                </button>
                            </span>
                        </div>
                    )}
                    {customers.length > 0 ? (
                        <ol className="hq-dial-queue">
                            {customers.map((customer, index) => {
                                const state = customer.do_not_call
                                    ? null
                                    : (calls[customer.id] ?? 'idle');
                                return (
                                    <li
                                        key={customer.id}
                                        className="hq-dial-row"
                                        data-active={index === current}
                                        data-open={selected?.id === customer.id}
                                        data-picked={picked.includes(
                                            customer.id,
                                        )}
                                    >
                                        <input
                                            type="checkbox"
                                            className="hq-dial-check"
                                            aria-label={`Include ${customer.display_name} in auto-dial`}
                                            checked={picked.includes(
                                                customer.id,
                                            )}
                                            disabled={customer.do_not_call}
                                            onChange={() =>
                                                togglePick(customer.id)
                                            }
                                        />
                                        <button
                                            type="button"
                                            className="hq-dial-open"
                                            onClick={() =>
                                                openCustomer(customer.id)
                                            }
                                        >
                                            <span className="hq-dial-num">
                                                {index + 1}
                                            </span>
                                            <span className="hq-dial-who">
                                                <strong>
                                                    {customer.display_name}
                                                </strong>
                                                <small className="hq-mono">
                                                    {customer.phone}
                                                </small>
                                            </span>
                                        </button>
                                        <span
                                            className="hq-dial-status"
                                            data-state={state ?? 'dnc'}
                                        >
                                            {state
                                                ? CALL_LABEL[state]
                                                : 'Do not call'}
                                        </span>
                                        <button
                                            type="button"
                                            className="hq-dial-call"
                                            aria-label={`Call ${customer.display_name} now`}
                                            title="Call now"
                                            disabled={
                                                customer.do_not_call ||
                                                (index === current &&
                                                    dialer === 'running')
                                            }
                                            onClick={() => callNow(index)}
                                        >
                                            <PhoneCall size={14} />
                                        </button>
                                    </li>
                                );
                            })}
                        </ol>
                    ) : (
                        <Empty>No customers in the queue.</Empty>
                    )}

                    <div className="hq-dial-controls">
                        <div className="hq-dial-timer">
                            <span>
                                <Clock size={14} /> Auto-Dial Timer:
                            </span>
                            <span className="hq-dial-timer-right">
                                <select
                                    aria-label="Seconds before moving to the next customer"
                                    value={ringSeconds}
                                    disabled={dialer === 'running'}
                                    title={
                                        dialer === 'running'
                                            ? 'Pause to change the timer'
                                            : undefined
                                    }
                                    onChange={(e) =>
                                        chooseRingSeconds(
                                            Number(e.target.value),
                                        )
                                    }
                                >
                                    {RING_CHOICES.map((n) => (
                                        <option key={n} value={n}>
                                            {n}s
                                            {n === RING_DEFAULT
                                                ? ' (default)'
                                                : ''}
                                        </option>
                                    ))}
                                </select>
                                <b className="hq-mono">{seconds}s</b>
                            </span>
                        </div>
                        <div className="grid grid-cols-2 gap-2">
                            <Button
                                className="hq-gold-button hq-dial-btn"
                                disabled={
                                    dialer === 'running' ||
                                    nextDialable(0) === -1
                                }
                                onClick={start}
                            >
                                <Play size={15} fill="currentColor" />
                                {dialer === 'paused'
                                    ? 'Resume'
                                    : 'Start Auto Call'}
                            </Button>
                            <Button
                                variant="secondary"
                                className="hq-dial-btn"
                                disabled={dialer !== 'running'}
                                onClick={pause}
                            >
                                <Pause size={15} fill="currentColor" />
                                Pause
                            </Button>
                        </div>
                        {callable.length > 0 && picked.length === 0 && (
                            <p className="hq-dial-hint text-center">
                                Tick at least one customer to start auto-dial.
                            </p>
                        )}
                        <p className="hq-dial-foot">
                            * Auto-dial moves to the next customer after{' '}
                            {ringSeconds}s with no answer. Use Proceed Next Call
                            to move on sooner.
                        </p>
                    </div>
                </section>

                {/* ---------- Customer Information ---------- */}
                <section className="hq-panel hq-dial-panel animated-card">
                    <header className="hq-dial-head">
                        <h2>
                            <IdCard size={18} /> Customer Information
                        </h2>
                        <span
                            className="hq-dial-pill"
                            data-state={selected ? 'running' : 'ready'}
                        >
                            {selected ? 'Details Active' : 'No Active Call'}
                        </span>
                    </header>
                    {selected ? (
                        <DialerCustomerForm
                            key={`${selected.id}:${selected.version}`}
                            customer={selected}
                            outcomes={outcomes}
                            live={selected.id === liveId}
                            canProceed={customers.length > 0}
                            onProceed={proceedNext}
                        />
                    ) : (
                        <div className="hq-dial-empty">
                            <span aria-hidden="true">
                                <UserRoundSearch size={26} />
                            </span>
                            <p>
                                The customer's full details appear here
                                automatically when the customer{' '}
                                <b>answers the call</b> or the agent{' '}
                                <b>clicks a customer's name</b> in the call
                                queue.
                            </p>
                        </div>
                    )}
                </section>

                {/* ---------- Product Recommendations ---------- */}
                <section className="hq-panel hq-dial-panel animated-card">
                    <header className="hq-dial-head">
                        <h2>
                            <PackageOpen size={18} /> Product Recommendations
                        </h2>
                        <span className="hq-dial-pill" data-state="gold">
                            WhatsApp Ready
                        </span>
                    </header>
                    <p className="hq-dial-intro">
                        Choose a product category and model to auto-generate its
                        full details into the WhatsApp message.
                    </p>

                    <h3 className="hq-dial-step">1. Choose Product Category</h3>
                    {categories.length > 0 ? (
                        <div className="hq-dial-cats">
                            {categories.map((name) => {
                                const Icon = categoryIcon(name);
                                return (
                                    <button
                                        type="button"
                                        key={name}
                                        aria-pressed={name === category}
                                        onClick={() => {
                                            setCategory(name);
                                            setModelId('');
                                        }}
                                    >
                                        <Icon size={15} />
                                        {name}
                                    </button>
                                );
                            })}
                        </div>
                    ) : (
                        <Empty>No active products in the catalog.</Empty>
                    )}

                    {product && (
                        <>
                            <h3 className="hq-dial-step">
                                2. Choose Specific Model
                            </h3>
                            <select
                                aria-label="Select a specific model"
                                className="hq-dial-select"
                                value={product.id}
                                onChange={(e) => setModelId(e.target.value)}
                            >
                                {models.map((p) => (
                                    <option key={p.id} value={p.id}>
                                        {p.name} - ({money(p)})
                                    </option>
                                ))}
                            </select>
                            <div className="hq-dial-product">
                                <span aria-hidden="true">{product.name}</span>
                                <div>
                                    <strong>{product.name}</strong>
                                    <b>{money(product)}</b>
                                    {product.description && (
                                        <p>{product.description}</p>
                                    )}
                                </div>
                            </div>
                        </>
                    )}

                    <div className="hq-dial-wa-head">
                        <h3 className="hq-dial-step">WhatsApp Message</h3>
                        <small>Auto-generated</small>
                    </div>
                    <label htmlFor="wa-template" className="hq-dial-label">
                        Choose WhatsApp Template
                    </label>
                    <select
                        id="wa-template"
                        className="hq-dial-select"
                        defaultValue="manager"
                        onChange={() => setDraft(null)}
                    >
                        <option value="manager">
                            1. Manager / Editor Template
                        </option>
                    </select>
                    <p className="hq-dial-hint">
                        Agents can customise the wording in the message box
                        below.
                    </p>
                    <textarea
                        aria-label="WhatsApp message"
                        className="hq-dial-message"
                        rows={5}
                        value={message}
                        onChange={(e) =>
                            setDraft({ key: draftKey, text: e.target.value })
                        }
                    />

                    <div className="hq-dial-send">
                        {canSend ? (
                            <Button
                                asChild
                                className="hq-gold-button hq-dial-btn w-full"
                            >
                                <a
                                    href={`https://wa.me/${waPhone}?text=${encodeURIComponent(message)}`}
                                    target="_blank"
                                    rel="noopener noreferrer"
                                >
                                    <MessageCircle size={17} />
                                    Send Directly to WhatsApp
                                </a>
                            </Button>
                        ) : (
                            <>
                                <Button
                                    className="hq-gold-button hq-dial-btn w-full"
                                    disabled
                                >
                                    <MessageCircle size={17} />
                                    Send Directly to WhatsApp
                                </Button>
                                <p className="hq-dial-hint text-center">
                                className="hq-gold-button mt-5 w-full"
                                onClick={copyProduct}
                            >
                                Copy Product Information
                            </Button>
                            {copied && (
                                <p role="status" className="hq-subtitle">
                                    {copied}
                                </p>
                            )}
                        </div>
                    ) : (
                        <div className="mt-5">
                            <Empty>
                                {products.length
                                    ? 'Choose a model to review its details.'
                                    : 'No active products in the catalog.'}
                            </Empty>
                        </div>
                    )}
                    <div className="hq-wa-access hq-console-chat mt-6">
                        {!!whatsapp.templates?.length && (
                            <label className="hq-subtitle">
                                Message template
                                <select
                                    className="hq-select w-full"
                                    value={templateId}
                                    onChange={(e) =>
                                        setTemplateId(e.target.value)
                                    }
                                >
                                    <option value="">
                                        Existing branch follow-up template
                                    </option>
                                    {whatsapp.templates.map((t) => (
                                        <option value={t.id} key={t.id}>
                                            {t.title}
                                        </option>
                                    ))}
                                </select>
                            </label>
                        )}
                        <div className="hq-wa-access-head">
                            <strong>
                                <MessageCircle size={14} /> WhatsApp follow-up
                            </strong>
                            <Link
                                href="/tasks"
                                className="hq-muted text-[11px] underline-offset-2 hover:underline"
                            >
                                {whatsapp.can_edit
                                    ? 'Edit template'
                                    : 'View template'}
                            </Link>
                        </div>
                        <div className="hq-chat-thread">
                            <div className="hq-wa-bubble">{message}</div>
                        </div>
                        <div className="hq-chat-actions grid gap-2">
                            <Button
                                variant="outline"
                                className="w-full"
                                onClick={copyMessage}
                            >
                                Copy WhatsApp Message
                            </Button>
                            {copied && !product && (
                                <p role="status" className="hq-subtitle">
                                    {copied}
                                </p>
                            )}
                            {selected && waPhone && !selected.do_not_call ? (
                                <Button
                                    asChild
                                    className="hq-gold-button w-full"
                                >
                                    <a
                                        href={`https://wa.me/${waPhone}?text=${encodeURIComponent(message)}`}
                                        target="_blank"
                                        rel="noopener noreferrer"
                                    >
                                        Open WhatsApp for{' '}
                                        {selected.display_name}
                                    </a>
                                </Button>
                            ) : (
                                <p className="hq-subtitle">
                                    {selected?.do_not_call
                                        ? 'This customer is marked Do Not Call.'
                                        : 'Select a customer from the call queue first.'}
                                </p>
                            </>
                        )}
                    </div>
                </section>
            </div>

            <Panel title="Call History">
                <Empty>
                    <div className="hq-wave" aria-hidden="true">
                        {WAVE.map((h, i) => (
                            <span
                                key={i}
                                style={
                                    {
                                        '--i': i,
                                        '--h': h,
                                    } as CSSProperties
                                }
                            />
                        ))}
                    </div>
                    No calling service is connected. Call history will appear
                    here after the telephony integration is implemented.
                </Empty>
            </Panel>
        </>
    );
}
