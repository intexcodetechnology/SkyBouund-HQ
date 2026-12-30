import { Ban } from 'lucide-react';
import { router } from '@inertiajs/react';
import { useEffect } from 'react';
import {
    BillingLayout,
    Editor,
    Panel,
    money,
    date,
} from '@/components/billing-ui';
import { Button } from '@/components/ui/button';
import type { Order, Payment } from './types';
export default function OrderPage({
    order,
    payments,
    invoice,
    activationWorkspace: workspace,
}: {
    order: Order;
    payments: Payment[];
    invoice: { id: string; number: string } | null;
    activationWorkspace: { name: string; workspace_status: string } | null;
}) {
    useEffect(() => {
        if (order.status !== 'pending_payment') return;
        const timer = setInterval(
            () =>
                router.reload({
                    only: [
                        'order',
                        'payments',
                        'invoice',
                        'activationWorkspace',
                        'workspace',
                    ],
                }),
            15000,
        );
        return () => clearInterval(timer);
    }, [order.status]);
    const pending = payments.some((p) =>
        ['pending', 'processing'].includes(p.status),
    );
    return (
        <BillingLayout title="Payment & activation status">
            <Panel title={order.snapshot.name}>
                <p role="status">
                    Subscription:{' '}
                    <strong>{order.status.replaceAll('_', ' ')}</strong>
                </p>
                <div className="billing-meta">
                    <span>Order {order.id}</span>
                    {order.entitlement_source === 'internal_test' ? (
                        <span>
                            Internal test entitlement — no payment or invoice
                        </span>
                    ) : (
                        <>
                            <span>{order.cycle}</span>
                            <span>{money(order.snapshot.total)}</span>
                        </>
                    )}
                </div>
                <p>
                    {date(order.period_start)} — {date(order.period_end)}
                </p>
                {order.cancel_at_period_end && (
                    <p>
                        Cancellation is scheduled for the end of this prepaid
                        period.
                    </p>
                )}
                {workspace && (
                    <p>
                        {workspace.name} · Workspace{' '}
                        {workspace.workspace_status}
                    </p>
                )}
                <div className="billing-actions">
                    <a href="/billing">Billing history</a>
                    {order.status === 'active' && (
                        <a href="/dashboard">Continue to workspace</a>
                    )}
                    {invoice && (
                        <a href={`/billing/invoices/${invoice.id}`}>
                            Download {invoice.number}
                        </a>
                    )}
                </div>
            </Panel>
            {order.status === 'pending_payment' && (
                <Panel title="Awaiting verified manual payment">
                    <p className="billing-pre">
                        {order.snapshot.payment_instructions}
                    </p>
                    <p>
                        Transfer the exact total of{' '}
                        {money(order.snapshot.total)}. No card details are
                        collected. Dashboard access stays restricted until
                        payment is independently verified.
                    </p>
                    {pending ? (
                        <p role="status">
                            Your submission is awaiting administrator review.
                            This page checks for updates automatically.
                        </p>
                    ) : (
                        <Editor
                            action={`/billing/orders/${order.id}/payment`}
                            initial={{ reference: '' }}
                            fields={[
                                {
                                    name: 'reference',
                                    label: 'Bank transfer / payment reference',
                                    required: true,
                                },
                            ]}
                            submit="Submit Payment Reference"
                        />
                    )}
                </Panel>
            )}
            <Panel title="Payment history">
                {payments.length === 0 && (
                    <p>No payment reference has been submitted.</p>
                )}
                {payments.map((payment) => (
                    <div key={payment.id}>
                        <p>
                            <strong>{payment.status}</strong> ·{' '}
                            {payment.submitted_reference} ·{' '}
                            {money(payment.amount)}
                        </p>
                        {payment.review_note && <p>{payment.review_note}</p>}
                    </div>
                ))}
            </Panel>
            {order.entitlement_source !== 'internal_test' &&
                ['active', 'pending_payment'].includes(order.status) && (
                    <Panel title="Cancellation">
                        <p>
                            {order.status === 'active'
                                ? 'Schedule cancellation at the end of the paid period. Prepaid access remains available until then.'
                                : 'Cancel this unpaid checkout before submitting a payment. Your account and selected plan remain available.'}
                        </p>
                        <Button
                            variant="destructive"
                            disabled={pending || order.cancel_at_period_end}
                            onClick={() => {
                                if (
                                    window.confirm(
                                        'Confirm this cancellation request?',
                                    )
                                )
                                    router.post(
                                        `/billing/orders/${order.id}/cancel`,
                                    );
                            }}
                        >
                            <Ban aria-hidden="true" />
                            Request Cancellation
                        </Button>
                    </Panel>
                )}
        </BillingLayout>
    );
}
