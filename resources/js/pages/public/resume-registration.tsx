import { Send } from 'lucide-react';
import { Link, useForm } from '@inertiajs/react';
import SubscriptionShell from '@/components/subscription-shell';

export default function ResumeRegistration() {
    const form = useForm({ email: '' });
    return (
        <SubscriptionShell title="Resume your paid registration">
            <p>
                Enter the email used at checkout. If a verified payment is
                awaiting registration, we will queue a fresh private link. You
                will not be charged again.
            </p>
            <form
                className="subscription-form"
                onSubmit={(e) => {
                    e.preventDefault();
                    form.post('/subscription/resume');
                }}
            >
                <label>
                    Email Address
                    <input
                        type="email"
                        autoComplete="email"
                        required
                        value={form.data.email}
                        onChange={(e) => form.setData('email', e.target.value)}
                    />
                    {form.errors.email && (
                        <span className="subscription-error">
                            {form.errors.email}
                        </span>
                    )}
                </label>
                <button
                    className="subscription-button"
                    disabled={form.processing}
                >
                    <Send aria-hidden="true" />
                    Request Registration Link
                </button>
                <Link href="/login">Already registered? Subscriber Login</Link>
            </form>
        </SubscriptionShell>
    );
}
