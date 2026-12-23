import { Link } from '@inertiajs/react';
import type { CSSProperties } from 'react';
import {
    ArrowRight,
    Check,
    ChevronDown,
    Download,
    FileText,
    ReceiptText,
    ShieldCheck,
} from 'lucide-react';
import SubscriptionShell from '@/components/subscription-shell';
import { money } from '@/components/billing-ui';
import type { Order, Payment } from '@/pages/billing/types';
import '../../css/payment-success.css';

function paymentDate(value?: string | null) {
    if (!value) return 'Not recorded';
    const date = new Date(
        value.includes('T') ? value : value.replace(' ', 'T') + 'Z',
    );
    if (Number.isNaN(date.getTime())) return 'Not recorded';
    return new Intl.DateTimeFormat('en-MY', {
        timeZone: 'Asia/Kuala_Lumpur',
        day: 'numeric',
        month: 'short',
        year: 'numeric',
        hour: 'numeric',
        minute: '2-digit',
    }).format(date);
}

export default function PaymentSuccess({
    order,
    payment,
    invoice,
    registrationUrl,
}: {
    order: Order;
    payment: Payment;
    invoice: { id: string; number: string } | null;
    registrationUrl: string | null;
}) {
    const testPayment =
        payment.provider === 'dummy' || order.payment_mode === 'dummy';
    const documentUrl = `/checkout/${order.id}/document`;
    const detailRows = [
        ['Invoice Number', invoice?.number ?? 'Not available'],
        ['Payment Date · MYT', paymentDate(payment.verified_at)],
        [
            'Payment Method',
            payment.payment_method === 'dummy_card'
                ? 'Dummy Credit / Debit Card'
                : payment.payment_method === 'dummy_fpx'
                  ? `Dummy FPX${payment.bank_name ? ` · ${payment.bank_name}` : ''}`
                  : testPayment
                    ? 'Dummy Bank'
                    : (payment.provider ?? 'Not recorded'),
        ],
        ['Subscription', order.snapshot.name],
        ['Billing Interval', order.cycle === 'yearly' ? 'Yearly' : 'Monthly'],
        ['Payment Status', 'Paid'],
        ['Transaction Reference', payment.verified_reference ?? payment.id],
    ];
    return (
        <SubscriptionShell title="Payment Successful" variant="success">
            <div className="payment-success-hero">
                <div
                    className="payment-success-illustration"
                    aria-hidden="true"
                >
                    <ReceiptText size={46} strokeWidth={1.25} />
                    <span>
                        <Check size={18} strokeWidth={3} />
                    </span>
                </div>
                <h1>Payment Successful</h1>
                <p className="payment-success-caption">
                    {testPayment
                        ? 'Your simulated payment has been verified.'
                        : 'Your payment has been verified.'}
                </p>
                <p
                    className="payment-success-amount"
                    aria-label={`Amount paid ${money(payment.amount)}`}
                >
                    {money(payment.amount)}
                </p>
            </div>
            <details className="payment-success-details">
                <summary>
                    <span>
                        <FileText size={15} aria-hidden="true" />
                        View invoice and payment details
                    </span>
                    <ChevronDown size={16} aria-hidden="true" />
                </summary>
                <dl>
                    {detailRows.map(([label, value], index) => (
                        <div
                            key={label}
                            style={
                                {
                                    '--detail-delay': `${index * 45}ms`,
                                } as CSSProperties
                            }
                        >
                            <dt>{label}</dt>
                            <dd>
                                {label === 'Payment Status' ? (
                                    <span className="payment-success-paid">
                                        <Check size={11} aria-hidden="true" />
                                        {value}
                                    </span>
                                ) : (
                                    value
                                )}
                            </dd>
                        </div>
                    ))}
                </dl>
            </details>
            <div
                className="payment-success-documents"
                aria-label="Payment documents"
            >
                {invoice ? (
                    <>
                        <a
                            href={`${documentUrl}?type=invoice`}
                            className="payment-success-download"
                            title="Download your generated invoice"
                        >
                            <Download size={15} aria-hidden="true" />
                            Download Invoice
                        </a>
                        <a
                            href={`${documentUrl}?type=receipt`}
                            className="payment-success-download"
                            title="Download your generated payment receipt"
                        >
                            <ReceiptText size={15} aria-hidden="true" />
                            Download Receipt
                        </a>
                    </>
                ) : (
                    <>
                        <button className="payment-success-download" disabled>
                            <Download size={15} aria-hidden="true" />
                            Download Invoice
                        </button>
                        <button className="payment-success-download" disabled>
                            <ReceiptText size={15} aria-hidden="true" />
                            Download Receipt
                        </button>
                    </>
                )}
            </div>
            <p className="payment-success-document-note">
                {invoice
                    ? 'Download your invoice and payment receipt as separate PDF documents.'
                    : 'Payment documents are not available yet. Refresh this page or contact your platform administrator.'}
            </p>
            <div className="payment-success-next">
                {registrationUrl && (
                    <Link
                        href={registrationUrl}
                        className="payment-success-continue"
                    >
                        Continue to Registration
                        <ArrowRight size={16} aria-hidden="true" />
                    </Link>
                )}
                {order.status === 'pending_registration' &&
                    !registrationUrl && (
                        <Link
                            href="/subscription/resume"
                            className="payment-success-continue"
                        >
                            Resume Registration
                            <ArrowRight size={16} aria-hidden="true" />
                        </Link>
                    )}
                {order.status === 'pending_verification' && (
                    <Link
                        href="/email/verify"
                        className="payment-success-continue"
                    >
                        Continue Email Verification
                        <ArrowRight size={16} aria-hidden="true" />
                    </Link>
                )}
                {order.status === 'active' && (
                    <Link
                        href="/dashboard"
                        className="payment-success-continue"
                    >
                        Open Subscriber Dashboard
                        <ArrowRight size={16} aria-hidden="true" />
                    </Link>
                )}
                {order.status === 'pending_registration' && (
                    <p>
                        Create your password, then verify your email to activate
                        your workspace.
                    </p>
                )}
            </div>
            {testPayment && (
                <div className="payment-success-test-notice">
                    <ShieldCheck size={15} aria-hidden="true" />
                    <div>
                        <strong>
                            TEST PAYMENT — NO REAL MONEY WAS CHARGED
                        </strong>
                        <span>
                            TEST DOCUMENT — NOT VALID FOR PAYMENT OR TAX
                            PURPOSES
                        </span>
                    </div>
                </div>
            )}
            {/* Extra agents are bought from Agent Management, so that is where the admin goes back to. */}
            {order.purchase_type === 'extra_users' ? (
                <Link href="/agents" className="payment-success-back">
                    Back to Agent Management
                </Link>
            ) : (
                <Link href="/plans" className="payment-success-back">
                    Back to Plans
                </Link>
            )}
        </SubscriptionShell>
    );
}
