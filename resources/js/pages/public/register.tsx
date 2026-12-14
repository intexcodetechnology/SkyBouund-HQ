import {
    BillingLayout,
    Editor,
    Panel,
    money,
    type Field,
} from '@/components/billing-ui';
import type { Plan } from '@/pages/billing/types';
export default function Register({
    plan,
    cycle,
    policyVersion,
    phoneRequired,
}: {
    plan: Plan;
    cycle: 'monthly' | 'yearly';
    policyVersion: string;
    phoneRequired: boolean;
}) {
    const fields: Field[] = [
        { name: 'name', label: 'Full Name', required: true },
        { name: 'email', label: 'Work Email', type: 'email', required: true },
        { name: 'company_name', label: 'Company Name', required: true },
        { name: 'phone', label: 'Phone Number', required: phoneRequired },
        {
            name: 'password',
            label: 'Password (12+ characters, mixed case, number and symbol)',
            type: 'password',
            required: true,
        },
        {
            name: 'password_confirmation',
            label: 'Confirm Password',
            type: 'password',
            required: true,
        },
        {
            name: 'terms',
            label: 'I accept the published Terms & Conditions and Privacy Policy.',
            type: 'checkbox',
        },
    ];
    return (
        <BillingLayout title="Create your account">
            <div className="billing-grid">
                <Panel title="Company registration">
                    <Editor
                        action="/register"
                        initial={{
                            name: '',
                            email: '',
                            company_name: '',
                            phone: '',
                            password: '',
                            password_confirmation: '',
                            terms: false,
                            policy_version: policyVersion,
                        }}
                        fields={fields}
                        submit="Register & verify email"
                    />
                    <p>
                        <a
                            href="/terms"
                            target="_blank"
                            rel="noopener noreferrer"
                        >
                            Read Terms & Conditions
                        </a>{' '}
                        ·{' '}
                        <a
                            href="/privacy"
                            target="_blank"
                            rel="noopener noreferrer"
                        >
                            Read Privacy Policy
                        </a>
                    </p>
                </Panel>
                <Panel title={plan.name}>
                    <h2>
                        {money(plan[`${cycle}_amount`] || 0)} / {cycle}
                    </h2>
                    <p>
                        Verify your email, review checkout and submit your
                        payment reference. Your workspace is activated only
                        after a platform administrator verifies payment.
                    </p>
                </Panel>
            </div>
        </BillingLayout>
    );
}
