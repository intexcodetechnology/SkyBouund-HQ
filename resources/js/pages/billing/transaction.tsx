import { useWorkspaceClock } from '@/hooks/use-workspace-clock';
import { Link } from '@inertiajs/react';
import { ArrowLeft, Download, ReceiptText } from 'lucide-react';
import { BillingLayout, money } from '@/components/billing-ui';
import { BillingStatus, paymentMethodName } from './index';
import type { Order, Payment } from './types';
import '../../../css/subscriber-billing.css';
export default function Transaction({
    payment,
    order,
    invoice,
}: {
    payment: Payment;
    order: Order;
    invoice: {
        id: string;
        number: string;
        issued_at: string;
        document: { billing: Record<string, string | null> };
    } | null;
}) {
    const { date } = useWorkspaceClock();
    return (
        <BillingLayout title="Payment details">
            <div className="subscriber-billing subscriber-billing-detail">
                <Link
                    href={`/billing${order.organisation_id ? `?organisation=${order.organisation_id}` : ''}`}
                    className="subscriber-billing-back"
                >
                    <ArrowLeft size={16} />
                    Back to Billing
                </Link>
                <section className="subscriber-billing-section">
                    <div className="subscriber-billing-heading">
                        <div>
                            <h3>Transaction details</h3>
                            <p>{order.snapshot.name}</p>
                        </div>
                        <BillingStatus status={payment.status} />
                    </div>
                    <div
                        className="subscriber-billing-plan"
                    >
                        <ReceiptText size={26} />
                        <strong>{money(payment.amount)}</strong>
                    </div>
                    <dl className="subscriber-billing-info">
                        {[
                            ['Payment method', paymentMethodName(payment)],
                            [
                                'Payment date',
                                date(payment.verified_at ?? payment.created_at),
                            ],
                            [
                                'Billing interval',
                                order.cycle === 'yearly' ? 'Yearly' : 'Monthly',
                            ],
                            [
                                'Transaction reference',
                                payment.verified_reference ??
                                    payment.submitted_reference,
                            ],
                            ['Invoice number', invoice?.number ?? 'Not issued'],
                            ['Payment note', payment.review_note ?? '—'],
                        ].map(([label, value]) => (
                            <div key={label}>
                                <dt>{label}</dt>
                                <dd>{value}</dd>
                            </div>
                        ))}
                    </dl>
                </section>
                {invoice ? (
                    <section
                        className="subscriber-billing-section"
                    >
                        <h3>Issued billing details</h3>
                        <p className="subscriber-billing-note">
                            These details are the original invoice snapshot and
                            do not change when your billing profile is edited.
                        </p>
                        <dl className="subscriber-billing-info">
                            {Object.entries(invoice.document.billing)
                                .filter(
                                    ([key, value]) =>
                                        [
                                            'name',
                                            'company',
                                            'email',
                                            'address',
                                            'phone',
                                            'registration_number',
                                            'tax_id',
                                        ].includes(key) && value,
                                )
                                .map(([key, value]) => (
                                    <div key={key}>
                                        <dt>{key.replaceAll('_', ' ')}</dt>
                                        <dd>{value}</dd>
                                    </div>
                                ))}
                        </dl>
                        <div className="subscriber-billing-dialog-actions">
                            <a
                                className="subscriber-billing-button"
                                href={`/billing/invoices/${invoice.id}?type=invoice`}
                            >
                                <Download size={16} />
                                Download Invoice
                            </a>
                            <a
                                className="subscriber-billing-button"
                                href={`/billing/invoices/${invoice.id}?type=receipt`}
                            >
                                <Download size={16} />
                                Download Receipt
                            </a>
                        </div>
                    </section>
                ) : (
                    <p className="subscriber-billing-empty">
                        Invoice and receipt downloads are unavailable until
                        payment is successfully verified.
                    </p>
                )}
                {payment.provider === 'dummy' && (
                    <p className="subscriber-billing-note">
                        TEST PAYMENT — NO REAL MONEY WAS CHARGED. Test documents
                        are not valid for payment or tax purposes.
                    </p>
                )}
            </div>
        </BillingLayout>
    );
}
