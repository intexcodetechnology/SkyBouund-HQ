<?php

namespace Database\Seeders;

use App\Models\Billing\Invoice;
use App\Models\Billing\Payment;
use App\Models\Billing\Plan;
use App\Models\Billing\Subscription;
use App\Models\User;
use App\Services\Billing\AgentCapacity;
use App\Services\Billing\BillingAccess;
use App\Services\Billing\BillingService;
use Database\Seeders\Concerns\ProvisionsDemoAccounts;
use Illuminate\Database\Seeder;
use Illuminate\Support\Facades\DB;
use RuntimeException;

/**
 * Gives the existing local Admin a paid TEST subscription with billing history, and one user account
 * under that Admin. The Admin's own login is not changed.
 * Run explicitly: php artisan db:seed --class=SubscriberBillingSeeder. Never part of DatabaseSeeder.
 */
final class SubscriberBillingSeeder extends Seeder
{
    use ProvisionsDemoAccounts;

    public const USER = 'user1@skybound.test';

    /** Local Admin accounts, in order of preference. */
    public const ADMINS = [DemoAccountSeeder::ADMIN, 'subscriber.active@skybound.test'];

    /** Paid monthly periods to record, the last one being the current period. */
    private const PERIODS = 3;

    public function run(): void
    {
        if (! app()->environment('local', 'testing')) {
            $this->command?->warn('Skipping the test subscription outside local/testing.');

            return;
        }
        if (! Plan::whereKey(SubscriptionPlanSeeder::PACKAGES[5])->exists()) {
            $this->call(SubscriptionPlanSeeder::class);
        }
        $admin = $this->existingAdmin();
        $org = app(BillingAccess::class)->organisationIds($admin)[0];
        DB::connection('billing')->transaction(function () use ($admin, $org) {
            $this->subscription($admin, $org);
            $existing = User::on('billing')->where('email', self::USER)->first();
            $member = $existing && DB::connection('billing')->table('branch_memberships')->where('organisation_id', $org)->where('user_id', $existing->id)->exists();
            if ($existing && (! $member || ! $existing->agent_code)) {
                throw new RuntimeException(self::USER.' already belongs to a different account. No changes applied.');
            }
            if (! $member && app(AgentCapacity::class)->usage(app(BillingAccess::class)->current($org) ?? throw new RuntimeException('No active subscription.'), $admin->id)['available'] < 1) {
                throw new RuntimeException('No seat is free for '.self::USER.'. No changes applied.');
            }
            $this->agent($admin, $org, self::USER, 'User 1');
        }, 3);
        $this->command?->info('Test subscription ready for '.$admin->email.'; user account '.self::USER.' is under this Admin.');
    }

    private function existingAdmin(): User
    {
        foreach (self::ADMINS as $email) {
            $user = User::on('billing')->where('email', $email)->first();
            if ($user && ! $user->isSuperAdmin() && app(BillingAccess::class)->organisationIds($user)) {
                return $user;
            }
        }
        throw new RuntimeException('No local Admin with a workspace was found. Run DemoAccountSeeder first.');
    }

    /** Replaces an unpaid internal entitlement with simulated payments. A paid subscription is left alone. */
    private function subscription(User $admin, string $org): void
    {
        $current = app(BillingAccess::class)->current($org);
        if ($current?->entitlement_source === 'paid') {
            return;
        }
        if ($current) {
            $current->update(['status' => 'expired', 'period_end' => now()]);
            app(BillingAccess::class)->audit(null, 'internal_test.entitlement_replaced', $current->id, $org);
        }
        $plan = Plan::findOrFail(SubscriptionPlanSeeder::PACKAGES[5]);
        $company = (string) DB::connection('billing')->table('organisations')->where('id', $org)->value('name');
        $details = ['name' => $admin->name, 'company' => $company, 'email' => $admin->email, 'address' => '', 'registration_number' => ''];
        $snapshot = [...app(BillingService::class)->snapshot($plan, 'monthly'), 'terms' => $plan->terms, 'test_document' => true, 'payment_instructions' => 'TEST ONLY — no real money is transferred.'];
        $now = now()->startOfSecond();
        for ($i = self::PERIODS - 1; $i >= 0; $i--) {
            $start = $now->copy()->subMonthsNoOverflow($i);
            $end = $i ? $now->copy()->subMonthsNoOverflow($i - 1) : $now->copy()->addMonthNoOverflow();
            $order = Subscription::create(['buyer_id' => $admin->id, 'organisation_id' => $org, 'plan_id' => $plan->id, 'cycle' => 'monthly', 'status' => $i ? 'expired' : 'active',
                'payment_mode' => 'dummy', 'snapshot' => $snapshot, 'billing_details' => $details, 'period_start' => $start, 'period_end' => $end, 'activated_at' => $start]);
            $reference = 'TEST-SEED-'.strtoupper(substr(str_replace('-', '', $order->id), -16));
            $payment = Payment::create(['subscription_id' => $order->id, 'provider' => 'dummy', 'payment_method' => 'dummy_card', 'simulation_scenario' => 'paid', 'status' => 'paid', 'amount' => $snapshot['total'],
                'currency' => 'MYR', 'submitted_reference' => $reference, 'verified_reference' => $reference, 'verified_at' => $start, 'created_at' => $start]);
            Invoice::create(['number' => $reference.'-INV', 'organisation_id' => $org, 'subscription_id' => $order->id, 'payment_id' => $payment->id, 'issued_at' => $start,
                'document' => ['test_document' => true, 'billing' => $details, 'pricing' => $snapshot, 'cycle' => 'monthly', 'period_start' => $start->toIso8601String(), 'period_end' => $end->toIso8601String(),
                    'payment_reference' => $reference, 'payment_method' => 'dummy_card', 'bank_name' => null, 'paid_at' => $start->toIso8601String(), 'separate_receipt' => true]]);
        }
        app(BillingAccess::class)->audit(null, 'test_subscription.seeded', $order->id, $org, ['periods' => self::PERIODS, 'no_real_payment' => true]);
    }
}
