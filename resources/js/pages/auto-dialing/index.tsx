import { Head, Link, usePage } from '@inertiajs/react';
import {
    Headset,
    ContactRound,
    Package,
    ShieldAlert,
    MessageCircle,
} from 'lucide-react';
import { useState, type CSSProperties } from 'react';
import { Button } from '@/components/ui/button';
import { Panel, Empty } from '@/components/workspace';
import type { Customer } from '@/pages/customers';
import type { WhatsAppTemplate } from '@/components/task-tools';
import type { Product } from '@/pages/products';

function initials(name: string) {
    return name
        .trim()
        .split(/\s+/)
        .filter(Boolean)
        .map((part) => part[0])
        .slice(0, 2)
        .join('')
        .toUpperCase();
}

// Fixed, decorative bar heights for the idle call-history waveform.
const WAVE = [
    0.9, 1.4, 2.2, 1.6, 2.8, 3.4, 2.4, 1.8, 2.9, 3.8, 3.1, 2.2, 1.5, 2.4, 3.2,
    2.6, 1.7, 2.8, 3.6, 2.7, 1.9, 1.3, 2.1, 2.9, 2.3, 1.6, 1.2, 1.8, 1.4, 0.9,
];

export default function AutoDialing({
    customers,
    selected,
    products,
    whatsapp,
    callingPreferences,
}: {
    customers: Pick<
        Customer,
        'id' | 'display_name' | 'phone' | 'do_not_call'
    >[];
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
                    <strong>Telephony not connected.</strong> Customer profiles
                    and catalog data are live. Asterisk, server-managed queues,
                    SIP.js and call events are still pending. No calls can be
                    placed from this workspace yet.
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
            <div className="hq-three-col hq-console-grid">
                <Panel
                    title="Customer List"
                    action={<Headset size={17} className="hq-brand-text" />}
                >
                    <p className="hq-subtitle mb-5">
                        Browse the first 100 customers in this branch. This is
                        not an active call queue.
                    </p>
                    {customers.length > 0 && (
                        <div className="hq-queue">
                            {customers.map((customer, index) => (
                                <Link
                                    className="hq-customer-card animated-card"
                                    data-active={selected?.id === customer.id}
                                    key={customer.id}
                                    href={`/auto-dialing?customer=${customer.id}`}
                                >
                                    <span
                                        className="hq-queue-index"
                                        aria-hidden="true"
                                    >
                                        {String(index + 1).padStart(2, '0')}
                                    </span>
                                    <span
                                        className="hq-monogram"
                                        aria-hidden="true"
                                    >
                                        {initials(customer.display_name)}
                                    </span>
                                    <span className="hq-queue-copy">
                                        <strong>{customer.display_name}</strong>
                                        <small className="hq-mono">
                                            {customer.phone}
                                        </small>
                                    </span>
                                    {customer.do_not_call && (
                                        <span className="hq-badge hq-badge-danger">
                                            Do Not Call
                                        </span>
                                    )}
                                </Link>
                            ))}
                        </div>
                    )}
                    {customers.length === 0 && <Empty>No customers yet.</Empty>}
                    <Button asChild variant="outline" className="mt-4 w-full">
                        <Link href="/customers">Open Customer Database</Link>
                    </Button>
                </Panel>
                <Panel
                    title="Customer Information"
                    action={
                        <ContactRound size={17} className="hq-brand-text" />
                    }
                >
                    {selected ? (
                        <>
                            <div
                                className="hq-caller animated-card"
                            >
                                <span
                                    className="hq-caller-avatar"
                                    aria-hidden="true"
                                >
                                    {initials(selected.display_name)}
                                </span>
                                <div className="hq-caller-meta">
                                    <h2>{selected.display_name}</h2>
                                    <p className="hq-caller-number hq-mono">
                                        {selected.phone}
                                    </p>
                                    {selected.do_not_call && (
                                        <span className="hq-badge hq-badge-danger">
                                            Do Not Call
                                        </span>
                                    )}
                                </div>
                            </div>
                            <dl className="hq-facts">
                                {facts.map(([label, value, mono]) => (
                                    <div key={label}>
                                        <dt>{label}</dt>
                                        <dd className={mono ? 'hq-mono' : ''}>
                                            {value}
                                        </dd>
                                    </div>
                                ))}
                            </dl>
                            <section className="hq-caller-note">
                                <h3>Customer Address</h3>
                                <p className="hq-subtitle whitespace-pre-wrap">
                                    {selected.address ?? 'No address recorded.'}
                                </p>
                            </section>
                            <section className="hq-caller-note">
                                <h3>Latest Remark</h3>
                                <p className="hq-subtitle whitespace-pre-wrap">
                                    {selected.leads[0]?.remark ||
                                        'No remark recorded.'}
                                </p>
                            </section>
                            <Button
                                asChild
                                variant="outline"
                                className="mt-6 w-full"
                            >
                                <Link
                                    href={`/customers?search=${encodeURIComponent(selected.phone)}`}
                                >
                                    Edit Customer Profile
                                </Link>
                            </Button>
                        </>
                    ) : (
                        <Empty>
                            <ContactRound className="mx-auto mb-4" />
                            Select a customer to view their details.
                        </Empty>
                    )}
                </Panel>
                <Panel
                    title="Product Recommendations"
                    action={<Package size={17} className="hq-brand-text" />}
                >
                    <label htmlFor="product" className="hq-field-label">
                        Select a model
                    </label>
                    <select
                        id="product"
                        className="mt-3 w-full"
                        value={model}
                        onChange={(e) => {
                            setModel(e.target.value);
                            setCopied('');
                        }}
                    >
                        <option value="">Choose a product</option>
                        {products.map((p) => (
                            <option key={p.id} value={p.id}>
                                {p.category.name} · {p.name}
                            </option>
                        ))}
                    </select>
                    {product ? (
                        <div className="hq-offer">
                            <h3>{product.name}</h3>
                            <p className="hq-offer-price">
                                <span>MYR</span> <b>{product.monthly_price}</b>{' '}
                                <span>/ month</span>
                            </p>
                            <p className="hq-subtitle mt-4 whitespace-pre-wrap">
                                {product.description}
                            </p>
                            <Button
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
                                        : 'Select a customer to open WhatsApp with this message.'}
                                </p>
                            )}
                        </div>
                    </div>
                </Panel>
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
