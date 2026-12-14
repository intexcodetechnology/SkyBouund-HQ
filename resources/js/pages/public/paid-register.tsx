import { useForm } from '@inertiajs/react';
import SubscriptionShell from '@/components/subscription-shell';
import LegalLink from '@/components/legal-link';
import type { Order } from '@/pages/billing/types';

export default function PaidRegister({
    order,
    token,
    policyVersion,
}: {
    order: Order & {
        billing_details: Order['billing_details'] & { name: string };
    };
    token: string;
    policyVersion: string;
}) {
    const form = useForm({
        password: '',
        password_confirmation: '',
        terms: false,
        policy_version: policyVersion,
    });
    return (
        <SubscriptionShell title="Complete your paid registration">
            {order.snapshot.terms && <p>Plan terms: {order.snapshot.terms}</p>}
            <p>
                Payment verified for {order.billing_details.name} ·{' '}
                {order.billing_details.email} · {order.billing_details.company}.
                Your workspace activates after email verification.
            </p>
            <form
                className="subscription-form"
                onSubmit={(e) => {
                    e.preventDefault();
                    form.post(`/onboarding/${order.id}/${token}`);
                }}
            >
                <p>
                    Choose a password with at least 12 characters, upper and
                    lower case letters, a number, and a symbol.
                </p>
                {(['password', 'password_confirmation'] as const).map((key) => (
                    <label key={key}>
                        {key === 'password'
                            ? 'Create password'
                            : 'Confirm password'}
                        <input
                            type="password"
                            autoComplete="new-password"
                            required
                            minLength={12}
                            maxLength={255}
                            value={form.data[key]}
                            onChange={(e) => form.setData(key, e.target.value)}
                        />
                        {form.errors[key] && (
                            <span className="subscription-error">
                                {form.errors[key]}
                            </span>
                        )}
                    </label>
                ))}
                <label className="subscription-accept">
                    <input
                        type="checkbox"
                        required
                        checked={form.data.terms}
                        onChange={(e) =>
                            form.setData('terms', e.target.checked)
                        }
                    />
                    <span>
                        I accept the <LegalLink policy="terms" /> and{' '}
                        <LegalLink policy="privacy" /> ({policyVersion}).
                    </span>
                </label>
                {Object.values(form.errors).map((error) => (
                    <p className="subscription-error" key={error}>
                        {error}
                    </p>
                ))}
                <button
                    className="subscription-button"
                    disabled={form.processing}
                >
                    Register & verify email
                </button>
            </form>
        </SubscriptionShell>
    );
}
