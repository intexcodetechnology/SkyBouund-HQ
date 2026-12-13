import { Head, Link, router } from '@inertiajs/react';
import {
    ArrowRight,
    Check,
    Info,
    Users,
    ChartNoAxesCombined,
    ContactRound,
} from 'lucide-react';
import { useState } from 'react';
import PublicNavbar from '@/components/public-navbar';
import { money } from '@/components/billing-ui';
import { Spinner } from '@/components/ui/spinner';
import type { Plan } from '@/pages/billing/types';
import '../../../css/pricing.css';

const features: Record<string, string> = {
    dashboard: 'Workspace dashboard',
    customers: 'Customer Database',
    tasks: 'Task Management',
    agents: 'Agent Management',
    reports: 'Reports & Analytics',
    products: 'Product Management',
    'auto-dialing': 'Calling workspace',
    'system-settings': 'Organization settings',
};
const limits: Record<string, string> = {
    users: 'Users',
    agents: 'Agents',
    branches: 'Branches',
};
const capabilities = [
    {
        Icon: ContactRound,
        title: 'Customer operations',
        description:
            'Bring customer records, calling workflows and follow-ups into one connected workspace.',
        items: [
            'Customer database tools',
            'Task and follow-up management',
            'Calling workspace',
            'Plan-based feature access',
        ],
    },
    {
        Icon: Users,
        title: 'Team coordination',
        description:
            'Keep your organization, branches and authorized team members working together.',
        items: [
            'Organization workspace',
            'Agent and team administration',
            'Branch management',
            'Configurable user and branch limits',
        ],
    },
    {
        Icon: ChartNoAxesCombined,
        title: 'Performance insights',
        description:
            'Review customer activity and organized operational reporting from one command centre.',
        items: [
            'Activity dashboards',
            'Reports and analytics',
            'Customer outcome tracking',
            'Plan-based reporting access',
        ],
    },
];
export default function Pricing({
    plans,
    signupAvailable,
}: {
    plans: Plan[];
    signupAvailable: boolean;
}) {
    const [cycle, setCycle] = useState<'monthly' | 'yearly'>('monthly');
    const [selecting, setSelecting] = useState<string | null>(null);
    const cycleName = cycle === 'monthly' ? 'Monthly' : 'Yearly';
    const purchasable =
        signupAvailable && plans.some((p) => !!p[`${cycle}_amount`]);
    const select = (plan: Plan) => {
        setSelecting(plan.id);
        router.post(
            '/plans/select',
            { plan_id: plan.id, cycle },
            { onFinish: () => setSelecting(null) },
        );
    };
    return (
        <>
            <PublicNavbar />
            <div className="sky-pricing">
                <Head title="Subscription Plans" />
                <a className="skip-link" href="#subscription-main">
                    Skip to subscription plans
                </a>
                <div className="public-container container">
                    <main id="subscription-main">
                        <section
                            className="hero"
                            aria-labelledby="subscription-title"
                        >
                            <div className="eyebrow">
                                SkyBound HQ subscriptions
                            </div>
                            <h1 id="subscription-title">
                                One command centre.
                                <br />
                                <span>A plan that grows with you.</span>
                            </h1>
                            <p className="intro">
                                Bring your calling workflows, customer
                                relationships, team tasks and reporting
                                together.{' '}
                                {plans.length
                                    ? 'Explore the published plans and choose the right fit for your organization.'
                                    : 'Explore the platform while we finalize our subscription offerings.'}
                            </p>
                            <div className="billing">
                                <div
                                    className="switch"
                                    role="group"
                                    aria-label="Billing cycle"
                                >
                                    {(['monthly', 'yearly'] as const).map(
                                        (value) => (
                                            <button
                                                key={value}
                                                type="button"
                                                aria-pressed={cycle === value}
                                                onClick={() => setCycle(value)}
                                            >
                                                {value === 'monthly'
                                                    ? 'Monthly'
                                                    : 'Yearly'}
                                            </button>
                                        ),
                                    )}
                                </div>
                                <span
                                    className="billing-note"
                                    aria-live="polite"
                                >
                                    {cycleName} billing · MYR
                                </span>
                            </div>
                        </section>
                        <nav
                            className="plan-sections"
                            aria-label="Plan sections"
                        >
                            <a href="#plans">Available plans</a>
                            <a href="#compare">Compare Plans</a>
                            <a href="#faq">FAQs</a>
                        </nav>
                        <section id="plans" aria-label="Subscription plans">
                            <div className="pricing-grid">
                                {plans.map((plan, index) => {
                                    const amount = plan[`${cycle}_amount`];
                                    const enabled = signupAvailable && !!amount;
                                    return (
                                        <article
                                            className={`plan${index === 1 ? ' featured' : ''}${enabled ? ' interactive-card' : ''}`}
                                            key={plan.id}
                                            aria-labelledby={`plan-${plan.id}`}
                                        >
                                            <div className="tier">
                                                SkyBound HQ plan
                                            </div>
                                            <h3
                                                className="plan-name"
                                                id={`plan-${plan.id}`}
                                            >
                                                {plan.name}
                                            </h3>
                                            <p className="description">
                                                {plan.description ||
                                                    'A configurable workspace for your organization.'}
                                            </p>
                                            <div className="price">
                                                <strong>
                                                    {amount
                                                        ? money(amount)
                                                        : 'Not offered'}
                                                </strong>
                                                <small>
                                                    {amount
                                                        ? `Per ${cycle === 'monthly' ? 'month' : 'year'} · MYR`
                                                        : `${cycleName} billing is not available for this plan`}
                                                </small>
                                            </div>
                                            <ul>
                                                {Object.entries(plan.features)
                                                    .filter(([, on]) => on)
                                                    .map(([name]) => (
                                                        <li key={name}>
                                                            <Check
                                                                className="tick"
                                                                aria-hidden="true"
                                                            />
                                                            {features[name] ??
                                                                name.replaceAll(
                                                                    '-',
                                                                    ' ',
                                                                )}
                                                        </li>
                                                    ))}
                                                {Object.entries(
                                                    plan.limits,
                                                ).map(([name, value]) => (
                                                    <li key={name}>
                                                        <Check
                                                            className="tick"
                                                            aria-hidden="true"
                                                        />
                                                        {value}{' '}
                                                        {(
                                                            limits[name] ?? name
                                                        ).toLowerCase()}
                                                    </li>
                                                ))}
                                            </ul>
                                            <button
                                                className={`button ${enabled ? 'cyan' : 'disabled'}`}
                                                type="button"
                                                disabled={
                                                    !enabled ||
                                                    selecting !== null
                                                }
                                                aria-busy={
                                                    selecting === plan.id
                                                }
                                                onClick={() => select(plan)}
                                            >
                                                {selecting === plan.id ? (
                                                    <>
                                                        <Spinner />
                                                        Continuing…
                                                    </>
                                                ) : enabled ? (
                                                    <>
                                                        Select plan
                                                        <ArrowRight aria-hidden="true" />
                                                    </>
                                                ) : (
                                                    'Not yet available'
                                                )}
                                            </button>
                                            <p className="plan-note">
                                                {enabled
                                                    ? 'Taxes, if configured, are calculated at checkout.'
                                                    : 'Checkout opens after the required configuration is approved.'}
                                            </p>
                                        </article>
                                    );
                                })}
                                {plans.length === 0 &&
                                    capabilities.map(
                                        ({
                                            Icon,
                                            title,
                                            description,
                                            items,
                                        }) => (
                                            <article
                                                className="plan"
                                                key={title}
                                            >
                                                <div className="tier">
                                                    Platform capability
                                                </div>
                                                <h3 className="plan-name">
                                                    {title}
                                                </h3>
                                                <p className="description">
                                                    {description}
                                                </p>
                                                <div className="price">
                                                    <strong>
                                                        Plans coming soon
                                                    </strong>
                                                    <small>
                                                        {cycleName} prices and
                                                        plan limits have not
                                                        been published
                                                    </small>
                                                </div>
                                                <ul>
                                                    {items.map((item) => (
                                                        <li key={item}>
                                                            <Check
                                                                className="tick"
                                                                aria-hidden="true"
                                                            />
                                                            {item}
                                                        </li>
                                                    ))}
                                                </ul>
                                                <button
                                                    className="button disabled"
                                                    disabled
                                                    type="button"
                                                >
                                                    Not yet available
                                                </button>
                                                <p className="plan-note">
                                                    <Icon
                                                        size={13}
                                                        aria-hidden="true"
                                                        className="inline"
                                                    />{' '}
                                                    Capability preview · not a
                                                    subscription offer
                                                </p>
                                            </article>
                                        ),
                                    )}
                            </div>
                            {!purchasable && (
                                <div className="notice" role="status">
                                    <Info
                                        className="notice-icon"
                                        aria-hidden="true"
                                    />
                                    <span>
                                        <strong>
                                            {plans.length
                                                ? 'Checkout is not available for this billing cycle yet.'
                                                : 'Subscriptions are not available for purchase yet.'}
                                        </strong>{' '}
                                        Approved plans, prices, billing
                                        configuration and published policies are
                                        required before checkout can open.{' '}
                                        {plans.length === 0
                                            ? 'The cards above describe platform capabilities, not subscription tiers.'
                                            : 'Select another available cycle or check back after configuration is complete.'}
                                    </span>
                                </div>
                            )}
                        </section>
                        <section
                            className="section"
                            id="compare"
                            aria-labelledby="compare-title"
                        >
                            <h2 className="section-title" id="compare-title">
                                Compare Plans
                            </h2>
                            <p className="section-sub">
                                Explore key platform capabilities. Actual
                                feature access depends on the published
                                subscription plan.
                            </p>
                            <div className="compare">
                                <table>
                                    <caption>
                                        {plans.length
                                            ? 'Published plan features and limits'
                                            : 'Plan entitlements will appear here after approved plans are published.'}
                                    </caption>
                                    <thead>
                                        <tr>
                                            <th scope="col">
                                                Platform capability
                                            </th>
                                            {plans.length ? (
                                                plans.map((plan) => (
                                                    <th
                                                        scope="col"
                                                        key={plan.id}
                                                    >
                                                        {plan.name}
                                                    </th>
                                                ))
                                            ) : (
                                                <th scope="col">
                                                    Plan availability
                                                </th>
                                            )}
                                        </tr>
                                    </thead>
                                    <tbody>
                                        {plans.length > 0 &&
                                            (
                                                ['monthly', 'yearly'] as const
                                            ).map((billingCycle) => (
                                                <tr key={billingCycle}>
                                                    <th scope="row">
                                                        {billingCycle ===
                                                        'monthly'
                                                            ? 'Monthly price (MYR)'
                                                            : 'Yearly price (MYR)'}
                                                    </th>
                                                    {plans.map((plan) => (
                                                        <td key={plan.id}>
                                                            {plan[
                                                                `${billingCycle}_amount`
                                                            ]
                                                                ? money(
                                                                      plan[
                                                                          `${billingCycle}_amount`
                                                                      ]!,
                                                                  )
                                                                : 'Not offered'}
                                                        </td>
                                                    ))}
                                                </tr>
                                            ))}
                                        {Object.entries(features).map(
                                            ([key, label]) => (
                                                <tr key={key}>
                                                    <th scope="row">{label}</th>
                                                    {plans.length ? (
                                                        plans.map((plan) => (
                                                            <td
                                                                className={
                                                                    plan
                                                                        .features[
                                                                        key
                                                                    ]
                                                                        ? 'available'
                                                                        : undefined
                                                                }
                                                                key={plan.id}
                                                            >
                                                                {plan.features[
                                                                    key
                                                                ]
                                                                    ? 'Included'
                                                                    : 'Not included'}
                                                            </td>
                                                        ))
                                                    ) : (
                                                        <td>
                                                            Configured per
                                                            published plan
                                                        </td>
                                                    )}
                                                </tr>
                                            ),
                                        )}
                                        {Object.entries(limits).map(
                                            ([key, label]) => (
                                                <tr key={key}>
                                                    <th scope="row">{label}</th>
                                                    {plans.length ? (
                                                        plans.map((plan) => (
                                                            <td key={plan.id}>
                                                                {
                                                                    plan.limits[
                                                                        key
                                                                    ]
                                                                }
                                                            </td>
                                                        ))
                                                    ) : (
                                                        <td>
                                                            To be configured
                                                        </td>
                                                    )}
                                                </tr>
                                            ),
                                        )}
                                    </tbody>
                                </table>
                            </div>
                            <p className="muted-hint">
                                {plans.length
                                    ? 'Review the selected billing cycle and checkout details before confirming your subscription.'
                                    : 'No plan names, prices or entitlements are being offered before approval.'}
                            </p>
                        </section>
                        <section
                            className="section"
                            id="faq"
                            aria-labelledby="faq-title"
                        >
                            <h2 className="section-title" id="faq-title">
                                Frequently asked questions
                            </h2>
                            <p className="section-sub">
                                A few things to know before getting started.
                            </p>
                            <div className="faq">
                                <details>
                                    <summary>
                                        Can I subscribe right now?
                                    </summary>
                                    <p>
                                        {purchasable
                                            ? 'Yes. Select an available plan and billing cycle to continue through registration, verification and checkout.'
                                            : 'Checkout opens only after approved subscription plans, billing details and legal policies are configured. Unavailable offers cannot be purchased.'}
                                    </p>
                                </details>
                                <details>
                                    <summary>
                                        Will there be monthly and yearly
                                        billing?
                                    </summary>
                                    <p>
                                        SkyBound HQ supports both cycles. Each
                                        published plan shows the cycles and
                                        prices configured by the platform
                                        administrator.
                                    </p>
                                </details>
                                <details>
                                    <summary>
                                        Can I access the dashboard before
                                        payment?
                                    </summary>
                                    <p>
                                        Under the pay-first model, paid
                                        dashboard access begins once payment has
                                        been verified, the subscription is
                                        activated, and workspace setup is
                                        complete.
                                    </p>
                                </details>
                                <details>
                                    <summary>
                                        Can I log in without an active
                                        subscription?
                                    </summary>
                                    <p>
                                        Yes. Registered customers can log in to
                                        resolve verification, subscription or
                                        payment issues. Paid workspace features
                                        remain restricted until access is
                                        activated.
                                    </p>
                                </details>
                            </div>
                        </section>
                        <section className="cta">
                            <div>
                                <h2>Already have an account?</h2>
                                <p>
                                    Sign in to review your subscription status
                                    or continue your SkyBound HQ setup.
                                </p>
                            </div>
                            <Link className="button cyan" href="/login">
                                Go to Subscriber Login
                                <ArrowRight aria-hidden="true" />
                            </Link>
                        </section>
                    </main>
                    <footer className="footer">
                        <span>
                            © {new Date().getFullYear()} SkyBound HQ. All rights
                            reserved.
                        </span>
                        <span>
                            <Link href="/legal/terms">Terms</Link>
                            <Link href="/legal/privacy">Privacy</Link>
                            <Link href="/login">Subscriber Login</Link>
                        </span>
                    </footer>
                </div>
            </div>
        </>
    );
}
