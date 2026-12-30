<?php

namespace App\Services\Billing;

use App\Models\Billing\Plan;
use App\Models\Billing\Subscription;
use App\Models\User;
use Illuminate\Database\Eloquent\Collection;
use Illuminate\Support\Facades\DB;

final class BillingConfiguration
{
    /** Settings used until the Super Admin saves their own. Amounts are in sen. */
    public const DEFAULTS = ['extra_agent_monthly_amount' => 12000, 'extra_agent_billing' => 'prorated_to_renewal', ...self::REGIONAL_DEFAULTS];

    /** Platform regional defaults (System Configuration > Regional settings). Workspaces start from these until they set their own. */
    public const REGIONAL_DEFAULTS = ['region_timezone' => 'Asia/Kuala_Lumpur', 'region_date_format' => 'DD/MM/YYYY', 'region_time_format' => '24', 'region_phone_country_code' => '60'];

    /** @return array{timezone: string, date_format: string, time_format: string, phone_country_code: string} */
    public function regional(): array
    {
        $saved = $this->get();

        return collect(self::REGIONAL_DEFAULTS)->mapWithKeys(fn ($default, $key) => [substr($key, 7) => (string) ($saved[$key] ?? $default)])->all();
    }

    public const FEATURES = ['dashboard', 'customers', 'tasks', 'agents', 'reports', 'products', 'auto-dialing', 'system-settings'];

    /** Every plan the Super Admin manages on the Plans page, drafts included, cheapest first. */
    public function catalogPlans(): Collection
    {
        return Plan::whereNull('archived_at')->cheapestFirst()->get();
    }

    /** Plans taken off the catalogue, kept for their history. Most recently archived first. */
    public function archivedPlans(): Collection
    {
        return Plan::whereNotNull('archived_at')->orderByDesc('archived_at')->orderBy('name')->orderBy('id')->get();
    }

    /**
     * Plans with a subscription or a registration, pending ones included. These are never deleted.
     *
     * @return list<string>
     */
    public function orderedPlanIds(): array
    {
        $db = DB::connection('billing');

        return $db->table('subscriptions')->whereNotNull('plan_id')->distinct()->pluck('plan_id')
            ->merge($db->table('pending_organisation_registrations')->whereNotNull('plan_id')->distinct()->pluck('plan_id'))
            ->unique()->values()->all();
    }

    /** The plans shown on the public Plans page: catalogue plans the Super Admin has published. */
    public function publicPlans(): Collection
    {
        return $this->catalogPlans()->filter(fn (Plan $plan) => $this->published($plan))->values();
    }

    public function isPublic(Plan $plan): bool
    {
        return $plan->archived_at === null && $this->published($plan);
    }

    /** The column defaults to published, so a plan saved without the flag (not yet re-read) counts as published. */
    private function published(Plan $plan): bool
    {
        return ($plan->published ?? true) === true;
    }

    public function purchasableFor(?User $actor, Plan $plan): bool
    {
        if ($this->isPublic($plan)) {
            return true;
        }

        return $actor && Subscription::whereIn('organisation_id', app(BillingAccess::class)->organisationIds($actor))->where('plan_id', $plan->id)->where('purchase_type', 'subscription')->whereIn('status', ['active', 'expired', 'cancelled'])->exists();
    }

    public function quotedPlan(?User $actor, Plan $plan): Plan
    {
        if (! $actor) {
            return $plan;
        }
        $copy = clone $plan;
        foreach (['monthly', 'yearly'] as $cycle) {
            $saved = Subscription::whereIn('organisation_id', app(BillingAccess::class)->organisationIds($actor))->where('plan_id', $plan->id)->where('cycle', $cycle)->where('purchase_type', 'subscription')->whereIn('status', ['active', 'expired', 'cancelled'])->orderByDesc('period_end')->first();
            if ($saved) {
                $copy->{$cycle.'_amount'} = (int) $saved->snapshot['subtotal'] + (int) $saved->extra_monthly_amount * ($cycle === 'yearly' ? 12 : 1);
                $copy->limits = app(AgentCapacity::class)->limits($saved);
                $copy->features = $saved->snapshot['features'];
            }
        }

        return $copy;
    }

    public function standardPlan(): ?Plan
    {
        $listed = $this->publicPlans();
        $selected = $listed->first(fn ($p) => $this->available($p)) ?? $listed->first();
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
        $saved = $row ? json_decode($row->configuration, true, flags: JSON_THROW_ON_ERROR) : [];

        // Extra agents cost RM 120 a month each, prorated to the renewal, unless the Super Admin sets otherwise.
        return [...self::DEFAULTS, ...array_filter($saved, fn ($value) => $value !== null)];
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
