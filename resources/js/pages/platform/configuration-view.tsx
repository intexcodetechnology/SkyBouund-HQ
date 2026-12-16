import { Link, useForm } from '@inertiajs/react';
import {
    ArrowUpRight,
    CreditCard,
    LockKeyhole,
    Mail,
    Settings2,
    Database,
    Phone,
    MessageCircle,
    Workflow,
    Activity,
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { StatusBadge } from '@/components/platform-ui';
import type { Flat } from '@/components/billing-ui';
import { configurationFields } from './configuration-fields';
import '../../../css/workspace-settings.css';

export type SystemStatus = {
    infrastructure?: Record<string, string>;
    dummy_enabled: boolean;
    mail_configured: boolean;
    email_queue: Record<string, number>;
    single_owner: boolean;
    currency: string;
};
export default function Configuration({
    configuration,
    systemStatus,
    ready,
}: {
    configuration: Flat;
    systemStatus: SystemStatus;
    ready: boolean;
}) {
    const initial = Object.fromEntries(
        configurationFields.map((field) => [
            field.name,
            configuration[field.name] ??
                (field.type === 'checkbox'
                    ? false
                    : field.type === 'number'
                      ? null
                      : ''),
        ]),
    ) as Flat;
    const form = useForm(initial);
    const groups = [
        {
            title: 'General platform & invoicing',
            description:
                'The issuer details used on new billing documents. Existing document snapshots remain unchanged.',
            keys: [
                'issuer_name',
                'issuer_address',
                'issuer_registration',
                'invoice_prefix',
                'payment_instructions',
            ],
        },
        {
            title: 'Tax configuration',
            description:
                'Apply only an explicitly configured tax policy. No default tax rate is assumed.',
            keys: [
                'tax_mode',
                'tax_basis_points',
                'tax_label',
                'issuer_tax_id',
            ],
        },
        {
            title: 'Policies & subscription terms',
            description:
                'Publish the applicable terms and privacy policy. Change the policy version when updating published content.',
            keys: [
                'policy_version',
                'terms_title',
                'terms_effective_date',
                'terms_updated_at',
                'terms_content',
                'terms_url',
                'privacy_content',
                'privacy_title',
                'privacy_effective_date',
                'privacy_updated_at',
                'privacy_url',
                'policies_approved',
            ],
        },
    ];
    return (
        <>
            <div className="workspace-settings-grid mb-6">
                {[
                    {
                        title: 'Database & Infrastructure',
                        Icon: Database,
                        status: `${systemStatus.infrastructure?.database ?? 'Unknown'} · Connected`,
                        text: `Storage: ${systemStatus.infrastructure?.storage ?? 'Not configured'}. Timestamp storage: ${systemStatus.infrastructure?.timezone ?? 'UTC'}. Deployment-managed, read-only.`,
                    },
                    {
                        title: 'Telephony / Asterisk Integration',
                        Icon: Phone,
                        status: 'Pending integration',
                        text: 'No telephony adapter is connected. Calling automation remains KIV.',
                    },
                    {
                        title: 'Payment Gateway Configuration',
                        Icon: CreditCard,
                        status: systemStatus.dummy_enabled
                            ? 'Test gateway enabled'
                            : 'Test gateway disabled',
                        text: 'Dummy Card and FPX simulation only. Live payment collection is not connected.',
                    },
                    {
                        title: 'Email Service Configuration',
                        Icon: Mail,
                        status: systemStatus.mail_configured
                            ? 'Transport configured'
                            : 'Delivery not configured',
                        text: `Mailer: ${systemStatus.infrastructure?.mailer ?? 'Not configured'}. Provider configuration does not confirm email delivery.`,
                    },
                    {
                        title: 'WhatsApp Integration',
                        Icon: MessageCircle,
                        status: 'Manual handoff · API integration KIV',
                        text: 'Workspace templates support manual click-to-chat. No automated delivery provider is connected.',
                    },
                    {
                        title: 'Automation & Background Workers',
                        Icon: Workflow,
                        status: 'Reminder workers · KIV',
                        text: `Queue driver: ${systemStatus.infrastructure?.queue ?? 'Not configured'}. Worker liveness is not monitored. Email outbox counts appear below.`,
                    },
                    {
                        title: 'Platform Security',
                        Icon: LockKeyhole,
                        status: systemStatus.single_owner
                            ? 'Designated Super Admin'
                            : 'Owner configuration required',
                        text: `Session driver: ${systemStatus.infrastructure?.session ?? 'Not configured'}. Role checks and organization isolation remain enforced.`,
                    },
                    {
                        title: 'System Health & Status',
                        Icon: Activity,
                        status: 'Database responding',
                        text: 'This page loaded live configuration and database records. External service health requires deployment monitoring.',
                    },
                ].map(({ title, Icon, status, text }) => (
                    <article
                        className="workspace-settings-card"
                        key={title}
                    >
                        <span className="workspace-settings-icon">
                            <Icon size={24} />
                        </span>
                        <h2>{title}</h2>
                        <p>{text}</p>
                        <span className="workspace-settings-status">
                            {status}
                        </span>
                    </article>
                ))}
            </div>
            <div className="platform-settings-grid">
                <form
                    className="platform-config-form"
                    onSubmit={(e) => {
                        e.preventDefault();
                        form.post('/platform/billing/configuration', {
                            preserveScroll: true,
                        });
                    }}
                >
                    {groups.map((group) => (
                        <fieldset
                            className="platform-section"
                            key={group.title}
                        >
                            <legend className="sr-only">{group.title}</legend>
                            <div className="platform-section-heading">
                                <div>
                                    <h2>{group.title}</h2>
                                    <p>{group.description}</p>
                                </div>
                                <Settings2
                                    size={17}
                                    className="hq-brand-text"
                                />
                            </div>
                            <div className="platform-config-fields">
                                {group.keys.map((key) => {
                                    const field = configurationFields.find(
                                        (f) => f.name === key,
                                    )!;
                                    return (
                                        <label
                                            key={key}
                                            className={`platform-config-field ${field.type === 'checkbox' ? 'is-checkbox' : ''} ${field.type === 'textarea' ? 'is-wide' : ''}`}
                                        >
                                            <span>{field.label}</span>
                                            {field.type === 'checkbox' ? (
                                                <input
                                                    type="checkbox"
                                                    checked={Boolean(
                                                        form.data[key],
                                                    )}
                                                    onChange={(e) =>
                                                        form.setData(
                                                            key,
                                                            e.target.checked,
                                                        )
                                                    }
                                                />
                                            ) : field.type === 'textarea' ? (
                                                <textarea
                                                    value={String(
                                                        form.data[key] ?? '',
                                                    )}
                                                    onChange={(e) =>
                                                        form.setData(
                                                            key,
                                                            e.target.value,
                                                        )
                                                    }
                                                    rows={4}
                                                />
                                            ) : field.type === 'select' ? (
                                                <select
                                                    value={String(
                                                        form.data[key] ?? '',
                                                    )}
                                                    onChange={(e) =>
                                                        form.setData(
                                                            key,
                                                            e.target.value,
                                                        )
                                                    }
                                                >
                                                    {field.options?.map((o) => (
                                                        <option
                                                            key={o.value}
                                                            value={o.value}
                                                        >
                                                            {o.label}
                                                        </option>
                                                    ))}
                                                </select>
                                            ) : (
                                                <input
                                                    type={
                                                        field.type === 'number'
                                                            ? 'number'
                                                            : 'text'
                                                    }
                                                    value={String(
                                                        form.data[key] ?? '',
                                                    )}
                                                    min={field.min}
                                                    max={field.max}
                                                    onChange={(e) =>
                                                        form.setData(
                                                            key,
                                                            field.type ===
                                                                'number'
                                                                ? e.target
                                                                      .value ===
                                                                  ''
                                                                    ? null
                                                                    : Number(
                                                                          e
                                                                              .target
                                                                              .value,
                                                                      )
                                                                : e.target
                                                                      .value,
                                                        )
                                                    }
                                                />
                                            )}
                                            {form.errors[key] && (
                                                <small
                                                    className="text-destructive"
                                                    role="alert"
                                                >
                                                    {form.errors[key]}
                                                </small>
                                            )}
                                        </label>
                                    );
                                })}
                            </div>
                        </fieldset>
                    ))}
                    <div className="platform-config-save">
                        <p>Save updates across these configuration sections.</p>
                        <Button disabled={form.processing}>
                            {form.processing ? 'Saving…' : 'Save configuration'}
                        </Button>
                    </div>
                </form>
                <aside
                    className="platform-system-panels"
                    aria-label="Platform system status"
                >
                    <section className="platform-section">
                        <div className="platform-section-heading">
                            <h2>Subscription configuration</h2>
                            <Settings2 size={17} className="hq-brand-text" />
                        </div>
                        <dl className="platform-info-list">
                            <div>
                                <dt>Public offer</dt>
                                <dd>One package · Monthly / Yearly</dd>
                            </div>
                            <div>
                                <dt>Billing readiness</dt>
                                <dd>
                                    <StatusBadge
                                        value={
                                            ready
                                                ? 'ready'
                                                : 'configuration required'
                                        }
                                    />
                                </dd>
                            </div>
                            <div>
                                <dt>Currency</dt>
                                <dd>{systemStatus.currency}</dd>
                            </div>
                        </dl>
                        <Link
                            className="platform-row-action mt-5"
                            href="/platform/plans"
                        >
                            Manage subscription plan
                            <ArrowUpRight size={13} />
                        </Link>
                    </section>
                    <section className="platform-section">
                        <div className="platform-section-heading">
                            <h2>Payment gateway</h2>
                            <CreditCard size={17} className="hq-brand-text" />
                        </div>
                        <dl className="platform-info-list">
                            <div>
                                <dt>Development simulator</dt>
                                <dd>
                                    <StatusBadge
                                        value={
                                            systemStatus.dummy_enabled
                                                ? 'enabled in development'
                                                : 'disabled'
                                        }
                                    />
                                </dd>
                            </div>
                            <div>
                                <dt>Live payment collection</dt>
                                <dd>Not connected</dd>
                            </div>
                        </dl>
                        <p className="platform-footnote">
                            Dummy payments never move real money. Gateway
                            credentials are managed in protected deployment
                            configuration.
                        </p>
                    </section>
                    <section className="platform-section">
                        <div className="platform-section-heading">
                            <h2>Email delivery</h2>
                            <Mail size={17} className="hq-brand-text" />
                        </div>
                        <StatusBadge
                            value={
                                systemStatus.mail_configured
                                    ? 'transport configured'
                                    : 'delivery not configured'
                            }
                        />
                        <dl className="platform-info-list mt-5">
                            {Object.entries(systemStatus.email_queue).map(
                                ([status, count]) => (
                                    <div key={status}>
                                        <dt>{status.replaceAll('_', ' ')}</dt>
                                        <dd>{count} notifications</dd>
                                    </div>
                                ),
                            )}
                        </dl>
                        {!Object.keys(systemStatus.email_queue).length && (
                            <p className="platform-footnote">
                                No queued billing notifications.
                            </p>
                        )}
                        <p className="platform-footnote">
                            Transport settings are protected. Queued and
                            uncertain messages are not reported as delivered.
                        </p>
                    </section>
                    <section className="platform-section">
                        <div className="platform-section-heading">
                            <h2>Security & access</h2>
                            <LockKeyhole size={17} className="hq-brand-text" />
                        </div>
                        <dl className="platform-info-list">
                            <div>
                                <dt>Account roles</dt>
                                <dd>One Super Admin · Subscribers</dd>
                            </div>
                            <div>
                                <dt>Access enforcement</dt>
                                <dd>
                                    Verified account, subscription and workspace
                                    permissions
                                </dd>
                            </div>
                            <div>
                                <dt>Customer data</dt>
                                <dd>Scoped to the authorized workspace</dd>
                            </div>
                        </dl>
                    </section>
                </aside>
            </div>
        </>
    );
}
