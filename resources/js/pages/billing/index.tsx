import {
    BillingLayout,
    Panel,
    Editor,
    money,
    date,
} from '@/components/billing-ui';
import type {
    Order,
    Organisation,
    Invoice,
    Payment,
    Registration,
} from './types';
export default function Billing({
    orders,
    organisations,
    invoices,
    payments,
    registration,
    billingProfiles,
}: {
    orders: Order[];
    organisations: Organisation[];
    invoices: Invoice[];
    payments: Payment[];
    registration: Registration | null;
    billingProfiles: Record<string, Order['billing_details'] | null>;
}) {
    return (
        <BillingLayout title="Subscription & billing">
            <p>
                Workspace access requires a valid subscription entitlement.
                Account security and organization membership checks still apply.
            </p>
            <div className="billing-actions">
                <a href="/plans">
                    Renew subscription / select billing interval
                </a>
                {registration && !registration.organisation_id && (
                    <a href="/billing/checkout">Resume checkout</a>
                )}
            </div>
            {orders.length === 0 && (
                <Panel>
                    <p>
                        No subscription orders are available. Organization
                        members without billing authority should contact their
                        administrator.
                    </p>
                </Panel>
            )}
            <div className="billing-grid">
                {orders.map((order) => (
                    <Panel key={order.id} title={order.snapshot.name}>
                        {order.payment_mode === 'dummy' && (
                            <p>
                                TEST subscription — simulated payment, no real
                                money charged.
                            </p>
                        )}
                        <p>
                            {order.status.replaceAll('_', ' ')} ·{' '}
                            {order.entitlement_source === 'internal_test'
                                ? 'Internal test entitlement — no payment or invoice'
                                : `${order.cycle} · ${money(order.snapshot.total)}`}
                        </p>
                        <p>
                            {date(order.period_start)} —{' '}
                            {date(order.period_end)}
                        </p>
                        {order.cancel_at_period_end && (
                            <p>Cancellation scheduled at period end.</p>
                        )}
                        <h3>Included features</h3>
                        <p>
                            {Object.entries(order.snapshot.features)
                                .filter(([, on]) => on)
                                .map(([name]) => name.replaceAll('-', ' '))
                                .join(' · ')}
                        </p>
                        <ul className="billing-list">
                            {Object.entries(order.snapshot.limits).map(
                                ([name, value]) => (
                                    <li key={name}>
                                        {name}
                                        <strong>{value}</strong>
                                    </li>
                                ),
                            )}
                        </ul>
                        <p>
                            {order.billing_details.company} ·{' '}
                            {order.billing_details.email}
                        </p>
                        <a
                            className="underline"
                            href={`/billing/orders/${order.id}`}
                        >
                            View payment and activation status
                        </a>
                    </Panel>
                ))}
            </div>
            <Panel title="Billing history">
                {invoices.length === 0 ? (
                    <p>No invoices issued yet.</p>
                ) : (
                    <ul className="billing-list">
                        {invoices.map((invoice) => (
                            <li key={invoice.id}>
                                <span>
                                    {invoice.number} · {date(invoice.issued_at)}
                                </span>
                                <a href={`/billing/invoices/${invoice.id}`}>
                                    Download Invoice
                                </a>
                                <a
                                    href={`/billing/invoices/${invoice.id}?type=receipt`}
                                >
                                    Download Receipt
                                </a>
                            </li>
                        ))}
                    </ul>
                )}
                <h3>Transactions</h3>
                {payments.map((payment) => (
                    <p key={payment.id}>
                        {date(payment.created_at)} · {payment.status} ·{' '}
                        {money(payment.amount)} · {payment.submitted_reference}
                    </p>
                ))}
            </Panel>
            {organisations.map((org) => (
                <Panel key={org.id} title={org.name}>
                    <p>Workspace: {org.workspace_status}</p>
                    <details>
                        <summary>Update billing information</summary>
                        <Editor
                            action={`/billing/organisations/${org.id}/details`}
                            initial={{
                                company:
                                    billingProfiles[org.id]?.company ||
                                    org.name,
                                address: billingProfiles[org.id]?.address || '',
                                email: billingProfiles[org.id]?.email || '',
                                registration_number:
                                    billingProfiles[org.id]
                                        ?.registration_number || '',
                                tax_id: billingProfiles[org.id]?.tax_id || '',
                            }}
                            fields={[
                                {
                                    name: 'company',
                                    label: 'Billing company',
                                    required: true,
                                },
                                {
                                    name: 'address',
                                    label: 'Billing address',
                                    type: 'textarea',
                                    required: true,
                                },
                                {
                                    name: 'email',
                                    label: 'Billing email',
                                    type: 'email',
                                    required: true,
                                },
                                {
                                    name: 'registration_number',
                                    label: 'Company registration number',
                                    required: true,
                                },
                                { name: 'tax_id', label: 'Tax identifier' },
                            ]}
                            submit="Save billing information"
                        />
                    </details>
                    <div className="billing-grid">
                        <div>
                            <h3>Organization details</h3>
                            <Editor
                                action={`/billing/organisations/${org.id}/workspace`}
                                initial={{ company_name: org.name, phone: '' }}
                                fields={[
                                    {
                                        name: 'company_name',
                                        label: 'Company name',
                                        required: true,
                                    },
                                    { name: 'phone', label: 'Company phone' },
                                ]}
                                submit="Save workspace"
                            />
                        </div>
                        <div>
                            <h3>Create a branch</h3>
                            <Editor
                                action={`/billing/organisations/${org.id}/branches`}
                                initial={{ name: '' }}
                                fields={[
                                    {
                                        name: 'name',
                                        label: 'Branch name',
                                        required: true,
                                    },
                                ]}
                                submit="Create branch"
                            />
                        </div>
                    </div>
                </Panel>
            ))}
        </BillingLayout>
    );
}
