import { Editor, type Flat, type Field } from '@/components/billing-ui';
import type { Plan } from '@/pages/billing/types';
const features = [
    'dashboard',
    'customers',
    'tasks',
    'agents',
    'reports',
    'products',
    'auto-dialing',
    'system-settings',
];
export default function PlanEditor({
    plan,
    onSaved,
}: {
    plan?: Plan;
    onSaved?: () => void;
}) {
    const initial: Flat = {
        display_order: plan?.public_slot ?? null,
        name: plan?.name || '',
        description: plan?.description || '',
        terms: plan?.terms || '',
        monthly_amount: plan?.monthly_amount ?? null,
        yearly_amount: plan?.yearly_amount ?? null,
        version: plan?.version || 1,
        users: plan?.limits.users || 1,
        agents: plan?.limits.agents || 1,
        branches: plan?.limits.branches || 1,
    };
    for (const feature of features)
        initial['feature_' + feature] = plan?.features[feature] || false;
    const fields: Field[] = [
        { name: 'name', label: 'Plan name', required: true },
        { name: 'description', label: 'Description', type: 'textarea' },
        { name: 'terms', label: 'Plan terms', type: 'textarea' },
        {
            name: 'monthly_amount',
            label: 'Monthly price (MYR cents; leave empty if not offered)',
            type: 'number',
            min: 1,
        },
        {
            name: 'yearly_amount',
            label: 'Yearly price (MYR cents; leave empty if not offered)',
            type: 'number',
            min: 1,
        },
        {
            name: 'display_order',
            label: 'Display order (lower shows first; leave empty to add at the end)',
            type: 'number',
            min: 1,
        },
        ...['users', 'agents', 'branches'].map((name) => ({
            name,
            label: `Maximum ${name}`,
            type: 'number' as const,
            min: 1,
            required: true,
        })),
        ...features.map((feature) => ({
            name: 'feature_' + feature,
            label: feature,
            type: 'checkbox' as const,
        })),
    ];
    return (
        <Editor
            action={'/platform/billing/plans' + (plan ? '/' + plan.id : '')}
            initial={initial}
            fields={fields}
            onSuccess={onSaved}
            prepare={(data) => ({
                display_order: data.display_order,
                name: data.name,
                description: data.description,
                terms: data.terms,
                monthly_amount: data.monthly_amount,
                yearly_amount: data.yearly_amount,
                version: data.version,
                features: Object.fromEntries(
                    features.map((key) => [
                        key,
                        Boolean(data['feature_' + key]),
                    ]),
                ),
                limits: {
                    users: Number(data.users),
                    agents: Number(data.agents),
                    branches: Number(data.branches),
                },
            })}
            submit={plan ? 'Save plan' : 'Create plan'}
        />
    );
}
