import { useState } from 'react';
import { Head } from '@inertiajs/react';
import '../../../css/platform.css';
import {
    Editor,
    Panel,
    money,
    date,
    type Flat,
    type Field,
} from '@/components/billing-ui';
import type {
    Plan,
    Order,
    Payment,
    Invoice,
    Organisation,
    Registration,
} from '@/pages/billing/types';
const features = [
    'dashboard',
    'customers',
    'tasks',
    'agents',
    'reports',
    'products',
    'auto-dialing',
    'system-settings',
];
function PlanEditor({ plan }: { plan?: Plan }) {
    const initial: Flat = {
        name: plan?.name || '',
        description: plan?.description || '',
        monthly_amount: plan?.monthly_amount ?? null,
        yearly_amount: plan?.yearly_amount ?? null,
        active: plan?.active || false,
        version: plan?.version || 1,
        users: plan?.limits.users || 1,
        agents: plan?.limits.agents || 1,
        branches: plan?.limits.branches || 1,
    };
    for (const feature of features)
        initial['feature_' + feature] = plan?.features[feature] || false;
    const fields: Field[] = [
        { name: 'name', label: 'Plan name', required: true },
        { name: 'description', label: 'Description', type: 'textarea' },
        {
            name: 'monthly_amount',
            label: 'Monthly price (MYR cents; leave empty if not offered)',
            type: 'number',
            min: 1,
        },
        {
            name: 'yearly_amount',
            label: 'Yearly price (MYR cents; leave empty if not offered)',
            type: 'number',
            min: 1,
        },
        ...['users', 'agents', 'branches'].map((name) => ({
            name,
            label: `Maximum ${name}`,
            type: 'number' as const,
            min: 1,
            required: true,
        })),
        ...features.map((feature) => ({
            name: 'feature_' + feature,
            label: feature,
            type: 'checkbox' as const,
        })),
        {
            name: 'active',
            label: 'Active — publicly list this configured plan',
            type: 'checkbox',
        },
    ];
    return (
        <Editor
            action={'/platform/billing/plans' + (plan ? '/' + plan.id : '')}
            initial={initial}
            fields={fields}
            prepare={(data) => ({
                name: data.name,
                description: data.description,
                monthly_amount: data.monthly_amount,
                yearly_amount: data.yearly_amount,
                active: data.active,
                version: data.version,
                features: Object.fromEntries(
                    features.map((key) => [
                        key,
                        Boolean(data['feature_' + key]),
                    ]),
                ),
                limits: {
                    users: Number(data.users),
                    agents: Number(data.agents),
                    branches: Number(data.branches),
                },
            })}
            submit={plan ? 'Save plan' : 'Create plan'}
        />
    );
}
type Props = {
    section?: string | null;
    page: number;
    hasMore: boolean;
    configuration: Flat;
    ready: boolean;
    plans: Plan[];
    payments: Payment[];
    subscriptions: Order[];
    invoices: Invoice[];
    organisations: Organisation[];
    registrations: Registration[];
    audit: {
        id: number;
        action: string;
        actor_id: number | null;
        entity_id: string;
        created_at: string;
    }[];
    emails: {
        id: number;
        event_key: string;
        status: string;
        attempts: number;
    }[];
};
export default function PlatformBilling(props: Props) {
    const [localTab, setTab] = useState(
        (typeof window === 'undefined'
            ? null
            : new URLSearchParams(window.location.search).get('section')) ||
            'Payments',
    );
    const tab = props.section || localTab;
    const pagePath =
        typeof window === 'undefined'
            ? '/platform/payments'
            : window.location.pathname;
    const configFields: Field[] = [
        { name: 'issuer_name', label: 'Legal issuer name' },
        { name: 'issuer_address', label: 'Issuer address', type: 'textarea' },
        { name: 'issuer_registration', label: 'Issuer registration number' },
        {
            name: 'issuer_tax_id',
            label: 'Issuer tax identifier (if applicable)',
        },
        {
            name: 'invoice_prefix',
            label: 'Invoice prefix (letters, digits and hyphens)',
        },
        {
            name: 'payment_instructions',
            label: 'Approved manual payment instructions',
            type: 'textarea',
        },
        {
            name: 'tax_mode',
            label: 'Tax policy',
            type: 'select',
            options: [
                { value: '', label: 'Not configured' },
                { value: 'none', label: 'Do not charge tax' },
                { value: 'configured', label: 'Apply configured tax' },
            ],
        },
        {
            name: 'tax_basis_points',
            label: 'Tax basis points (100 = 1%; no default rate)',
            type: 'number',
            min: 0,
            max: 10000,
        },
        { name: 'tax_label', label: 'Tax label' },
        { name: 'policy_version', label: 'Published policy version' },
        {
            name: 'terms_content',
            label: 'Approved Terms & Conditions content (plain text)',
            type: 'textarea',
        },
        {
            name: 'terms_url',
            label: 'Published external Terms URL (optional HTTPS)',
        },
        {
            name: 'privacy_content',
            label: 'Approved Privacy Policy content (plain text)',
            type: 'textarea',
        },
        {
            name: 'privacy_url',
            label: 'Published external Privacy URL (optional HTTPS)',
        },
        {
            name: 'policies_approved',
            label: 'I approve the supplied policies for publication',
            type: 'checkbox',
        },
        {
            name: 'phone_required',
            label: 'Require phone number during registration',
            type: 'checkbox',
        },
    ];
    const config: Flat = Object.fromEntries(
        configFields.map((f) => [
            f.name,
            props.configuration[f.name] ??
                (f.type === 'checkbox'
                    ? false
                    : f.type === 'number'
                      ? null
                      : ''),
        ]),
    );
    return (
        <div className="billing-main platform-management">
            <Head title={tab === 'Plans' ? 'Subscription Plans' : tab} />
            <h1>
                {tab === 'History'
                    ? 'Billing history'
                    : tab === 'Plans'
                      ? 'Subscription Plans'
                      : tab}
            </h1>
            <p role="status" className="billing-notice">
                Paid signup:{' '}
                {props.ready
                    ? 'configuration ready — active configured plans may be purchased'
                    : 'closed until required configuration and approved policies are complete'}
                .
            </p>
            {!props.section && (
                <div
                    className="billing-actions"
                    role="group"
                    aria-label="Administration sections"
                >
                    {[
                        'Payments',
                        'Plans',
                        'Configuration',
                        'Organizations',
                        'History',
                    ].map((name) => (
                        <button
                            key={name}
                            onClick={() => setTab(name)}
                            aria-pressed={name === tab}
                            className="underline"
                        >
                            {name}
                        </button>
                    ))}
                </div>
            )}
            {tab === 'Configuration' && (
                <Panel title="Billing, tax, payment and legal configuration">
                    <p>
                        Prices are in MYR. No payment gateway or tax service is
                        connected. Configure approved business information only.
                        Commercial PDF invoices are not validated MyInvois
                        e-Invoices.
                    </p>
                    <Editor
                        action="/platform/billing/configuration"
                        initial={config}
                        fields={configFields}
                        submit="Save configuration"
                    />
                </Panel>
            )}
            {tab === 'Plans' && (
                <>
                    <Panel title="Create subscription plan">
                        <PlanEditor />
                    </Panel>
                    {props.plans.map((plan) => (
                        <Panel key={plan.id}>
                            <details>
                                <summary>
                                    {plan.name} ·{' '}
                                    {plan.active ? 'active' : 'inactive'}
                                </summary>
                                <PlanEditor plan={plan} />
                            </details>
                        </Panel>
                    ))}
                </>
            )}
            {tab === 'Payments' && (
                <>
                    {props.payments.length === 0 && (
                        <Panel>
                            <p>No payment submissions.</p>
                        </Panel>
                    )}
                    {props.payments.map((payment) => (
                        <Panel
                            key={payment.id}
                            title={`${payment.status} · ${money(payment.amount)}`}
                        >
                            <p>
                                Payment {payment.id}
                                <br />
                                Order {payment.subscription_id}
                                <br />
                                Customer reference:{' '}
                                {payment.submitted_reference}
                            </p>
                            {['pending', 'processing'].includes(
                                payment.status,
                            ) && (
                                <Editor
                                    action={`/platform/billing/payments/${payment.id}/review`}
                                    initial={{
                                        decision: '',
                                        amount: null,
                                        currency: 'MYR',
                                        reference: '',
                                        note: '',
                                    }}
                                    fields={[
                                        {
                                            name: 'decision',
                                            label: 'Decision after independent verification',
                                            type: 'select',
                                            required: true,
                                            options: [
                                                {
                                                    value: '',
                                                    label: 'Select decision',
                                                },
                                                {
                                                    value: 'paid',
                                                    label: 'Verified paid',
                                                },
                                                {
                                                    value: 'failed',
                                                    label: 'Payment not verified / failed',
                                                },
                                            ],
                                        },
                                        {
                                            name: 'amount',
                                            label: 'Verified amount (MYR cents)',
                                            type: 'number',
                                            min: 1,
                                        },
                                        {
                                            name: 'reference',
                                            label: 'Verified bank settlement reference (unique)',
                                        },
                                        {
                                            name: 'note',
                                            label: 'Verification / rejection evidence note',
                                            type: 'textarea',
                                            required: true,
                                        },
                                    ]}
                                    submit="Record payment decision"
                                />
                            )}
                            {payment.status === 'paid' && (
                                <details>
                                    <summary>
                                        Record externally completed refund
                                    </summary>
                                    <p>
                                        This records an already completed refund
                                        and revokes the associated subscription.
                                        It does not transfer funds.
                                    </p>
                                    <Editor
                                        action={`/platform/billing/payments/${payment.id}/refund`}
                                        initial={{ reason: '' }}
                                        fields={[
                                            {
                                                name: 'reason',
                                                label: 'Refund evidence and reason',
                                                type: 'textarea',
                                                required: true,
                                            },
                                        ]}
                                        submit="Record external refund"
                                    />
                                </details>
                            )}
                        </Panel>
                    ))}
                </>
            )}
            {tab === 'Organizations' && (
                <>
                    <Panel title="Pending registrations">
                        {props.registrations.map((reg) => (
                            <p key={reg.id}>
                                {reg.company_name} ·{' '}
                                {reg.organisation_id
                                    ? 'workspace provisioned'
                                    : 'awaiting verified paid activation'}
                            </p>
                        ))}
                    </Panel>
                    {props.organisations.map((org) => (
                        <Panel key={org.id} title={org.name}>
                            <p>
                                {org.id} · {org.workspace_status}
                            </p>
                            <Editor
                                action={`/platform/billing/organisations/${org.id}`}
                                initial={{
                                    status:
                                        org.workspace_status === 'suspended'
                                            ? 'ready'
                                            : 'suspended',
                                    reason: '',
                                }}
                                fields={[
                                    {
                                        name: 'status',
                                        label: 'Workspace status',
                                        type: 'select',
                                        options: [
                                            {
                                                value: 'ready',
                                                label: 'Reactivate',
                                            },
                                            {
                                                value: 'suspended',
                                                label: 'Suspend',
                                            },
                                        ],
                                    },
                                    {
                                        name: 'reason',
                                        label: 'Reason',
                                        required: true,
                                    },
                                ]}
                                submit="Update organization status"
                            />
                        </Panel>
                    ))}
                </>
            )}
            {['History', 'Subscriptions', 'Invoices', 'Audit'].includes(
                tab,
            ) && (
                <>
                    {['History', 'Subscriptions'].includes(tab) && (
                        <>
                            <Panel title="Subscription history (100 per page)">
                                {props.subscriptions.map((s) => (
                                    <p key={s.id}>
                                        {s.snapshot.name} · {s.status} ·{' '}
                                        {s.organisation_id ||
                                            'pending organization'}{' '}
                                        · {date(s.period_start)} —{' '}
                                        {date(s.period_end)}
                                    </p>
                                ))}
                                {props.subscriptions
                                    .filter((s) =>
                                        ['active', 'past_due'].includes(
                                            s.status,
                                        ),
                                    )
                                    .map((s) => (
                                        <details key={'manage-' + s.id}>
                                            <summary>
                                                Manage {s.snapshot.name} ·{' '}
                                                {s.id}
                                            </summary>
                                            <Editor
                                                action={`/platform/subscriptions/${s.id}/state`}
                                                initial={{
                                                    action: '',
                                                    reason: '',
                                                }}
                                                fields={[
                                                    {
                                                        name: 'action',
                                                        label: 'Subscription action',
                                                        type: 'select',
                                                        required: true,
                                                        options: [
                                                            {
                                                                value: '',
                                                                label: 'Select action',
                                                            },
                                                            {
                                                                value: 'suspend',
                                                                label: 'Suspend paid access (past due)',
                                                            },
                                                            {
                                                                value: 'reactivate',
                                                                label: 'Reactivate unexpired verified paid period',
                                                            },
                                                            {
                                                                value: 'cancel',
                                                                label: 'Schedule cancellation at paid period end',
                                                            },
                                                        ],
                                                    },
                                                    {
                                                        name: 'reason',
                                                        label: 'Reason for subscription change',
                                                        type: 'textarea',
                                                        required: true,
                                                    },
                                                ]}
                                                submit="Apply subscription change"
                                            />
                                        </details>
                                    ))}
                            </Panel>
                        </>
                    )}
                    {['History', 'Invoices'].includes(tab) && (
                        <>
                            <Panel title="Invoices">
                                {props.invoices.map((i) => (
                                    <p key={i.id}>
                                        <a
                                            href={`/platform/billing/invoices/${i.id}`}
                                        >
                                            {i.number} · {date(i.issued_at)}
                                        </a>
                                    </p>
                                ))}
                            </Panel>
                        </>
                    )}
                    {['History', 'Audit'].includes(tab) && (
                        <>
                            <Panel title="Activation and configuration audit (100 per page)">
                                {props.audit.map((a) => (
                                    <p key={a.id}>
                                        {a.created_at} · {a.action} · Actor{' '}
                                        {a.actor_id || 'system'} · {a.entity_id}
                                    </p>
                                ))}
                            </Panel>
                            <Panel title="Email delivery outbox">
                                {props.emails.map((e) => (
                                    <p key={e.id}>
                                        {e.event_key} · {e.status} · Attempts{' '}
                                        {e.attempts}
                                    </p>
                                ))}
                                <p>
                                    Sending or uncertain deliveries require
                                    operator review before any resend to avoid
                                    duplicate emails.
                                </p>
                            </Panel>
                        </>
                    )}
                </>
            )}
            <div
                className="billing-actions"
                aria-label="Administration pagination"
            >
                {props.page > 1 && (
                    <a
                        href={`${pagePath}?page=${props.page - 1}&section=${tab}`}
                    >
                        Previous page
                    </a>
                )}
                <span>Page {props.page}</span>
                {props.hasMore && (
                    <a
                        href={`${pagePath}?page=${props.page + 1}&section=${tab}`}
                    >
                        Next page
                    </a>
                )}
            </div>
        </div>
    );
}
