import { usePage } from '@inertiajs/react';
import {
    BillingLayout,
    Editor,
    Panel,
    money,
    type Field,
} from '@/components/billing-ui';
import type { Plan, Registration, Organisation } from './types';
type Props = {
    plan: Plan;
    cycle: 'monthly' | 'yearly';
    configurationReady: boolean;
    configuration: {
        tax_mode?: string;
        tax_basis_points?: number;
        tax_label?: string;
        payment_instructions?: string;
    };
    registration: Registration | null;
    organisations: Organisation[];
};
export default function Checkout({
    plan,
    cycle,
    configurationReady,
    configuration,
    registration,
    organisations,
}: Props) {
    const { auth } = usePage<{ auth: { user: { email: string } } }>().props;
    const subtotal = plan[`${cycle}_amount`] || 0;
    const tax =
        configuration.tax_mode === 'configured'
            ? Math.floor(
                  (subtotal * (configuration.tax_basis_points || 0) + 5000) /
                      10000,
              )
            : 0;
    const org =
        !registration || registration.organisation_id
            ? organisations[0]?.id || ''
            : '';
    const fields: Field[] = [
        ...(organisations.length
            ? [
                  {
                      name: 'organisation_id',
                      label: 'Organization',
                      type: 'select' as const,
                      options: [
                          {
                              value: '',
                              label: 'New registration (if available)',
                          },
                          ...organisations.map((o) => ({
                              value: o.id,
                              label: o.name,
                          })),
                      ],
                  },
              ]
            : []),
        { name: 'company', label: 'Company billing name', required: true },
        {
            name: 'registration_number',
            label: 'Company registration number',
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
        { name: 'tax_id', label: 'Tax identification number (if applicable)' },
    ];
    return (
        <BillingLayout title="Review checkout">
            {!configurationReady && (
                <p role="status" className="billing-notice">
                    This offer is unavailable until the administrator completes
                    its configuration.
                </p>
            )}
            <div className="billing-grid">
                <Panel title="Billing details">
                    <Editor
                        action="/billing/checkout"
                        initial={{
                            plan_id: plan.id,
                            cycle,
                            organisation_id: org,
                            company:
                                registration?.company_name ||
                                organisations[0]?.name ||
                                '',
                            registration_number: '',
                            address: '',
                            email: auth.user.email,
                            tax_id: '',
                        }}
                        fields={fields}
                        disabled={!configurationReady}
                        submit="Create pending payment order"
                        prepare={(data) => ({
                            ...data,
                            organisation_id: data.organisation_id || null,
                        })}
                    />
                </Panel>
                <Panel title="Order summary">
                    <h2>{plan.name}</h2>
                    <p>
                        {cycle === 'monthly' ? 'Monthly' : 'Yearly'} billing ·
                        MYR
                    </p>
                    <ul className="billing-list">
                        <li>
                            Subtotal
                            <strong data-card-value>{money(subtotal)}</strong>
                        </li>
                        <li>
                            {configuration.tax_label || 'Tax'}
                            {configuration.tax_mode === 'none'
                                ? ' (not charged)'
                                : ''}
                            <strong>{money(tax)}</strong>
                        </li>
                        <li>
                            Total<strong>{money(subtotal + tax)}</strong>
                        </li>
                    </ul>
                    <h3>Manual payment</h3>
                    <p className="billing-pre">
                        {configuration.payment_instructions}
                    </p>
                    <p>
                        Creating this order does not confirm payment. Submit the
                        payment reference after completing your transfer. A
                        platform administrator must verify it.
                    </p>
                    <p>
                        Renewals and plan changes start after any existing
                        prepaid period ends. There is no automatic debit or
                        proration.
                    </p>
                </Panel>
            </div>
        </BillingLayout>
    );
}
