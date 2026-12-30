export type Plan = {
    terms?: string;
    id: string;
    name: string;
    description?: string;
    monthly_amount: number | null;
    yearly_amount: number | null;
    active: boolean;
    /** Shown on the public Plans page. */
    published?: boolean;
    /** Set when the plan was taken off the catalogue. */
    archived_at?: string | null;
    version: number;
    features: Record<string, boolean>;
    limits: Record<string, number>;
};
export type Pricing = {
    terms?: string | null;
    name: string;
    currency: string;
    subtotal: number;
    tax: number;
    total: number;
    tax_label?: string;
    features: Record<string, boolean>;
    limits: Record<string, number>;
    payment_instructions: string;
};
export type Order = {
    /** 'subscription' for a plan, 'extra_users' for extra agents bought from Agent Management. */
    purchase_type?: string;
    payment_mode?: 'dummy' | 'live';
    entitlement_source: 'paid' | 'internal_test';
    id: string;
    organisation_id: string | null;
    status: string;
    cycle: string;
    snapshot: Pricing;
    billing_details: {
        name?: string;
        company: string;
        email: string;
        address: string;
        registration_number: string;
        tax_id?: string;
    };
    period_start: string | null;
    period_end: string | null;
    cancel_at_period_end: boolean;
};
export type Organisation = {
    id: string;
    name: string;
    workspace_status: string;
};
export type Payment = {
    payment_method?: 'dummy_card' | 'dummy_fpx' | null;
    bank_name?: string | null;
    simulation_scenario?: string | null;
    invoice?: { id: string; number: string } | null;
    provider?: string;
    verified_reference?: string | null;
    verified_at?: string | null;
    subscription?: Pick<Order, 'billing_details' | 'snapshot' | 'cycle'>;
    id: string;
    subscription_id: string;
    status: string;
    amount: number;
    currency?: string;
    submitted_reference: string;
    review_note?: string;
    created_at: string;
};
export type Invoice = {
    id: string;
    number: string;
    organisation_id: string;
    issued_at: string;
};
export type Registration = {
    id: string;
    company_name: string;
    organisation_id?: string | null;
};
