import { Head, Link, useRemember } from '@inertiajs/react';
import { ArrowRight, Check, ChevronDown, Info, Users } from 'lucide-react';
import PublicNavbar from '@/components/public-navbar';
import CheckoutLink, { usePlansCheckoutCycle } from '@/components/checkout-link';
import { money } from '@/components/billing-ui';
import { CtaBand, Faq, Section } from '@/components/public/marketing';
import type { Plan } from '@/pages/billing/types';
import '../../../css/marketing.css';

const features: Record<string, string> = {
    dashboard: 'Workspace dashboard',
    customers: 'Customer database',
    tasks: 'Task management',
    agents: 'Agent management',
    reports: 'Reports & analytics',
    products: 'Product management',
    'auto-dialing': 'Calling workspace',
    'system-settings': 'Organization settings',
};
const limits: Record<string, string> = {
    users: 'Users',
    agents: 'Agents',
    branches: 'Branches',
};

export default function Pricing({
    plans,
    signupAvailable,
    testMode = false,
    selectedCycle = 'monthly',
}: {
    plans: Plan[];
    signupAvailable: boolean;
    testMode?: boolean;
    selectedCycle?: 'monthly' | 'yearly';
}) {
    const [cycle, setCycle] = useRemember<'monthly' | 'yearly'>(selectedCycle, 'plans.billing-cycle');
    usePlansCheckoutCycle(cycle);
    const cycles = ['monthly', ...(plans.some((p) => !!p.yearly_amount) ? ['yearly' as const] : [])] as const;
    const unit = cycle === 'monthly' ? 'month' : 'year';
    const purchasable = signupAvailable && plans.some((p) => !!p[`${cycle}_amount`]);
    const faqs = [
        {
            q: 'Can I subscribe right now?',
            a: purchasable
                ? 'Yes. Choose a plan, complete payment, register your account and verify your email to activate your workspace.'
                : 'Checkout opens once the subscription plans, billing details and legal policies have been approved. Plans that are not available cannot be purchased.',
        },
        {
            q: 'How am I billed?',
            a: 'The current plans are billed monthly in Malaysian Ringgit (MYR). Each plan shows the billing options and prices that are available.',
        },
        {
            q: 'Can I use the dashboard before I pay?',
            a: 'No. Dashboard access starts once your payment is verified, the subscription is active and your workspace is set up.',
        },
        {
            q: 'Can I log in without an active subscription?',
            a: 'Yes. You can log in to finish verification or sort out a subscription or payment issue. Workspace features stay locked until your subscription is active.',
        },
    ];

    return (
        <>
            <Head title="Subscription Plans" />
            <PublicNavbar />
            <div className="mk">
                <a className="skip-link" href="#subscription-main">
                    Skip to subscription plans
                </a>
                <main id="subscription-main">
                    <section className="mk-hero mk-hero-center" aria-labelledby="subscription-title">
                        <div className="mk-wrap">
                            <p className="mk-kicker">Plans</p>
                            <h1 id="subscription-title">Simple pricing for your calling team</h1>
                            <p className="mk-lead">
                                {plans.length
                                    ? 'Pick the package that fits your team. Your Admin counts as one user.'
                                    : 'Subscription plans will appear here once they are published.'}
                            </p>
                            {testMode && (
                                <p className="mk-test-note">
                                    Test mode: prices are for simulated payments. No real money is charged.
                                </p>
                            )}
                            {cycles.length > 1 && (
                                <div className="mk-toggle" role="group" aria-label="Billing cycle">
                                    {cycles.map((value) => (
                                        <button key={value} type="button" aria-pressed={cycle === value} onClick={() => setCycle(value)}>
                                            {value === 'monthly' ? 'Monthly' : 'Yearly'}
                                        </button>
                                    ))}
                                </div>
                            )}
                        </div>
                    </section>

                    <section id="plans" className="mk-section mk-plans-section" aria-label="Subscription plans">
                        <div className="mk-wrap">
                            <div className="mk-plans">
                                {plans.map((plan) => {
                                    const amount = plan[`${cycle}_amount`];
                                    const enabled = signupAvailable && !!amount;
                                    const users = plan.limits.users;
                                    const included = Object.entries(plan.features)
                                        .filter(([, on]) => on)
                                        .map(([name]) => name);
                                    return (
                                        <article key={plan.id} className="mk-plan" aria-labelledby={`plan-${plan.id}`}>
                                            {/* The top of the card; it fills with brand yellow when the card pops up. */}
                                            <div className="mk-plan-top">
                                                <div className="mk-plan-head">
                                                    <h3 id={`plan-${plan.id}`}>{plan.name}</h3>
                                                    {/* Skipped when the name already says it, e.g. "5 Users". */}
                                                    {users > 0 && !new RegExp(`\\b${users}\\s*users?\\b`, 'i').test(plan.name) && (
                                                        <span className="mk-plan-badge">
                                                            <Users aria-hidden="true" />
                                                            {users} users
                                                        </span>
                                                    )}
                                                </div>
                                                <p className="mk-plan-desc">
                                                    {plan.description || 'A configurable workspace for your organization.'}
                                                </p>
                                                <div className="mk-price">
                                                    {amount ? (
                                                        <>
                                                            <strong>{money(amount)}</strong>
                                                            <span>/ {unit}</span>
                                                        </>
                                                    ) : (
                                                        <strong className="na">Not offered</strong>
                                                    )}
                                                </div>
                                                <p className="mk-price-note">
                                                    {amount && users
                                                        ? `${money(Math.round(amount / users))} per user`
                                                        : `${cycle === 'monthly' ? 'Monthly' : 'Yearly'} billing is not available for this plan`}
                                                </p>
                                            </div>
                                            {enabled ? (
                                                <CheckoutLink planId={plan.id} cycle={cycle} className="mk-btn primary block">
                                                    Choose this plan <ArrowRight aria-hidden="true" />
                                                </CheckoutLink>
                                            ) : (
                                                <button className="mk-btn block" disabled>
                                                    Not yet available
                                                </button>
                                            )}
                                            <div className="mk-plan-list">
                                                <p>Limits</p>
                                                <ul aria-label="Usage limits">
                                                    {Object.entries(plan.limits).map(([name, value]) => (
                                                        <li key={name}>
                                                            <b>{value}</b> {(limits[name] ?? name).toLowerCase()}
                                                        </li>
                                                    ))}
                                                </ul>
                                            </div>
                                            {/* Folded by default so cards stay short when many plans are listed. */}
                                            <details className="mk-plan-list mk-plan-included">
                                                <summary>
                                                    <span>
                                                        Included · {included.length} feature
                                                        {included.length === 1 ? '' : 's'}
                                                    </span>
                                                    <ChevronDown aria-hidden="true" />
                                                </summary>
                                                <ul aria-label="Included features">
                                                    {included.map((name) => (
                                                        <li key={name}>
                                                            <Check aria-hidden="true" />
                                                            {features[name] ?? name.replaceAll('-', ' ')}
                                                        </li>
                                                    ))}
                                                </ul>
                                            </details>
                                            {plan.terms && <p className="mk-plan-note">{plan.terms}</p>}
                                            <p className="mk-plan-note">
                                                {enabled
                                                    ? 'Taxes, if any, are calculated at checkout.'
                                                    : 'Checkout opens once the plan configuration is approved.'}
                                            </p>
                                        </article>
                                    );
                                })}
                                {plans.length === 0 && (
                                    <article className="mk-plan">
                                        <h3>SkyBound HQ subscription</h3>
                                        <p className="mk-plan-desc">
                                            Monthly packages for teams of every size. Prices and checkout appear here once the plans are
                                            published.
                                        </p>
                                        <button className="mk-btn block" disabled>
                                            Not yet available
                                        </button>
                                    </article>
                                )}
                            </div>
                            {!purchasable && (
                                <div className="mk-notice" role="status">
                                    <Info aria-hidden="true" />
                                    <p>
                                        <strong>
                                            {plans.length
                                                ? 'Checkout is not open for this billing cycle yet.'
                                                : 'Subscriptions cannot be purchased yet.'}
                                        </strong>{' '}
                                        It opens once the plans, prices, billing details and policies are approved.
                                        {plans.length > 0 && ' Please check back soon.'}
                                    </p>
                                </div>
                            )}
                        </div>
                    </section>

                    <Section alt labelledBy="faq-title">
                        <Faq items={faqs} intro="A few things to know before you subscribe." />
                    </Section>

                    <CtaBand
                        title="Already have an account?"
                        text="Sign in to check your subscription or continue setting up your workspace."
                        showPlans={false}
                        showLogins={false}
                        action={
                            <Link className="mk-btn primary" href="/login">
                                Subscriber login <ArrowRight aria-hidden="true" />
                            </Link>
                        }
                    />
                </main>
            </div>
        </>
    );
}
