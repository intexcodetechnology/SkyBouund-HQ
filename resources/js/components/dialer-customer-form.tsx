import { useForm } from '@inertiajs/react';
import { ArrowRight, Save } from 'lucide-react';
import type { FormEvent, ReactNode } from 'react';
import { Button } from '@/components/ui/button';
import type { Customer } from '@/pages/shared/customers';

const CONTRACTS = [
    { months: '84', label: '7 years' },
    { months: '60', label: '5 years' },
    { months: '36', label: '3 years' },
];
const REMINDERS = [
    { months: '12', label: '12 months' },
    { months: '6', label: '6 months' },
    { months: '1', label: '1 month' },
];

function Labelled({
    id,
    label,
    error,
    children,
}: {
    id: string;
    label: string;
    error?: string;
    children: ReactNode;
}) {
    return (
        <div className="hq-dial-field">
            <label htmlFor={id}>{label}</label>
            {children}
            {error && (
                <p role="alert" className="hq-error">
                    {error}
                </p>
            )}
        </div>
    );
}

/**
 * Editable customer profile for the Auto Dialing console. Saves through the
 * normal customer update (version-checked); a reminder becomes a follow-up task.
 * Remount it (key) when the customer or their version changes.
 */
export function DialerCustomerForm({
    customer,
    outcomes,
    live,
    canProceed,
    onProceed,
}: {
    customer: Customer;
    outcomes: Record<string, string>;
    /** The customer is the one the dialer is on right now. */
    live: boolean;
    canProceed: boolean;
    onProceed: () => void;
}) {
    const installation = customer.installations[0];
    const contract = String(installation?.contract_months ?? '');
    const form = useForm({
        display_name: customer.display_name,
        phone: customer.phone,
        legacy_hp_code: customer.legacy_hp_code ?? '',
        lifecycle_status: customer.lifecycle_status,
        do_not_call: customer.do_not_call,
        version: customer.version,
        ic: '',
        action_status: customer.leads[0]?.action_status ?? 'new',
        existing_product: installation?.legacy_product_name ?? '',
        address: customer.address ?? '',
        installed_on: installation?.installed_on ?? '',
        expires_on: installation?.expires_on ?? '',
        contract_months: contract,
        remark: customer.leads[0]?.remark ?? '',
        remind_in_months: '',
    });

    function save(after?: () => void) {
        form.transform((data) => ({
            ...data,
            ic: data.ic.replace(/\D/g, ''),
            contract_months: data.contract_months || null,
            remind_in_months: data.remind_in_months
                ? Number(data.remind_in_months)
                : null,
        }));
        form.patch(`/customers/${customer.id}`, {
            preserveScroll: true,
            preserveState: true,
            onSuccess: () => after?.(),
        });
    }
    function submit(event: FormEvent) {
        event.preventDefault();
        save();
    }
    function proceed() {
        if (form.isDirty) save(onProceed);
        else onProceed();
    }

    const set = form.setData;
    const contractOptions = CONTRACTS.some((c) => c.months === contract)
        ? CONTRACTS
        : contract
          ? [...CONTRACTS, { months: contract, label: `${contract} months` }]
          : CONTRACTS;

    return (
        <form onSubmit={submit} className="hq-dial-form">
            <div className="hq-dial-current" data-live={live}>
                <div>
                    <small>{live ? 'Current call' : 'Selected customer'}</small>
                    <strong>{customer.display_name}</strong>
                    <span className="hq-mono">{customer.phone}</span>
                </div>
                <span className="hq-dial-dot" aria-hidden="true" />
            </div>
            {customer.do_not_call && (
                <span className="hq-badge hq-badge-danger">Do Not Call</span>
            )}

            <div className="hq-dial-fields-2">
                <Labelled id="dc-ic" label="Customer IC" error={form.errors.ic}>
                    <input
                        id="dc-ic"
                        inputMode="numeric"
                        autoComplete="off"
                        placeholder={customer.masked_ic || '12 digits'}
                        value={form.data.ic}
                        onChange={(e) => set('ic', e.target.value)}
                    />
                </Labelled>
                <Labelled
                    id="dc-status"
                    label="Status"
                    error={form.errors.action_status}
                >
                    <select
                        id="dc-status"
                        className="hq-dial-gold"
                        value={form.data.action_status}
                        onChange={(e) => set('action_status', e.target.value)}
                    >
                        {Object.entries(outcomes).map(([value, label]) => (
                            <option key={value} value={value}>
                                {label}
                            </option>
                        ))}
                    </select>
                </Labelled>
            </div>

            <Labelled
                id="dc-product"
                label="Existing Product Name"
                error={form.errors.existing_product}
            >
                <input
                    id="dc-product"
                    value={form.data.existing_product}
                    onChange={(e) => set('existing_product', e.target.value)}
                />
            </Labelled>

            <Labelled
                id="dc-address"
                label="Customer Address"
                error={form.errors.address}
            >
                <textarea
                    id="dc-address"
                    rows={2}
                    value={form.data.address}
                    onChange={(e) => set('address', e.target.value)}
                />
            </Labelled>

            <div className="hq-dial-fields-3">
                <Labelled
                    id="dc-installed"
                    label="Date Installed"
                    error={form.errors.installed_on}
                >
                    <input
                        id="dc-installed"
                        type="date"
                        value={form.data.installed_on}
                        onChange={(e) => set('installed_on', e.target.value)}
                    />
                </Labelled>
                <Labelled
                    id="dc-expires"
                    label="Date Expired"
                    error={form.errors.expires_on}
                >
                    <input
                        id="dc-expires"
                        type="date"
                        value={form.data.expires_on}
                        onChange={(e) => set('expires_on', e.target.value)}
                    />
                </Labelled>
                <Labelled
                    id="dc-contract"
                    label="Contract"
                    error={form.errors.contract_months}
                >
                    <select
                        id="dc-contract"
                        value={form.data.contract_months}
                        onChange={(e) => set('contract_months', e.target.value)}
                    >
                        <option value="">—</option>
                        {contractOptions.map((c) => (
                            <option key={c.months} value={c.months}>
                                {c.label}
                            </option>
                        ))}
                    </select>
                </Labelled>
            </div>

            <fieldset className="hq-dial-remind">
                <legend>Reminder &amp; Remark</legend>
                <div>
                    {REMINDERS.map((r) => (
                        <button
                            type="button"
                            key={r.months}
                            aria-pressed={
                                form.data.remind_in_months === r.months
                            }
                            onClick={() =>
                                set(
                                    'remind_in_months',
                                    form.data.remind_in_months === r.months
                                        ? ''
                                        : r.months,
                                )
                            }
                        >
                            {r.label}
                        </button>
                    ))}
                </div>
                {form.errors.remind_in_months && (
                    <p role="alert" className="hq-error">
                        {form.errors.remind_in_months}
                    </p>
                )}
            </fieldset>

            <Labelled
                id="dc-remark"
                label="Agent Remark"
                error={form.errors.remark}
            >
                <input
                    id="dc-remark"
                    placeholder="e.g. Customer waiting for bonus budget"
                    value={form.data.remark}
                    onChange={(e) => set('remark', e.target.value)}
                />
            </Labelled>

            {(form.errors.version ||
                form.errors.display_name ||
                form.errors.phone) && (
                <p role="alert" className="hq-error">
                    {form.errors.version ??
                        form.errors.display_name ??
                        form.errors.phone}
                </p>
            )}
            <div className="hq-dial-form-actions">
                <Button
                    type="submit"
                    className="hq-gold-button hq-dial-btn"
                    disabled={form.processing}
                >
                    <Save size={15} />
                    {form.processing ? 'Saving…' : 'Save Profile'}
                </Button>
                <Button
                    type="button"
                    variant="secondary"
                    className="hq-dial-btn"
                    disabled={form.processing || !canProceed}
                    onClick={proceed}
                >
                    Proceed Next Call
                    <ArrowRight size={15} />
                </Button>
            </div>
        </form>
    );
}
