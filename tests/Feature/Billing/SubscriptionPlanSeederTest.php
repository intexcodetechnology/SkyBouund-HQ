<?php

use App\Models\Billing\Invoice;
use App\Models\Billing\Payment;
use App\Models\Billing\Plan;
use App\Models\Billing\Subscription;
use App\Models\User;
use App\Services\Billing\BillingConfiguration;
use Database\Seeders\DatabaseSeeder;
use Database\Seeders\SubscriptionPlanSeeder;
use Illuminate\Foundation\Testing\DatabaseMigrations;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;

uses(DatabaseMigrations::class);

beforeEach(function () {
    $this->withoutVite();
    config(['billing.dummy_enabled' => true]);
});

it('seeds the three complete packages through the team entry point and is idempotent', function () {
    $this->seed(DatabaseSeeder::class);
    $first = Plan::orderBy('public_slot')->get()->map->getAttributes()->all();
    $this->seed(DatabaseSeeder::class);
    expect(Plan::orderBy('public_slot')->get()->map->getAttributes()->all())->toEqual($first);
    expect(Plan::count())->toBe(3);
    foreach (app(BillingConfiguration::class)->publicPlans() as $index => $plan) {
        $users = [5, 10, 15][$index];
        expect($plan->id)->toBe(SubscriptionPlanSeeder::PACKAGES[$users])
            ->and($plan->name)->toBe('SkyBound HQ — '.$users.' Users')
            ->and($plan->monthly_amount)->toBe($users * 12000)
            ->and($plan->yearly_amount)->toBeNull()
            ->and($plan->currency)->toBe('MYR')
            ->and($plan->active)->toBeTrue()
            ->and($plan->limits)->toEqual(['users' => $users, 'agents' => $users - 1, 'branches' => 2])
            ->and($plan->features)->toEqual(array_fill_keys(BillingConfiguration::FEATURES, true))
            ->and($plan->terms)->toContain('TEST ONLY');
    }
    $this->assertDatabaseCount('users', 0);
    $this->assertDatabaseCount('subscriptions', 0);
    $this->assertDatabaseCount('payment_transactions', 0);
    $this->assertDatabaseCount('invoices', 0);
});

it('reuses existing package identities and preserves historical orders and documents', function () {
    $user = User::factory()->create();
    $org = (string) Str::uuid();
    DB::table('organisations')->insert(['id' => $org, 'name' => 'TEST preservation workspace']);
    $legacy = Plan::create(['name' => 'Historical offer', 'monthly_amount' => 1234, 'public_slot' => 1, 'active' => true, 'features' => array_fill_keys(BillingConfiguration::FEATURES, true), 'limits' => ['users' => 2, 'agents' => 1, 'branches' => 1]]);
    $existing = Plan::create(['name' => 'SkyBound HQ — 10 Users', 'monthly_amount' => 1000, 'public_slot' => 2, 'active' => true, 'features' => [], 'limits' => ['users' => 10, 'agents' => 9, 'branches' => 1]]);
    $subscription = Subscription::create(['buyer_id' => $user->id, 'organisation_id' => $org, 'plan_id' => $legacy->id, 'cycle' => 'monthly', 'status' => 'active', 'payment_mode' => 'dummy', 'snapshot' => ['name' => 'Historical offer', 'subtotal' => 1234, 'limits' => $legacy->limits], 'billing_details' => ['company' => 'TEST only']]);
    $payment = Payment::create(['subscription_id' => $subscription->id, 'provider' => 'dummy', 'status' => 'paid', 'amount' => 1234, 'currency' => 'MYR', 'submitted_reference' => 'TEST seeder preservation']);
    $invoice = Invoice::create(['number' => 'TEST-SEED-1', 'organisation_id' => $org, 'subscription_id' => $subscription->id, 'payment_id' => $payment->id, 'document' => ['test_document' => true, 'total' => 1234], 'issued_at' => now()]);
    $before = [$user->fresh()->getAttributes(), $subscription->fresh()->getAttributes(), $payment->fresh()->getAttributes(), $invoice->fresh()->getAttributes()];
    $this->seed(SubscriptionPlanSeeder::class);
    $this->seed(SubscriptionPlanSeeder::class);
    expect([$user->fresh()->getAttributes(), $subscription->fresh()->getAttributes(), $payment->fresh()->getAttributes(), $invoice->fresh()->getAttributes()])->toEqual($before);
    expect($legacy->fresh()->public_slot)->toBeNull()
        ->and($legacy->fresh()->monthly_amount)->toBe(1234)
        ->and(Plan::where('public_slot', 2)->sole()->id)->toBe($existing->id)
        ->and(Plan::where('public_slot', 2)->sole()->monthly_amount)->toBe(120000)
        ->and(Plan::count())->toBe(4);
});

it('shows test packages before billing setup without bypassing checkout readiness', function () {
    $this->seed(SubscriptionPlanSeeder::class);
    $this->get('/plans')->assertOk()->assertInertia(fn ($page) => $page
        ->component('public/pricing')->has('plans', 3)
        ->where('testMode', true)->where('signupAvailable', false)
        ->where('plans.0.monthly_amount', 60000)->where('plans.2.limits.branches', 2));
    $this->get('/checkout/start?plan_id='.SubscriptionPlanSeeder::PACKAGES[5].'&cycle=monthly')
        ->assertRedirect()->assertSessionHasErrors('checkout');
    $this->assertDatabaseCount('subscriptions', 0);
});

it('uses persisted packages in checkout and Super Admin plan management', function () {
    $this->seed(SubscriptionPlanSeeder::class);
    DB::table('billing_settings')->insert(['id' => 1, 'configuration' => json_encode(['issuer_name' => 'TEST issuer', 'issuer_address' => 'TEST address', 'issuer_registration' => 'TEST only', 'invoice_prefix' => 'TEST', 'payment_instructions' => 'TEST only', 'tax_mode' => 'none', 'terms_content' => 'TEST terms', 'privacy_content' => 'TEST privacy', 'policies_approved' => true, 'policy_version' => 'test']), 'next_invoice_number' => 1]);
    foreach (app(BillingConfiguration::class)->publicPlans() as $plan) {
        $this->get('/checkout/start?plan_id='.$plan->id.'&cycle=monthly')->assertRedirect('/checkout');
        $this->get('/checkout')->assertOk()->assertInertia(fn ($page) => $page
            ->component('public/subscribe')->where('plan.id', $plan->id)
            ->where('plan.monthly_amount', $plan->monthly_amount)
            ->where('plan.limits', $plan->limits)->where('plan.features', $plan->features));
    }
    $owner = User::factory()->create(['platform_role' => 'super_admin']);
    $this->actingAs($owner)->withSession(['auth.password_confirmed_at' => time()])
        ->get('/platform/plans')->assertOk()->assertInertia(fn ($page) => $page
        ->has('plans', 3)->where('plans.1.monthly_amount', 120000));
});

it('never seeds test offers automatically in production', function () {
    $this->app->instance('env', 'production');
    try {
        (new SubscriptionPlanSeeder)->run();
        expect(Plan::count())->toBe(0);
    } finally {
        $this->app->instance('env', 'testing');
    }
});
