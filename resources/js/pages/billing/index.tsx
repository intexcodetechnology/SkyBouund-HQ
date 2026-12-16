import { useWorkspaceClock } from '@/hooks/use-workspace-clock';
import { Link, router, useForm, usePage } from '@inertiajs/react';
import { useState } from 'react';
import {
    ArrowRight,
    Building2,
    CreditCard,
    Landmark,
    MoreHorizontal,
    ReceiptText,
    SlidersHorizontal,
    ShieldX,
    Mail,
    ContactRound,
} from 'lucide-react';
import { BillingLayout, money } from '@/components/billing-ui';
import CheckoutLink from '@/components/checkout-link';
import {
    Dialog,
    DialogContent,
    DialogHeader,
    DialogTitle,
    DialogDescription,
} from '@/components/ui/dialog';
import type { Order, Organisation, Payment, Plan } from './types';
import '../../../css/subscriber-billing.css';

type TestMethod = {
    id: string;
    profile: string;
    label: string;
    last_four: string;
    expiry: string;
    type: 'dummy_card';
};
type BillingState = {
    profile: Record<string, string | null>;
    preferences: { email_receipts: boolean; backup_methods: boolean };
    methods: TestMethod[];
    default_method_id: string | null;
};
type Props = {
    currentSubscription: Order | null;
    organisations: Organisation[];
    selectedOrganisation: string | null;
    payments: Payment[];
    transactionPagination: {
        current_page: number;
        last_page: number;
        total: number;
    };
    billingState: BillingState;
    availablePlan: Plan | null;
    dummyEnabled: boolean;
    mailConfigured: boolean;
};
export function paymentMethodName(payment: Payment) {
    return payment.payment_method === 'dummy_card'
        ? 'Test Credit / Debit Card'
        : payment.payment_method === 'dummy_fpx'
          ? `Test FPX${payment.bank_name ? ` · ${payment.bank_name}` : ''}`
          : payment.provider === 'dummy'
            ? 'Legacy test bank'
            : (payment.provider ?? 'Not recorded');
}
export function BillingStatus({ status }: { status: string }) {
    return (
        <span className="subscriber-billing-status" data-status={status}>
            {status.replaceAll('_', ' ')}
        </span>
    );
}
function Toggle({
    checked,
    disabled,
    label,
    onChange,
}: {
    checked: boolean;
    disabled?: boolean;
    label: string;
    onChange: () => void;
}) {
    return (
        <button
            type="button"
            role="switch"
            aria-checked={checked}
            aria-label={label}
            disabled={disabled}
            className="subscriber-billing-toggle"
            onClick={onChange}
        >
            <span />
        </button>
    );
}

export default function Billing({
    currentSubscription: current,
    organisations,
    selectedOrganisation: org,
    payments,
    transactionPagination: pagination,
    billingState: state,
    availablePlan,
    dummyEnabled,
    mailConfigured,
}: Props) {
    const { date } = useWorkspaceClock();
    const { auth } = usePage<{
        auth: { user: { name: string; email: string } };
    }>().props;
    const [dialog, setDialog] = useState<
        'manage' | 'cancel' | 'edit' | 'add' | 'remove' | null
    >(null);
    const [cycle, setCycle] = useState<'monthly' | 'yearly'>(
        current?.cycle === 'yearly' ? 'yearly' : 'monthly',
    );
    const [methodType, setMethodType] = useState<'card' | 'fpx'>('card');
    const [removing, setRemoving] = useState<TestMethod | null>(null);
    const profile = state.profile;
    const selectedOrg = organisations.find((item) => item.id === org);
    const bill = useForm({
        name: profile.name ?? auth.user.name,
        email: profile.email ?? auth.user.email,
        company: profile.company ?? selectedOrg?.name ?? '',
        address: profile.address ?? '',
        phone: profile.phone ?? '',
        registration_number: profile.registration_number ?? '',
        tax_id: profile.tax_id ?? '',
    });
    const preference = useForm({
        email_receipts: state.preferences.email_receipts,
        backup_methods: state.preferences.backup_methods,
    });
    const cancellation = useForm({});
    const method = useForm({
        action: 'add',
        profile: 'demo-card-a',
        method_id: '',
    });
    const expired =
        !!current?.period_end &&
        new Date(current.period_end).getTime() <= Date.now();
    const cancellable =
        current?.status === 'active' &&
        !expired &&
        current.entitlement_source === 'paid';
    const status =
        expired && current?.status === 'active' ? 'expired' : current?.status;
    const testCards = [
        ['demo-card-a', 'Test Card A · •••• 0001'],
        ['demo-card-b', 'Test Card B · •••• 0002'],
        ['demo-card-c', 'Test Card C · •••• 0003'],
    ].filter(([key]) => !state.methods.some((item) => item.profile === key));
    const savePreference = (key: 'email_receipts' | 'backup_methods') => {
        if (!org) return;
        preference.transform(() => ({ [key]: !state.preferences[key] }));
        preference.post(`/billing/organisations/${org}/preferences`, {
            preserveScroll: true,
        });
    };
    const changeMethod = (
        action: 'add' | 'default' | 'remove',
        id?: string,
    ) => {
        if (!org) return;
        method.transform((data) => ({
            action,
            profile: action === 'add' ? data.profile : null,
            method_id: id ?? null,
        }));
        method.post(`/billing/organisations/${org}/payment-methods`, {
            preserveScroll: true,
            onSuccess: () => setDialog(null),
        });
    };
    const close = () => setDialog(null);
    const pageUrl = (page: number) =>
        `/billing?${new URLSearchParams({ ...(org ? { organisation: org } : {}), page: String(page) })}`;
    return (
        <BillingLayout title="Billing">
            <div className="subscriber-billing subscriber-billing-cards">
                {organisations.length > 1 && (
                    <label className="subscriber-billing-workspace">
                        Billing workspace
                        <select
                            value={org ?? ''}
                            onChange={(event) =>
                                router.get('/billing', {
                                    organisation: event.target.value,
                                })
                            }
                        >
                            {organisations.map((item) => (
                                <option value={item.id} key={item.id}>
                                    {item.name}
                                </option>
                            ))}
                        </select>
                    </label>
                )}
                <section
                    className="subscriber-billing-section"
                    aria-labelledby="current-subscription-heading"
                >
                    <div className="subscriber-billing-heading">
                        <div>
                            <h3 id="current-subscription-heading">
                                <Building2 size={19} aria-hidden="true" />
                                Current subscription
                            </h3>
                            <p>Manage your plan and billing interval.</p>
                        </div>
                    </div>
                    {current ? (
                        <>
                            <div
                                className="subscriber-billing-plan"
                            >
                                <span className="subscriber-billing-icon">
                                    <Building2 size={22} />
                                </span>
                                <div>
                                    <strong>{current.snapshot.name}</strong>
                                    <div className="subscriber-billing-plan-meta">
                                        <BillingStatus
                                            status={status ?? 'pending_payment'}
                                        />
                                        <span>
                                            {current.entitlement_source ===
                                            'internal_test'
                                                ? 'Internal test entitlement'
                                                : `${current.cycle === 'yearly' ? 'Yearly' : 'Monthly'} · ${money(current.snapshot.total)}`}
                                        </span>
                                    </div>
                                </div>
                            </div>
                            <dl className="subscriber-billing-facts">
                                <div>
                                    <dt>
                                        {expired
                                            ? 'Expired on'
                                            : 'Paid through'}
                                    </dt>
                                    <dd>{date(current.period_end)}</dd>
                                </div>
                                <div>
                                    <dt>Automatic renewal</dt>
                                    <dd>
                                        {current.cancel_at_period_end
                                            ? 'Cancellation scheduled'
                                            : 'Off — authorized payment required'}
                                    </dd>
                                </div>
                            </dl>
                            {current.payment_mode === 'dummy' && (
                                <p className="subscriber-billing-note">
                                    TEST subscription · no real money charged.
                                    Renewal tests do not schedule financial
                                    charges.
                                </p>
                            )}
                        </>
                    ) : (
                        <p className="subscriber-billing-empty">
                            No subscription is available. Select the configured
                            plan to continue checkout.
                        </p>
                    )}
                </section>
                <section
                    className="subscriber-billing-section subscriber-billing-action-card"
                    aria-labelledby="manage-plan-heading"
                >
                    <div className="subscriber-billing-heading">
                        <div>
                            <h3 id="manage-plan-heading">
                                <SlidersHorizontal
                                    size={19}
                                    aria-hidden="true"
                                />
                                Manage plan
                            </h3>
                            <p>
                                Review the configured plan and choose Monthly or
                                Yearly billing for your next checkout.
                            </p>
                        </div>
                    </div>
                    <button
                        type="button"
                        className="subscriber-billing-button is-primary"
                        onClick={() => {
                            setCycle(
                                current?.cycle === 'yearly'
                                    ? 'yearly'
                                    : 'monthly',
                            );
                            setDialog('manage');
                        }}
                    >
                        {current?.status === 'active' && !expired
                            ? 'Manage Plan'
                            : 'Renew Subscription'}
                        <ArrowRight size={15} aria-hidden="true" />
                    </button>
                </section>
                <section
                    className="subscriber-billing-section subscriber-billing-action-card"
                    aria-labelledby="cancel-plan-heading"
                >
                    <div className="subscriber-billing-heading">
                        <div>
                            <h3 id="cancel-plan-heading">
                                <ShieldX size={19} aria-hidden="true" />
                                Cancel plan
                            </h3>
                            <p>
                                {current?.cancel_at_period_end
                                    ? `Cancellation is scheduled for ${date(current.period_end)}. Your prepaid access remains available until then.`
                                    : 'Cancel your subscription. You will retain access to your subscribed features until the end of your current paid billing period.'}
                            </p>
                        </div>
                    </div>
                    {cancellable &&
                        (current.cancel_at_period_end ? (
                            <button
                                className="subscriber-billing-button"
                                disabled={cancellation.processing}
                                onClick={() =>
                                    cancellation.post(
                                        `/billing/orders/${current.id}/resume`,
                                        {
                                            preserveScroll: true,
                                        },
                                    )
                                }
                            >
                                Resume renewal
                            </button>
                        ) : (
                            <button
                                className="subscriber-billing-button is-danger"
                                onClick={() => setDialog('cancel')}
                            >
                                Cancel Plan
                            </button>
                        ))}
                    {!cancellable && (
                        <p className="subscriber-billing-note">
                            No current paid period is available to cancel.
                            Subscriber data is retained under the configured
                            policy.
                        </p>
                    )}
                </section>
                <section
                    className="subscriber-billing-section"
                    aria-labelledby="transactions-heading"
                >
                    <div className="subscriber-billing-heading">
                        <div>
                            <h3 id="transactions-heading">
                                <ReceiptText size={19} aria-hidden="true" />
                                Transaction history
                            </h3>
                            <p>Your latest payments and test transactions.</p>
                        </div>
                        <span className="subscriber-billing-note">
                            {pagination.total} records
                        </span>
                    </div>
                    <div className="subscriber-billing-transactions">
                        {payments.length ? (
                            payments.map((payment) => (
                                <a
                                    className="subscriber-billing-transaction"
                                    href={`/billing/transactions/${payment.id}`}
                                    target="_blank"
                                    rel="noopener noreferrer"
                                    key={payment.id}
                                    aria-label={`View transaction ${payment.verified_reference ?? payment.submitted_reference}`}
                                >
                                    <span className="subscriber-billing-icon">
                                        {payment.payment_method ===
                                        'dummy_card' ? (
                                            <CreditCard size={19} />
                                        ) : (
                                            <ReceiptText size={19} />
                                        )}
                                    </span>
                                    <div className="subscriber-billing-transaction-name">
                                        <strong>
                                            {payment.subscription?.snapshot
                                                .name ?? 'Subscription payment'}
                                        </strong>
                                        <small>
                                            {date(
                                                payment.verified_at ??
                                                    payment.created_at,
                                            )}{' '}
                                            · {paymentMethodName(payment)}
                                        </small>
                                    </div>
                                    <BillingStatus status={payment.status} />
                                    <strong className="subscriber-billing-amount">
                                        {money(payment.amount)}
                                    </strong>
                                    <span
                                        className="subscriber-billing-transaction-action"
                                        aria-hidden="true"
                                    >
                                        <ArrowRight size={17} />
                                    </span>
                                </a>
                            ))
                        ) : (
                            <p className="subscriber-billing-empty">
                                No transactions recorded yet.
                            </p>
                        )}
                    </div>
                    {pagination.last_page > 1 && (
                        <nav
                            className="subscriber-billing-pagination"
                            aria-label="Transaction pages"
                        >
                            {pagination.current_page > 1 ? (
                                <Link
                                    href={pageUrl(pagination.current_page - 1)}
                                    preserveScroll
                                >
                                    Previous
                                </Link>
                            ) : (
                                <span>Previous</span>
                            )}
                            <span>
                                Page {pagination.current_page} of{' '}
                                {pagination.last_page}
                            </span>
                            {pagination.current_page < pagination.last_page ? (
                                <Link
                                    href={pageUrl(pagination.current_page + 1)}
                                    preserveScroll
                                >
                                    Next
                                </Link>
                            ) : (
                                <span>Next</span>
                            )}
                        </nav>
                    )}
                </section>
                <section
                    className="subscriber-billing-section"
                    aria-labelledby="receipt-preference-heading"
                >
                    <div className="subscriber-billing-preference subscriber-billing-receipts">
                        <div>
                            <h3 id="receipt-preference-heading">
                                <Mail size={19} aria-hidden="true" />
                                Email future receipts
                            </h3>
                            <p>
                                Send optional payment receipts to{' '}
                                {profile.email ?? auth.user.email}. Essential
                                payment and account messages remain enabled.
                            </p>
                            {!mailConfigured && (
                                <small>
                                    Email delivery is not configured; receipts
                                    remain queued until a sending provider is
                                    enabled.
                                </small>
                            )}
                        </div>
                        <Toggle
                            label="Email future receipts"
                            checked={state.preferences.email_receipts}
                            disabled={!org || preference.processing}
                            onChange={() => savePreference('email_receipts')}
                        />
                    </div>
                </section>
                <section
                    className="subscriber-billing-section"
                    aria-labelledby="billing-info-heading"
                >
                    <div className="subscriber-billing-heading">
                        <div>
                            <h3 id="billing-info-heading">
                                <ContactRound size={19} aria-hidden="true" />
                                Billing information
                            </h3>
                            <p>Changes apply to future billing documents.</p>
                        </div>
                        <button
                            className="subscriber-billing-button"
                            disabled={!org}
                            onClick={() => {
                                bill.clearErrors();
                                setDialog('edit');
                            }}
                        >
                            Edit
                        </button>
                    </div>
                    <dl className="subscriber-billing-info">
                        {[
                            ['Billing Email', profile.email ?? auth.user.email],
                            ['Full Name', profile.name ?? auth.user.name],
                            [
                                'Organization / Business Name',
                                profile.company ?? selectedOrg?.name,
                            ],
                            ['Billing Address', profile.address],
                            ['Phone Number', profile.phone],
                            [
                                'Registration number',
                                profile.registration_number,
                            ],
                            ['Tax identifier', profile.tax_id],
                        ].map(([label, value]) => (
                            <div key={label}>
                                <dt>{label}</dt>
                                <dd>{value || 'Not provided'}</dd>
                            </div>
                        ))}
                    </dl>
                </section>
                <section
                    className="subscriber-billing-section"
                    aria-labelledby="payment-methods-heading"
                >
                    <div className="subscriber-billing-heading">
                        <div>
                            <h3 id="payment-methods-heading">
                                <CreditCard size={19} aria-hidden="true" />
                                Payment methods
                            </h3>
                            <p>
                                Fictional test cards only. FPX is authorized
                                separately for each payment.
                            </p>
                        </div>
                        <button
                            className="subscriber-billing-button"
                            disabled={!org || !dummyEnabled}
                            onClick={() => {
                                method.setData(
                                    'profile',
                                    testCards[0]?.[0] ?? 'demo-card-a',
                                );
                                method.clearErrors();
                                setMethodType('card');
                                setDialog('add');
                            }}
                        >
                            Add New
                        </button>
                    </div>
                    {state.methods.length ? (
                        state.methods.map((card) => (
                            <div
                                className="subscriber-billing-method"
                                key={card.id}
                            >
                                <span className="subscriber-billing-icon">
                                    <CreditCard size={23} />
                                </span>
                                <div>
                                    <strong>
                                        {card.label} · •••• {card.last_four}
                                    </strong>
                                    <small>
                                        Expires {card.expiry} · TEST ONLY
                                    </small>
                                </div>
                                {state.default_method_id === card.id && (
                                    <span className="subscriber-billing-default">
                                        Default
                                    </span>
                                )}
                                <details className="subscriber-billing-menu">
                                    <summary
                                        aria-label={`Actions for ${card.label}`}
                                    >
                                        <MoreHorizontal size={19} />
                                    </summary>
                                    <div>
                                        <button
                                            disabled={
                                                method.processing ||
                                                state.default_method_id ===
                                                    card.id ||
                                                !dummyEnabled
                                            }
                                            onClick={(event) => {
                                                event.currentTarget
                                                    .closest('details')
                                                    ?.removeAttribute('open');
                                                changeMethod(
                                                    'default',
                                                    card.id,
                                                );
                                            }}
                                        >
                                            Set as Default
                                        </button>
                                        <button
                                            disabled={
                                                method.processing ||
                                                !dummyEnabled
                                            }
                                            onClick={(event) => {
                                                event.currentTarget
                                                    .closest('details')
                                                    ?.removeAttribute('open');
                                                setRemoving(card);
                                                setDialog('remove');
                                            }}
                                        >
                                            Remove Payment Method
                                        </button>
                                    </div>
                                </details>
                            </div>
                        ))
                    ) : (
                        <p className="subscriber-billing-empty">
                            No saved test cards.
                        </p>
                    )}
                    <div className="subscriber-billing-fpx">
                        <Landmark size={19} aria-hidden="true" />
                        <p>
                            FPX Online Banking uses a new bank authorization for
                            each transaction. It is never stored as a recurring
                            debit mandate.
                        </p>
                    </div>
                    <div className="subscriber-billing-preference">
                        <div>
                            <strong>Backup Payment Methods</strong>
                            <p>
                                Use another authorized payment method if your
                                default payment method fails.
                            </p>
                            <small>
                                Dummy simulation only. Enable with two saved
                                test cards, then explicitly select the backup
                                scenario during a renewal test. No FPX account
                                or real card is charged.
                            </small>
                        </div>
                        <Toggle
                            label="Backup Payment Methods"
                            checked={state.preferences.backup_methods}
                            disabled={
                                !org || !dummyEnabled || preference.processing
                            }
                            onChange={() => savePreference('backup_methods')}
                        />
                    </div>
                    {Object.values(preference.errors).map((error) => (
                        <p
                            role="alert"
                            className="subscriber-billing-error"
                            key={error}
                        >
                            {error}
                        </p>
                    ))}
                </section>
                <Dialog
                    open={dialog !== null}
                    onOpenChange={(open) => {
                        if (!open) close();
                    }}
                >
                    <DialogContent className="subscriber-billing-dialog">
                        <DialogHeader>
                            <DialogTitle>
                                {dialog === 'manage'
                                    ? 'Manage subscription'
                                    : dialog === 'cancel'
                                      ? 'Cancel your plan?'
                                      : dialog === 'edit'
                                        ? 'Edit billing information'
                                        : dialog === 'remove'
                                          ? 'Remove payment method?'
                                          : 'Add payment method'}
                            </DialogTitle>
                            <DialogDescription>
                                {dialog === 'cancel'
                                    ? `Cancellation takes effect on ${date(current?.period_end)}. Access remains available until the paid period ends; no subscriber data is deleted.`
                                    : dialog === 'manage'
                                      ? 'One plan, two billing intervals. Changes require a new authorized checkout.'
                                      : dialog === 'edit'
                                        ? 'Save your billing contact details. Previously issued invoices will not change.'
                                        : dialog === 'remove'
                                          ? 'Remove this fictional test card from your workspace. No financial transaction will occur.'
                                          : 'Use predefined fictional test cards only. Never enter a real card number, CVV, bank password or OTP.'}
                            </DialogDescription>
                        </DialogHeader>
                        {dialog === 'manage' && (
                            <>
                                <div className="subscriber-billing-intervals">
                                    {(['monthly', 'yearly'] as const).map(
                                        (value) => (
                                            <button
                                                key={value}
                                                type="button"
                                                aria-pressed={cycle === value}
                                                disabled={
                                                    !availablePlan?.[
                                                        `${value}_amount`
                                                    ]
                                                }
                                                onClick={() => setCycle(value)}
                                            >
                                                <strong>
                                                    {value === 'monthly'
                                                        ? 'Monthly'
                                                        : 'Yearly'}
                                                </strong>
                                                <span>
                                                    {availablePlan?.[
                                                        `${value}_amount`
                                                    ]
                                                        ? money(
                                                              availablePlan[
                                                                  `${value}_amount`
                                                              ]!,
                                                          )
                                                        : 'Unavailable'}
                                                </span>
                                            </button>
                                        ),
                                    )}
                                </div>
                                {availablePlan?.[`${cycle}_amount`] ? (
                                    <CheckoutLink
                                        cycle={cycle}
                                        className="subscriber-billing-button is-primary"
                                    >
                                        Continue to Checkout
                                        <ArrowRight size={16} />
                                    </CheckoutLink>
                                ) : (
                                    <p className="subscriber-billing-note">
                                        Checkout is unavailable until an offer
                                        and this billing interval are configured
                                        and approved.
                                    </p>
                                )}
                                <p className="subscriber-billing-note">
                                    Your existing paid period remains unchanged
                                    until a new payment is verified.
                                </p>
                            </>
                        )}
                        {dialog === 'cancel' && current && (
                            <>
                                <p className="subscriber-billing-note">
                                    Effective cancellation date:{' '}
                                    <strong>{date(current.period_end)}</strong>.
                                    Automatic renewal remains off.
                                </p>
                                <div className="subscriber-billing-dialog-actions">
                                    <button
                                        className="subscriber-billing-button"
                                        onClick={close}
                                    >
                                        Keep plan
                                    </button>
                                    <button
                                        className="subscriber-billing-button is-danger"
                                        disabled={cancellation.processing}
                                        onClick={() =>
                                            cancellation.post(
                                                `/billing/orders/${current.id}/cancel`,
                                                {
                                                    preserveScroll: true,
                                                    onSuccess: close,
                                                },
                                            )
                                        }
                                    >
                                        Confirm Cancellation
                                    </button>
                                </div>
                                {Object.values(cancellation.errors)
                                    .map(String)
                                    .map((error) => (
                                        <p
                                            className="subscriber-billing-error"
                                            key={error}
                                        >
                                            {error}
                                        </p>
                                    ))}
                            </>
                        )}
                        {dialog === 'edit' && (
                            <form
                                onSubmit={(event) => {
                                    event.preventDefault();
                                    bill.post(
                                        `/billing/organisations/${org}/details`,
                                        {
                                            preserveScroll: true,
                                            onSuccess: close,
                                        },
                                    );
                                }}
                            >
                                <div className="subscriber-billing-edit-grid">
                                    {(
                                        [
                                            {
                                                key: 'name',
                                                label: 'Full Name',
                                                required: true,
                                            },
                                            {
                                                key: 'email',
                                                label: 'Billing Email',
                                                required: true,
                                                type: 'email',
                                            },
                                            {
                                                key: 'company',
                                                label: 'Organization / Business Name',
                                                required: true,
                                            },
                                            {
                                                key: 'address',
                                                label: 'Billing Address',
                                                required: true,
                                            },
                                            {
                                                key: 'phone',
                                                label: 'Phone Number',
                                                type: 'tel',
                                            },
                                            {
                                                key: 'registration_number',
                                                label: 'Registration number (if applicable)',
                                            },
                                            {
                                                key: 'tax_id',
                                                label: 'Tax identifier (if applicable)',
                                            },
                                        ] as const
                                    ).map((field) => (
                                        <label key={field.key}>
                                            {field.label}
                                            <input
                                                type={
                                                    'type' in field
                                                        ? field.type
                                                        : 'text'
                                                }
                                                required={
                                                    'required' in field &&
                                                    field.required
                                                }
                                                value={bill.data[field.key]}
                                                maxLength={
                                                    field.key === 'address'
                                                        ? 1500
                                                        : field.key === 'phone'
                                                          ? 32
                                                          : field.key ===
                                                                  'registration_number' ||
                                                              field.key ===
                                                                  'tax_id'
                                                            ? 120
                                                            : 255
                                                }
                                                onChange={(event) =>
                                                    bill.setData(
                                                        field.key,
                                                        event.target.value,
                                                    )
                                                }
                                            />
                                            {bill.errors[field.key] && (
                                                <span className="subscriber-billing-error">
                                                    {bill.errors[field.key]}
                                                </span>
                                            )}
                                        </label>
                                    ))}
                                </div>
                                <div className="subscriber-billing-dialog-actions">
                                    <button
                                        type="button"
                                        className="subscriber-billing-button"
                                        onClick={close}
                                    >
                                        Cancel
                                    </button>
                                    <button
                                        className="subscriber-billing-button is-primary"
                                        disabled={bill.processing}
                                    >
                                        Save billing information
                                    </button>
                                </div>
                            </form>
                        )}
                        {dialog === 'add' && (
                            <>
                                <div className="subscriber-billing-intervals">
                                    <button
                                        aria-pressed={methodType === 'card'}
                                        onClick={() => setMethodType('card')}
                                    >
                                        <CreditCard size={19} />
                                        Credit / Debit Card
                                    </button>
                                    <button
                                        aria-pressed={methodType === 'fpx'}
                                        onClick={() => setMethodType('fpx')}
                                    >
                                        <Landmark size={19} />
                                        FPX Online Banking
                                    </button>
                                </div>
                                {methodType === 'card' ? (
                                    <>
                                        <label className="subscriber-billing-field">
                                            Fictional test card
                                            <select
                                                value={method.data.profile}
                                                onChange={(event) =>
                                                    method.setData(
                                                        'profile',
                                                        event.target.value,
                                                    )
                                                }
                                            >
                                                {testCards.map(
                                                    ([key, label]) => (
                                                        <option
                                                            key={key}
                                                            value={key}
                                                        >
                                                            {label}
                                                        </option>
                                                    ),
                                                )}
                                            </select>
                                        </label>
                                        {testCards.length ? (
                                            <button
                                                className="subscriber-billing-button is-primary"
                                                disabled={method.processing}
                                                onClick={() =>
                                                    changeMethod('add')
                                                }
                                            >
                                                Save Test Card
                                            </button>
                                        ) : (
                                            <p className="subscriber-billing-note">
                                                All available fictional cards
                                                are already saved.
                                            </p>
                                        )}
                                    </>
                                ) : (
                                    <>
                                        <p className="subscriber-billing-note">
                                            FPX cannot be saved for automatic
                                            charging. Start a checkout, then
                                            choose FPX and authorize a new
                                            fictional bank payment.
                                        </p>
                                        <CheckoutLink
                                            cycle={cycle}
                                            className="subscriber-billing-button is-primary"
                                        >
                                            Start authorized checkout
                                            <ArrowRight size={16} />
                                        </CheckoutLink>
                                    </>
                                )}
                                {Object.values(method.errors).map((error) => (
                                    <p
                                        className="subscriber-billing-error"
                                        key={error}
                                    >
                                        {error}
                                    </p>
                                ))}
                            </>
                        )}
                        {dialog === 'remove' && removing && (
                            <>
                                <p>
                                    {removing.label} · •••• {removing.last_four}
                                </p>
                                <div className="subscriber-billing-dialog-actions">
                                    <button
                                        className="subscriber-billing-button"
                                        onClick={close}
                                    >
                                        Keep method
                                    </button>
                                    <button
                                        className="subscriber-billing-button is-danger"
                                        disabled={method.processing}
                                        onClick={() =>
                                            changeMethod('remove', removing.id)
                                        }
                                    >
                                        Remove Payment Method
                                    </button>
                                </div>
                            </>
                        )}
                    </DialogContent>
                </Dialog>
            </div>
        </BillingLayout>
    );
}
