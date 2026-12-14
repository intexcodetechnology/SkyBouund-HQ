import { Head, Link, router, useRemember } from '@inertiajs/react';
import {
    ArrowRight,
    Building2,
    ChartNoAxesCombined,
    ClipboardList,
    Database,
    Headset,
    Info,
    LayoutDashboard,
    Package,
    Phone,
    Settings2,
    UsersRound,
    type LucideIcon,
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
const featureIcons: Record<string, LucideIcon> = {
    dashboard: LayoutDashboard,
    customers: Database,
    tasks: ClipboardList,
    agents: UsersRound,
    reports: ChartNoAxesCombined,
    products: Package,
    'auto-dialing': Phone,
    'system-settings': Building2,
};
const limitIcons: Record<string, LucideIcon> = {
    users: UsersRound,
    agents: Headset,
    branches: Building2,
};
function PlanListIcon({
    name,
    usage = false,
}: {
    name: string;
    usage?: boolean;
}) {
    const Icon = (usage ? limitIcons : featureIcons)[name] ?? Settings2;
    return (
        <Icon
            className="plan-list-icon"
            strokeWidth={1.75}
            aria-hidden="true"
        />
    );
}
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
    const [cycle, setCycle] = useRemember<'monthly' | 'yearly'>(
        selectedCycle,
        'plans.billing-cycle',
    );
    const [selecting, setSelecting] = useState<string | null>(null);
    const cycleName = cycle === 'monthly' ? 'Monthly' : 'Yearly';
    const purchasable =
        signupAvailable && plans.some((p) => !!p[`${cycle}_amount`]);
    const select = (plan: Plan) => {
        if (selecting || !signupAvailable || !plan[`${cycle}_amount`]) return;
        setSelecting(plan.id);
        router.post(
            '/plans/select',
            { plan_id: plan.id, cycle },
            { onFinish: () => setSelecting(null) },
        );
    };
    return (
        <>
            <PublicNavbar
                onGetStarted={purchasable ? () => select(plans[0]) : undefined}
                preparingCheckout={selecting !== null}
            />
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
                                    ? 'One subscription package. Choose monthly or yearly billing for your organization.'
                                    : 'Explore the platform while we finalize our subscription offerings.'}
                            </p>
                            {testMode && (
                                <p className="billing-note">
                                    DEVELOPMENT / TEST ONLY — displayed amounts
                                    are for simulated payments. No real money
                                    will be charged.
                                </p>
                            )}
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
                                                disabled={selecting !== null}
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
                        <section id="plans" aria-label="Subscription plans">
                            <div className="pricing-grid">
                                {plans.map((plan, index) => {
                                    const amount = plan[`${cycle}_amount`];
                                    const enabled = signupAvailable && !!amount;
                                    return (
                                        <article
                                            className={`plan animated-card${index === 1 ? ' featured' : ''}`}
                                            key={plan.id}
                                            aria-labelledby={`plan-${plan.id}`}
                                        >
                                            <div className="tier">
                                                {testMode
                                                    ? 'TEST subscription package'
                                                    : 'SkyBound HQ plan'}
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
                                                        Subscribe Now
                                                        <ArrowRight aria-hidden="true" />
                                                    </>
                                                ) : (
                                                    'Not yet available'
                                                )}
                                            </button>
                                            <ul
                                                className="plan-features"
                                                aria-label="Included features"
                                            >
                                                {Object.entries(plan.features)
                                                    .filter(([, on]) => on)
                                                    .map(([name]) => (
                                                        <li key={name}>
                                                            <PlanListIcon
                                                                name={name}
                                                            />
                                                            {features[name] ??
                                                                name.replaceAll(
                                                                    '-',
                                                                    ' ',
                                                                )}
                                                        </li>
                                                    ))}
                                            </ul>
                                            <div className="plan-limits">
                                                <p className="plan-section-label">
                                                    Usage limits
                                                </p>
                                                <ul aria-label="Usage limits">
                                                    {Object.entries(
                                                        plan.limits,
                                                    ).map(([name, value]) => (
                                                        <li key={name}>
                                                            <PlanListIcon
                                                                name={name}
                                                                usage
                                                            />
                                                            {value}{' '}
                                                            {(
                                                                limits[name] ??
                                                                name
                                                            ).toLowerCase()}
                                                        </li>
                                                    ))}
                                                </ul>
                                            </div>
                                            {plan.terms && (
                                                <p className="plan-note">
                                                    {plan.terms}
                                                </p>
                                            )}

                                            <p className="plan-note">
                                                {enabled
                                                    ? 'Taxes, if configured, are calculated at checkout.'
                                                    : 'Checkout opens after the required configuration is approved.'}
                                            </p>
                                        </article>
                                    );
                                })}
                                {plans.length === 0 && (
                                    <article className="plan animated-card">
                                        <h3 className="plan-name">
                                            SkyBound HQ subscription
                                        </h3>
                                        <p className="description">
                                            One package with monthly or yearly
                                            billing. Pricing and checkout will
                                            appear after the Super Admin
                                            configures and approves the offer.
                                        </p>
                                        <button
                                            className="button disabled"
                                            disabled
                                        >
                                            Not yet available
                                        </button>
                                    </article>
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
                                            ? 'Yes. Choose a billing interval, complete test payment, register your account, and verify your email to activate your workspace.'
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
                </div>
            </div>
        </>
    );
}
