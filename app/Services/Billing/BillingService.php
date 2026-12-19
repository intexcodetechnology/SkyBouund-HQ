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
use Illuminate\Validation\ValidationException;

final class BillingService
{
    /** @param array<string, string|null> $billing */
    public function checkout(User $user, Plan $plan, string $cycle, array $billing, ?string $organisation): Subscription
    {
        return DB::connection('billing')->transaction(function () use ($user, $plan, $cycle, $billing, $organisation) {
            $config = app(BillingConfiguration::class);
            $plan = Plan::whereKey($plan->id)->lockForUpdate()->firstOrFail();
            abort_unless($config->ready() && $config->available($plan, $cycle), 422, 'This offer is not available for purchase.');
            abort_unless($user->hasVerifiedEmail() && $user->account_status === 'active', 403);
            $registration = Registration::where('user_id', $user->id)->lockForUpdate()->first();
            if ($organisation) {
                abort_unless(in_array($organisation, app(BillingAccess::class)->organisationIds($user), true), 404);
                $org = DB::connection('billing')->table('organisations')->where('id', $organisation)->lockForUpdate()->first();
                abort_unless($org && $org->workspace_status !== 'suspended', 403);
                $this->assertCapacity($organisation, $plan->limits);
            } else {
                abort_unless($registration && ! $registration->organisation_id, 422, 'Choose an organization to renew or change its subscription.');
            }
            $existing = Subscription::where('status', 'pending_payment')->when($organisation,
                fn ($q) => $q->where('organisation_id', $organisation),
                fn ($q) => $q->where('registration_id', $registration->id))->first();
            if ($existing) {
                return $existing;
            }
            $order = Subscription::create([
                'buyer_id' => $user->id, 'registration_id' => $organisation ? null : $registration->id,
                'organisation_id' => $organisation, 'plan_id' => $plan->id, 'cycle' => $cycle, 'status' => 'pending_payment',
                'billing_details' => $billing,
                'snapshot' => $this->snapshot($plan, $cycle),
            ]);
            app(BillingAccess::class)->audit($user->id, 'checkout.created', $order->id, $organisation);
            $this->email('pending:'.$order->id, $billing['email'], 'Payment pending', ['message' => 'Your order is awaiting verified payment. Review the payment instructions and status in Billing.', 'order_id' => $order->id]);

            return $order;
        }, 3);
    }

    /**
     * The price, tax, features and limits of a plan as sold today.
     *
     * @return array<string, mixed>
     */
    public function snapshot(Plan $plan, string $cycle): array
    {
        $c = app(BillingConfiguration::class)->get();
        $taxed = ($c['tax_mode'] ?? 'none') === 'configured';
        $subtotal = (int) $plan->{$cycle.'_amount'};
        $tax = $taxed ? intdiv($subtotal * (int) ($c['tax_basis_points'] ?? 0) + 5000, 10000) : 0;

        return ['name' => $plan->name, 'currency' => 'MYR', 'subtotal' => $subtotal, 'tax' => $tax, 'total' => $subtotal + $tax,
            'tax_label' => $c['tax_label'] ?? null, 'tax_mode' => $c['tax_mode'] ?? 'none', 'tax_basis_points' => $taxed ? (int) ($c['tax_basis_points'] ?? 0) : 0,
            'features' => $plan->features, 'limits' => $plan->limits,
            'issuer' => array_intersect_key($c, array_flip(['issuer_name', 'issuer_address', 'issuer_registration', 'issuer_tax_id'])),
            'payment_instructions' => $c['payment_instructions'] ?? ''];
    }

    /**
     * Record a plan an Admin has already paid for outside the app, and activate it now.
     * A registration without an organisation gets a new workspace. An existing organisation
     * switches plan immediately: its current subscription ends and unused time is not credited.
     *
     * @param  array{plan_id: string, cycle: string, amount: int|string, reference: string}  $data
     */
    public function recordPaidPlan(User $admin, User $buyer, array $data, string $company, ?string $organisation, ?Registration $registration = null): Subscription
    {
        return DB::connection('billing')->transaction(function () use ($admin, $buyer, $data, $company, $organisation, $registration) {
            $config = app(BillingConfiguration::class);
            $fail = fn (string $message) => throw ValidationException::withMessages(['plan_id' => $message]);
            $plan = Plan::whereKey($data['plan_id'])->lockForUpdate()->first();
            if (! $config->ready()) {
                $fail('Complete System Configuration (invoice issuer and approved policies) before recording plan payments.');
            }
            if (! $plan || ! $config->available($plan, $data['cycle'])) {
                $fail('This plan is not available for the selected billing cycle.');
            }
            $snapshot = $this->snapshot($plan, $data['cycle']);
            if ($snapshot['total'] !== (int) $data['amount']) {
                $fail('The price of this plan has changed. Refresh the page and check the amount paid.');
            }
            if ($organisation) {
                DB::connection('billing')->table('organisations')->where('id', $organisation)->lockForUpdate()->firstOrFail();
                if (app(BillingAccess::class)->current($organisation)?->plan_id === $plan->id) {
                    $fail('This organization is already on this plan. Keep the current plan, or choose a different one.');
                }
                $running = Subscription::where('organisation_id', $organisation)->where('purchase_type', 'subscription')
                    ->whereIn('status', ['active', 'past_due', 'suspended'])->where('period_end', '>', now())->lockForUpdate()->get();
                if ($running->contains(fn ($s) => $s->period_start?->isFuture())) {
                    $fail('This organization has already paid for a future renewal. Resolve that renewal before changing its plan.');
                }
                foreach ($running as $previous) {
                    $previous->update(['status' => 'cancelled']);
                    app(BillingAccess::class)->audit($admin->id, 'platform.subscription_replaced', $previous->id, $organisation, ['new_plan_id' => $plan->id]);
                }
            }
            $order = Subscription::create([
                'buyer_id' => $buyer->id, 'registration_id' => $registration?->id, 'organisation_id' => $organisation,
                'plan_id' => $plan->id, 'cycle' => $data['cycle'], 'status' => 'pending_payment', 'snapshot' => $snapshot,
                'billing_details' => ['company' => $company, 'email' => $buyer->email, 'address' => '', 'registration_number' => ''],
            ]);
            $payment = Payment::create(['subscription_id' => $order->id, 'status' => 'pending', 'amount' => $snapshot['total'], 'currency' => 'MYR', 'submitted_reference' => $data['reference']]);

            // The normal approval path provisions the workspace, activates the period and issues the invoice.
            return $this->review($admin, $payment->id, ['decision' => 'paid', 'amount' => $snapshot['total'], 'currency' => 'MYR',
                'reference' => $data['reference'], 'note' => 'Recorded as paid by the Super Admin while adding an Admin.']);
        }, 3);
    }

    public function submit(Subscription $order, string $reference): Payment
    {
        return DB::connection('billing')->transaction(function () use ($order, $reference) {
            $order = Subscription::whereKey($order->id)->lockForUpdate()->firstOrFail();
            abort_if($order->payment_mode === 'dummy', 409, 'Continue through the dummy bank checkout for test payments.');
            abort_unless($order->status === 'pending_payment', 409, 'This order is not awaiting payment.');
            $pending = Payment::where('subscription_id', $order->id)->whereIn('status', ['pending', 'processing'])->first();
            if ($pending) {
                return $pending;
            }

            return Payment::create(['subscription_id' => $order->id, 'status' => 'pending', 'amount' => $order->snapshot['total'], 'currency' => 'MYR', 'submitted_reference' => $reference]);
        }, 3);
    }

    /** @param array<string, mixed> $data */
    public function review(User $admin, string $paymentId, array $data): Subscription
    {
        abort_unless($admin->isSuperAdmin() && $admin->account_status === 'active' && $admin->hasVerifiedEmail(), 403);

        return DB::connection('billing')->transaction(function () use ($admin, $paymentId, $data) {
            $payment = Payment::whereKey($paymentId)->firstOrFail();
            $order = Subscription::whereKey($payment->subscription_id)->lockForUpdate()->firstOrFail();
            $payment = Payment::whereKey($paymentId)->lockForUpdate()->firstOrFail();
            abort_if($payment->provider === 'dummy', 409, 'Use the development bank simulator for test settlements.');
            if ($payment->status === 'paid') {
                return $order;
            }
            abort_unless(in_array($payment->status, ['pending', 'processing'], true) && $order->status === 'pending_payment', 409);
            if ($data['decision'] === 'failed') {
                $payment->update(['status' => 'failed', 'reviewer_id' => $admin->id, 'review_note' => $data['note']]);
                app(BillingAccess::class)->audit($admin->id, 'payment.failed', $payment->id, $order->organisation_id);
                $this->email('failed:'.$payment->id, $order->billing_details['email'], 'Payment could not be verified', ['message' => 'Your payment was not verified. Open Billing to review the reason and submit a new payment reference.', 'order_id' => $order->id]);

                return $order;
            }
            if ((int) $data['amount'] !== $payment->amount || $data['currency'] !== 'MYR' || $payment->amount !== $order->snapshot['total']) {
                throw ValidationException::withMessages(['amount' => 'The verified amount and currency must match the order exactly.']);
            }
            abort_unless(app(BillingConfiguration::class)->ready(), 422, 'Complete billing configuration before approving payments.');
            if (Payment::where('verified_reference', $data['reference'])->where('id', '!=', $payment->id)->exists()) {
                throw ValidationException::withMessages(['reference' => 'This settlement reference has already been used.']);
            }
            $payment->update(['status' => 'paid', 'verified_reference' => $data['reference'], 'reviewer_id' => $admin->id, 'review_note' => $data['note'], 'verified_at' => now()]);
            $db = DB::connection('billing');
            $orgId = $order->organisation_id;
            if (! $orgId) {
                $registration = Registration::whereKey($order->registration_id)->lockForUpdate()->firstOrFail();
                abort_if($registration->organisation_id !== null, 409, 'This registration already has a workspace.');
                $orgId = (string) Str::uuid();
                $branchId = (string) Str::uuid();
                $db->table('organisations')->insert(['id' => $orgId, 'name' => $registration->company_name, 'workspace_status' => 'provisioning', 'created_at' => now(), 'updated_at' => now()]);
                $db->table('branches')->insert(['id' => $branchId, 'organisation_id' => $orgId, 'name' => 'Headquarters', 'created_at' => now(), 'updated_at' => now()]);
                $db->table('organisation_members')->insert(['organisation_id' => $orgId, 'user_id' => $order->buyer_id, 'is_admin' => true, 'active' => true, 'created_at' => now(), 'updated_at' => now()]);
                $db->table('branch_memberships')->insert(['organisation_id' => $orgId, 'branch_id' => $branchId, 'user_id' => $order->buyer_id, 'active' => true, 'created_at' => now(), 'updated_at' => now()]);
                $roleId = $db->table('roles')->insertGetId(['organisation_id' => $orgId, 'name' => 'organization_admin', 'guard_name' => 'web', 'created_at' => now(), 'updated_at' => now()]);
                foreach ($db->table('permissions')->where('guard_name', 'web')->pluck('id') as $permission) {
                    $db->table('role_has_permissions')->insert(['role_id' => $roleId, 'permission_id' => $permission]);
                }
                $db->table('model_has_roles')->insert(['organisation_id' => $orgId, 'role_id' => $roleId, 'model_type' => (new User)->getMorphClass(), 'model_id' => $order->buyer_id]);
                $db->table('workspace_settings')->insert(['organisation_id' => $orgId, 'settings' => json_encode(['company_name' => $registration->company_name, 'phone' => $registration->phone], JSON_THROW_ON_ERROR), 'created_at' => now(), 'updated_at' => now()]);
                $registration->update(['organisation_id' => $orgId]);
            }
            $organisation = $db->table('organisations')->where('id', $orgId)->lockForUpdate()->first();
            abort_if($organisation->workspace_status === 'suspended', 409, 'Reactivate the organization before approving payment.');
            $this->assertCapacity($orgId, $order->snapshot['limits']);
            $lastEnd = Subscription::where('organisation_id', $orgId)->where('status', 'active')->max('period_end');
            $start = $lastEnd && Carbon::parse($lastEnd)->isFuture() ? Carbon::parse($lastEnd) : now();
            $end = $order->cycle === 'yearly' ? $start->copy()->addYearNoOverflow() : $start->copy()->addMonthNoOverflow();
            $order->update(['organisation_id' => $orgId, 'status' => 'active', 'activated_at' => now(), 'period_start' => $start, 'period_end' => $end]);
            $db->table('organisations')->where('id', $orgId)->update(['workspace_status' => 'ready', 'updated_at' => now()]);
            $config = $db->table('billing_settings')->where('id', 1)->lockForUpdate()->first();
            $c = json_decode($config->configuration, true, flags: JSON_THROW_ON_ERROR);
            $number = $c['invoice_prefix'].'-'.str_pad((string) $config->next_invoice_number, 8, '0', STR_PAD_LEFT);
            $db->table('billing_settings')->where('id', 1)->increment('next_invoice_number');
            $invoice = Invoice::create(['number' => $number, 'organisation_id' => $orgId, 'subscription_id' => $order->id, 'payment_id' => $payment->id,
                'document' => ['billing' => $order->billing_details, 'pricing' => $order->snapshot, 'cycle' => $order->cycle, 'period_start' => $start->toIso8601String(), 'period_end' => $end->toIso8601String(), 'payment_reference' => $payment->verified_reference], 'issued_at' => now()]);
            // Validate PDF generation before committing a successful activation.
            app(InvoicePdf::class)->render($invoice);
            app(BillingAccess::class)->audit($admin->id, 'payment.verified_and_subscription.activated', $payment->id, $orgId, ['subscription_id' => $order->id, 'invoice_id' => $invoice->id]);
            $this->email('invoice:'.$invoice->id, $order->billing_details['email'], 'Payment received — invoice '.$number, ['message' => 'Your payment has been verified. Your invoice is attached.', 'invoice_id' => $invoice->id, 'order_id' => $order->id]);
            app(SubscriberBilling::class)->queueReceipt($order, $invoice);
            $this->email('activation:'.$order->id, User::on('billing')->findOrFail($order->buyer_id)->email, 'Subscription activated', ['message' => 'Your subscription and workspace are ready. Your purchased period starts '.$start->toDateString().'.', 'order_id' => $order->id]);

            return $order;
        }, 3);
    }

    /** @param array<string, int> $limits */
    public function assertCapacity(string $org, array $limits): void
    {
        $db = DB::connection('billing');
        $users = $db->table('branch_memberships')->where('organisation_id', $org)->where('active', true)->distinct()->count('user_id');
        $agents = $db->table('model_has_roles as mr')->join('roles as r', 'r.id', '=', 'mr.role_id')->where('mr.organisation_id', $org)->whereIn('r.name', ['agent', 'Agent'])->distinct()->count('mr.model_id');
        $branches = $db->table('branches')->where('organisation_id', $org)->count();
        // Extra paid seats granted by the Super Admin carry over to the new plan.
        $extra = (int) $db->table('organisations')->where('id', $org)->value('extra_user_seats');
        if ($users > $limits['users'] + $extra || $agents > $limits['agents'] + $extra || $branches > $limits['branches']) {
            throw ValidationException::withMessages(['plan_id' => 'Current workspace usage exceeds the selected plan limits. Reduce usage before changing plans.']);
        }
    }

    /** @param array<string, mixed> $payload */
    public function email(string $key, string $recipient, string $subject, array $payload): void
    {
        DB::connection('billing')->table('billing_email_outbox')->insertOrIgnore(['event_key' => $key, 'recipient' => $recipient, 'subject' => $subject, 'payload' => json_encode($payload, JSON_THROW_ON_ERROR), 'status' => 'pending', 'created_at' => now(), 'updated_at' => now()]);
    }
}
