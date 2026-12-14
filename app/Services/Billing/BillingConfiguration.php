<?php

namespace App\Services\Billing;

use App\Models\Billing\Plan;
use Illuminate\Support\Facades\DB;

final class BillingConfiguration
{
    public const FEATURES = ['dashboard', 'customers', 'tasks', 'agents', 'reports', 'products', 'auto-dialing', 'system-settings'];

    public function standardPlan(): ?Plan
    {
        $selected = Plan::where('public_slot', 1)->first();
        if ($selected) {
            return $selected;
        }
        $candidates = Plan::where('active', true)->get()->filter(fn ($p) => $this->available($p));

        return $candidates->count() === 1 ? $candidates->first() : null;
    }

    public function dummyEnabled(): bool
    {
        return config('billing.dummy_enabled') === true
            && (app()->environment('local') || (app()->environment('testing') && app()->runningUnitTests()));
    }

    /** @return array<string, mixed> */
    public function get(): array
    {
        $row = DB::connection('billing')->table('billing_settings')->where('id', 1)->first();

        return $row ? json_decode($row->configuration, true, flags: JSON_THROW_ON_ERROR) : [];
    }

    public function ready(): bool
    {
        $c = $this->get();
        foreach (['issuer_name', 'issuer_address', 'issuer_registration', 'invoice_prefix', 'payment_instructions', 'terms_content', 'privacy_content', 'policy_version'] as $key) {
            if (! is_string($c[$key] ?? null) || ! trim($c[$key])) {
                return false;
            }
        }

        return ($c['policies_approved'] ?? false) === true
            && in_array($c['tax_mode'] ?? null, ['none', 'configured'], true)
            && ($c['tax_mode'] !== 'configured' || (isset($c['tax_basis_points']) && ! empty($c['tax_label']) && ! empty($c['issuer_tax_id'])));
    }

    public function available(Plan $plan, ?string $cycle = null): bool
    {
        $limits = $plan->limits;

        return $plan->active && $plan->currency === 'MYR' && trim($plan->name) !== ''
            && ($plan->features['dashboard'] ?? false)
            && collect(['users', 'agents', 'branches'])->every(fn ($key) => isset($limits[$key]) && $limits[$key] >= 1)
            && ($cycle ? in_array($cycle, ['monthly', 'yearly'], true) && $plan->{$cycle.'_amount'} > 0 : ($plan->monthly_amount > 0 || $plan->yearly_amount > 0));
    }
}
