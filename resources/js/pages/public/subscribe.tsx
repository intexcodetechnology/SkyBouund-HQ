import { Link, useForm } from '@inertiajs/react';
import { useEffect, useState } from 'react';
import SubscriptionShell from '@/components/subscription-shell';
import { Spinner } from '@/components/ui/spinner';
import LegalLink from '@/components/legal-link';
import { money } from '@/components/billing-ui';
import type { Plan } from '@/pages/billing/types';

type Details = { name: string; email: string; company: string; phone: string };
const draftKey = 'skybound.checkout.details';
function initialDetails(
    customer: { name: string; email: string } | null,
    saved: Partial<Details> | null,
): Details {
    const empty = {
        name: customer?.name ?? '',
        email: customer?.email ?? '',
        company: '',
        phone: '',
    };
    for (const key of ['name', 'email', 'company', 'phone'] as const) {
        if (typeof saved?.[key] === 'string') empty[key] = saved[key];
    }
    if (customer) empty.email = customer.email;
    try {
        const draft = JSON.parse(sessionStorage.getItem(draftKey) ?? 'null');
        if (
            draft?.owner !== (customer?.email ?? null) ||
            typeof draft?.expiresAt !== 'number' ||
            draft.expiresAt < Date.now()
        )
            return empty;
        const details = { ...empty };
        for (const key of ['name', 'email', 'company', 'phone'] as const) {
            if (typeof draft.data?.[key] === 'string')
                details[key] = draft.data[key].slice(
                    0,
                    key === 'phone' ? 32 : 255,
                );
        }
        if (customer) details.email = customer.email;
        return details;
    } catch {
        return empty;
    }
}

export default function Subscribe({
    plan,
    cycle,
    customer,
    checkoutDetails = null,
}: {
    plan: Plan;
    cycle: 'monthly' | 'yearly';
    customer: { name: string; email: string } | null;
    checkoutDetails?: Partial<Details> | null;
}) {
    const [defaults] = useState(() =>
        initialDetails(customer, checkoutDetails),
    );
    const form = useForm(
        `checkout.details.${customer?.email ?? 'guest'}`,
        defaults,
    );
    useEffect(() => {
        // Tab-scoped, short-lived contact draft only; never passwords or payment credentials.
        try {
            sessionStorage.setItem(
                draftKey,
                JSON.stringify({
                    owner: customer?.email ?? null,
                    expiresAt: Date.now() + 30 * 60 * 1000,
                    data: form.data,
                }),
            );
        } catch {
            /* History-based form remembering still works when storage is unavailable. */
        }
    }, [form.data, customer?.email]);
    return (
        <SubscriptionShell
            title={
                customer ? 'Renew your subscription' : 'Subscription details'
            }
        >
            <p>
                {plan.name} · {cycle} · {money(plan[`${cycle}_amount`] ?? 0)}.
                No account or active subscription is created before verified
                test payment.
            </p>
            <form
                className="subscription-form subscription-details-form"
                onSubmit={(e) => {
                    e.preventDefault();
                    form.post('/checkout', {
                        onSuccess: () => {
                            try {
                                sessionStorage.removeItem(draftKey);
                            } catch {
                                /* Storage may be disabled. */
                            }
                        },
                    });
                }}
            >
                {(['name', 'email', 'company', 'phone'] as const).map((key) => (
                    <label key={key}>
                        {
                            {
                                name: 'Full Name *',
                                email: 'Email Address *',
                                company: 'Organization / Business Name *',
                                phone: 'Phone Number (optional)',
                            }[key]
                        }
                        <input
                            type={
                                key === 'email'
                                    ? 'email'
                                    : key === 'phone'
                                      ? 'tel'
                                      : 'text'
                            }
                            value={form.data[key]}
                            required={key !== 'phone'}
                            disabled={form.processing}
                            maxLength={key === 'phone' ? 32 : 255}
                            readOnly={key === 'email' && !!customer}
                            autoComplete={
                                {
                                    name: 'name',
                                    email: 'email',
                                    company: 'organization',
                                    phone: 'tel',
                                }[key]
                            }
                            onChange={(e) => form.setData(key, e.target.value)}
                        />
                        {form.errors[key] && (
                            <span className="subscription-error">
                                {form.errors[key]}
                            </span>
                        )}
                    </label>
                ))}
                <p>
                    Review the <LegalLink policy="terms" /> and{' '}
                    <LegalLink policy="privacy" /> before continuing. You will
                    be asked to accept the applicable terms during registration.
                </p>
                <button
                    className="subscription-button"
                    disabled={form.processing}
                    aria-busy={form.processing}
                >
                    {form.processing ? (
                        <>
                            <Spinner /> Preparing checkout…
                        </>
                    ) : (
                        'Choose Payment Method'
                    )}
                </button>
                <Link href="/plans">Change billing interval</Link>
                <Link href="/subscription/resume">
                    Already paid? Resume registration
                </Link>
            </form>
        </SubscriptionShell>
    );
}
