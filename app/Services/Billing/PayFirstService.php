<?php

namespace App\Services\Billing;

use App\Models\Billing\Invoice;
use App\Models\Billing\Payment;
use App\Models\Billing\Plan;
use App\Models\Billing\Registration;
use App\Models\Billing\Subscription;
use App\Models\User;
use Illuminate\Support\Carbon;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;

final class PayFirstService
{
    public ?string $issuedToken = null;

    public function enabled(): void
    {
        abort_unless(app(BillingConfiguration::class)->dummyEnabled(), 404);
    }

    public function create(Plan $plan, string $cycle, array $details, ?User $user = null): Subscription
    {
        $this->enabled();

        return DB::connection('billing')->transaction(function () use ($plan, $cycle, $details, $user) {
            $config = app(BillingConfiguration::class);
            $plan = Plan::whereKey($plan->id)->lockForUpdate()->firstOrFail();
            $plan = $config->quotedPlan($user, $plan);
            abort_unless($config->ready() && $config->purchasableFor($user, $plan) && $config->available($plan, $cycle), 422, 'The selected offer is unavailable.');
            abort_if($user?->isSuperAdmin(), 403);
            $org = $user ? (app(BillingAccess::class)->organisationIds($user)[0] ?? null) : null;
            $registration = $user ? Registration::where('user_id', $user->id)->whereNull('organisation_id')->first() : null;
            if ($user) {
                abort_unless(($org || $registration) && $user->hasVerifiedEmail() && $user->account_status === 'active', 403, 'An existing verified workspace owner is required for renewal.');
            }
            if ($org) {
                $workspace = DB::connection('billing')->table('organisations')->where('id', $org)->lockForUpdate()->firstOrFail();
                abort_if($workspace->workspace_status === 'suspended', 403);
                $current = app(BillingAccess::class)->current($org);
                app(BillingService::class)->assertCapacity($org, $current && $current->plan_id === $plan->id ? app(AgentCapacity::class)->renewal($current)['limits'] : $plan->limits);
                $pending = Subscription::where('organisation_id', $org)->where('status', 'pending_payment')->where('payment_mode', 'dummy')->where('plan_id', $plan->id)->where('cycle', $cycle)->first();
                if ($pending && $pending->checkout_expires_at?->isFuture()) {
                    return $pending;
                }
            }
            $c = $config->get();
            $subtotal = (int) $plan->{$cycle.'_amount'};
            $renewing = $org ? Subscription::where('organisation_id', $org)->where('plan_id', $plan->id)->where('purchase_type', 'subscription')->whereIn('status', ['active', 'expired', 'cancelled'])->orderByDesc('period_end')->first() : null;
            $renewalSnapshot = null;
            if ($renewing && $renewing->plan_id === $plan->id && $renewing->cycle === $cycle) {
                $renewal = app(AgentCapacity::class)->renewal($renewing);
                $subtotal = $renewal['subtotal'];
                $renewalSnapshot = [...$renewing->snapshot, 'limits' => $renewal['limits'], 'extra_seats' => $renewal['extra_seats']];
            }
            $tax = ($c['tax_mode'] ?? 'none') === 'configured' ? intdiv($subtotal * (int) $c['tax_basis_points'] + 5000, 10000) : 0;
            $order = Subscription::create([
                'buyer_id' => $user?->id, 'organisation_id' => $org, 'registration_id' => $registration?->id, 'plan_id' => $plan->id,
                'cycle' => $cycle, 'status' => 'pending_payment', 'payment_mode' => 'dummy',
                'checkout_expires_at' => now()->addHours(2),
                'billing_details' => [...$details, 'address' => '', 'registration_number' => ''],
                'snapshot' => ['name' => $plan->name, 'currency' => 'MYR', 'subtotal' => $subtotal, 'tax' => $tax, 'total' => $subtotal + $tax,
                    'features' => $renewalSnapshot['features'] ?? $plan->features, 'limits' => $renewalSnapshot['limits'] ?? $plan->limits, 'terms' => $renewalSnapshot['terms'] ?? $plan->terms,
                    // Extra seats already priced into this renewal, so the Admin can still give them up later.
                    'extra_seats' => $renewalSnapshot['extra_seats'] ?? ['quantity' => 0, 'monthly_amount' => 0],
                    'tax_mode' => $c['tax_mode'], 'tax_basis_points' => $c['tax_basis_points'] ?? 0, 'tax_label' => $c['tax_label'] ?? null,
                    'issuer' => array_intersect_key($c, array_flip(['issuer_name', 'issuer_address', 'issuer_registration', 'issuer_tax_id'])),
                    'payment_instructions' => 'TEST ONLY — no real money is transferred.', 'test_document' => true,
                    'invoice_billing' => app(SubscriberBilling::class)->invoiceBilling($org, [...$details, 'address' => '', 'registration_number' => ''])],
            ]);
            app(BillingAccess::class)->audit($user?->id, 'dummy.checkout_created', $order->id, $org);

            return $order;
        }, 3);
    }

    public function attempt(Subscription $order, ?string $bank, string $method = 'dummy_fpx'): Payment
    {
        $this->enabled();

        return DB::connection('billing')->transaction(function () use ($order, $bank, $method) {
            $order = Subscription::whereKey($order->id)->lockForUpdate()->firstOrFail();
            abort_unless($order->payment_mode === 'dummy' && $order->status === 'pending_payment' && $order->checkout_expires_at?->isFuture(), 409, 'This checkout is no longer awaiting payment.');
            $pending = Payment::where('subscription_id', $order->id)->where('status', 'pending')->first();
            if ($pending) {
                abort_unless(($pending->payment_method ?? 'dummy_fpx') === $method && ($method !== 'dummy_fpx' || ($pending->bank_name ?? $pending->review_note) === $bank), 409, 'Cancel the pending attempt before changing payment method.');

                return $pending;
            }
            $payment = app(PaymentProvider::class)->createCheckout($order, $method, $bank);
            app(BillingAccess::class)->audit($order->buyer_id, 'dummy.payment_attempt_created', $payment->id, $order->organisation_id, ['method' => $method, 'bank' => $payment->bank_name]);

            return $payment;
        }, 3);
    }

    public function settle(Subscription $order, string $paymentId, string $outcome): Subscription
    {
        $this->enabled();

        return DB::connection('billing')->transaction(function () use ($order, $paymentId, $outcome) {
            $order = Subscription::whereKey($order->id)->lockForUpdate()->firstOrFail();
            $payment = Payment::whereKey($paymentId)->where('subscription_id', $order->id)->lockForUpdate()->firstOrFail();
            abort_unless($order->payment_mode === 'dummy' && $payment->provider === 'dummy', 404);
            if ($payment->status === 'paid') {
                return $order;
            }
            abort_unless($order->status === 'pending_payment' && $payment->status === 'pending' && $order->checkout_expires_at?->isFuture(), 409);
            $event = app(PaymentProvider::class)->verifyPaymentEvent($order, $payment, $outcome);
            $outcome = $event->status;
            if ($outcome !== 'paid') {
                $payment->update(['status' => $outcome, 'simulation_scenario' => $event->scenario]);
                app(BillingAccess::class)->audit($order->buyer_id, 'dummy.payment_'.$outcome, $payment->id, $order->organisation_id, ['method' => $payment->payment_method, 'scenario' => $event->scenario]);
                if ($outcome === 'failed') {
                    app(BillingService::class)->email('failed:'.$payment->id, $order->billing_details['email'], 'Test payment failed', ['message' => 'No payment was taken. Return to your checkout to retry.']);
                }

                return $order;
            }
            $payment->update(['status' => 'paid', 'simulation_scenario' => $event->scenario, 'verified_reference' => $event->reference, 'verified_at' => now()]);
            $order->update(['status' => $order->buyer_id ? 'pending_verification' : 'pending_registration']);
            $invoice = Invoice::create(['number' => 'TEST-'.strtoupper(Str::random(20)), 'organisation_id' => $order->organisation_id,
                'subscription_id' => $order->id, 'payment_id' => $payment->id, 'issued_at' => now(),
                'document' => ['test_document' => true, 'billing' => $order->snapshot['invoice_billing'] ?? $order->billing_details, 'pricing' => $order->snapshot,
                    'cycle' => $order->cycle, 'period_start' => '', 'period_end' => '', 'payment_reference' => $payment->verified_reference,
                    'payment_method' => $payment->payment_method, 'bank_name' => $payment->bank_name,
                    'paid_at' => $payment->verified_at->toIso8601String(), 'separate_receipt' => true]]);
            app(BillingService::class)->email('receipt:'.$payment->id, $order->billing_details['email'], 'TEST payment confirmation', ['message' => 'TEST DOCUMENT — NOT VALID FOR PAYMENT OR TAX PURPOSES. Simulated payment verified. Your test invoice and separate payment receipt are available from the checkout confirmation.', 'invoice_id' => $invoice->id]);
            app(SubscriberBilling::class)->queueReceipt($order, $invoice);
            if (! $order->buyer_id) {
                $this->invite($order);
            } else {
                $this->activate($order);
            }
            app(BillingAccess::class)->audit($order->buyer_id, 'dummy.payment_verified', $payment->id, $order->organisation_id, ['invoice_id' => $invoice->id, 'method' => $payment->payment_method, 'bank' => $payment->bank_name]);

            return $order->fresh();
        }, 3);
    }

    public function invite(Subscription $order): string
    {
        abort_unless($order->status === 'pending_registration' && ! $order->buyer_id, 409);
        $token = Str::random(64);
        $this->issuedToken = $token;
        $order->update(['onboarding_token_hash' => hash('sha256', $token), 'onboarding_expires_at' => now()->addHours(48)]);
        $url = url('/onboarding/'.$order->id.'/'.$token);
        app(BillingService::class)->email('invite:'.$order->id.':'.hash('sha256', $token), $order->billing_details['email'], 'Complete your SkyBound HQ registration', ['message' => 'Your test payment is verified. This private registration link expires in 48 hours.', 'action_url' => $url, 'action_label' => 'Complete registration']);

        return $token;
    }

    public function tokenOrder(string $id, string $token): Subscription
    {
        $this->enabled();
        $order = Subscription::findOrFail($id);
        abort_unless($order->payment_mode === 'dummy' && $order->status === 'pending_registration' && ! $order->buyer_id
            && $order->onboarding_expires_at?->isFuture() && hash_equals($order->onboarding_token_hash ?? '', hash('sha256', $token)), 404);
        abort_unless(Payment::where('subscription_id', $id)->where('provider', 'dummy')->where('status', 'paid')->exists(), 404);

        return $order;
    }

    public function activate(Subscription $order): void
    {
        DB::connection('billing')->transaction(function () use ($order) {
            $order = Subscription::whereKey($order->id)->lockForUpdate()->firstOrFail();
            if ($order->status === 'active') {
                return;
            }
            if ($order->status === 'completed') {
                return;
            }
            if ($order->payment_mode !== 'dummy' || $order->status !== 'pending_verification') {
                return;
            }
            $this->enabled();
            $user = User::on('billing')->whereKey($order->buyer_id)->lockForUpdate()->firstOrFail();
            if (! $user->hasVerifiedEmail() || $user->account_status !== 'active' || $user->isSuperAdmin()) {
                return;
            }
            abort_unless(Payment::where('subscription_id', $order->id)->where('status', 'paid')->where('provider', 'dummy')->exists(), 409);
            if ($order->purchase_type === 'extra_users') {
                app(AgentCapacity::class)->apply($order);

                return;
            }
            $db = DB::connection('billing');
            $org = $order->organisation_id;
            if (! $org) {
                $registration = Registration::whereKey($order->registration_id)->lockForUpdate()->firstOrFail();
                abort_if($registration->organisation_id !== null, 409);
                $org = (string) Str::uuid();
                $branch = (string) Str::uuid();
                $db->table('organisations')->insert(['id' => $org, 'name' => $registration->company_name, 'workspace_status' => 'ready', 'created_at' => now(), 'updated_at' => now()]);
                $db->table('branches')->insert(['id' => $branch, 'organisation_id' => $org, 'name' => 'Headquarters', 'created_at' => now(), 'updated_at' => now()]);
                $db->table('organisation_members')->insert(['organisation_id' => $org, 'user_id' => $user->id, 'is_admin' => true, 'active' => true, 'created_at' => now(), 'updated_at' => now()]);
                $db->table('branch_memberships')->insert(['organisation_id' => $org, 'branch_id' => $branch, 'user_id' => $user->id, 'active' => true, 'created_at' => now(), 'updated_at' => now()]);
                // Tenant permission groups are internal workspace capabilities, not additional account roles.
                $role = $db->table('roles')->insertGetId(['organisation_id' => $org, 'name' => 'subscriber', 'guard_name' => 'web', 'created_at' => now(), 'updated_at' => now()]);
                foreach ($db->table('permissions')->where('guard_name', 'web')->pluck('id') as $permission) {
                    $db->table('role_has_permissions')->insert(['role_id' => $role, 'permission_id' => $permission]);
                }
                $db->table('model_has_roles')->insert(['organisation_id' => $org, 'role_id' => $role, 'model_type' => $user->getMorphClass(), 'model_id' => $user->id]);
                $db->table('workspace_settings')->insert(['organisation_id' => $org, 'settings' => json_encode(['company_name' => $registration->company_name, 'phone' => $registration->phone]), 'created_at' => now(), 'updated_at' => now()]);
                $registration->update(['organisation_id' => $org]);
            }
            $workspace = $db->table('organisations')->where('id', $org)->lockForUpdate()->firstOrFail();
            abort_if($workspace->workspace_status === 'suspended', 409);
            app(BillingService::class)->assertCapacity($org, $order->snapshot['limits']);
            $lastEnd = Subscription::where('organisation_id', $org)->where('status', 'active')->max('period_end');
            $start = $lastEnd && Carbon::parse($lastEnd)->isFuture() ? Carbon::parse($lastEnd) : now();
            $end = $order->cycle === 'yearly' ? $start->copy()->addYearNoOverflow() : $start->copy()->addMonthNoOverflow();
            $order->update(['organisation_id' => $org, 'status' => 'active', 'activated_at' => now(), 'period_start' => $start, 'period_end' => $end]);
            $invoice = Invoice::where('subscription_id', $order->id)->firstOrFail();
            $invoice->update(['organisation_id' => $org, 'document' => [...$invoice->document, 'period_start' => $start->toIso8601String(), 'period_end' => $end->toIso8601String()]]);
            app(BillingService::class)->email('activation:'.$order->id, $user->email, $order->registration_id ? 'Account activated' : 'Renewal confirmed', ['message' => 'Your test subscription is active. Sign in to your workspace.', 'action_url' => url('/login'), 'action_label' => 'Subscriber Login']);
            app(BillingAccess::class)->audit($user->id, 'dummy.subscription_activated', $order->id, $org);
        }, 3);
    }
}
