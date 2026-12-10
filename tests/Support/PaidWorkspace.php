<?php

namespace Tests\Support;

use App\Models\Billing\Payment;
use App\Models\Billing\Plan;
use App\Models\Billing\Subscription;
use App\Models\User;
use App\Services\Billing\BillingConfiguration;

// Fixture only: never used by migrations, seeders, or production provisioning.
final class PaidWorkspace
{
    public static function create(string $org, User $user): void
    {
        $plan = Plan::firstOrCreate(['name' => 'TEST ONLY CRM fixture'], ['currency' => 'MYR', 'monthly_amount' => 100, 'features' => array_fill_keys(BillingConfiguration::FEATURES, true), 'limits' => ['users' => 100, 'agents' => 100, 'branches' => 100], 'active' => true]);
        $subscription = Subscription::create(['buyer_id' => $user->id, 'organisation_id' => $org, 'plan_id' => $plan->id, 'cycle' => 'monthly', 'status' => 'active', 'snapshot' => ['name' => $plan->name, 'currency' => 'MYR', 'subtotal' => 100, 'tax' => 0, 'total' => 100, 'features' => $plan->features, 'limits' => $plan->limits, 'payment_instructions' => 'TEST ONLY'], 'billing_details' => ['company' => 'TEST ONLY', 'email' => $user->email, 'address' => 'TEST ONLY', 'registration_number' => 'TEST ONLY'], 'activated_at' => now(), 'period_start' => now()->subDay(), 'period_end' => now()->addMonth()]);
        Payment::create(['subscription_id' => $subscription->id, 'status' => 'paid', 'amount' => 100, 'currency' => 'MYR', 'submitted_reference' => 'TEST ONLY fixture', 'verified_reference' => 'TEST-'.str()->uuid(), 'reviewer_id' => $user->id, 'verified_at' => now()]);
    }
}
