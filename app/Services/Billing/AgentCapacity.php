<?php

namespace App\Services\Billing;

use App\Models\Billing\Payment;
use App\Models\Billing\Subscription;
use App\Models\User;
use Illuminate\Support\Facades\DB;

final class AgentCapacity
{
    public function limits(Subscription $subscription): array
    {
        $limits = $subscription->snapshot['limits'];
        $slots = (int) $subscription->extra_user_slots;
        $limits['users'] += $slots;
        $limits['agents'] += $slots;

        return $limits;
    }

    public function usage(Subscription $subscription): array
    {
        $db = DB::connection('billing');
        $org = $subscription->organisation_id;
        $used = $db->table('branch_memberships')->where('organisation_id', $org)->distinct()->count('user_id');
        $limits = $this->limits($subscription);
        $agents = $db->table('model_has_roles as m')->join('roles as r', 'r.id', '=', 'm.role_id')->where('m.organisation_id', $org)->whereIn('r.name', ['agent', 'Agent'])->distinct()->count('m.model_id');

        return ['purchased' => $limits['users'], 'occupied' => $used, 'available' => max(0, min($limits['users'] - $used, $limits['agents'] - $agents)), 'agent_limit' => $limits['agents']];
    }

    public function quote(Subscription $parent, int $quantity): array
    {
        $c = app(BillingConfiguration::class)->get();
        $rate = (int) ($c['extra_agent_monthly_amount'] ?? 0);
        abort_unless($rate > 0 && ($c['extra_agent_billing'] ?? null) === 'prorated_to_renewal', 422, 'Additional agent pricing has not been configured.');
        abort_unless($parent->status === 'active' && $parent->period_start && $parent->period_end?->isFuture(), 409, 'An active subscription is required.');
        abort_if(Subscription::where('organisation_id', $parent->organisation_id)->where('purchase_type', 'subscription')->where('status', 'active')->where('period_start', '>=', $parent->period_end)->exists(), 409, 'A prepaid future renewal exists. Contact the administrator to reconcile additional capacity with that renewal before purchasing.');
        $total = max(1, $parent->period_end->timestamp - $parent->period_start->timestamp);
        $remaining = min($total, max(0, $parent->period_end->timestamp - now()->timestamp));
        $monthly = $rate * $quantity;
        $amount = (int) ceil($monthly * ($parent->cycle === 'yearly' ? 12 : 1) * $remaining / $total);

        return ['quantity' => $quantity, 'monthly_amount' => $monthly, 'subtotal' => $amount, 'renewal_date' => $parent->period_end->toIso8601String()];
    }

    public function checkout(User $actor, Subscription $parent, int $quantity): Subscription
    {
        app(PayFirstService::class)->enabled();

        return DB::connection('billing')->transaction(function () use ($actor, $parent, $quantity) {
            $parent = Subscription::whereKey($parent->id)->lockForUpdate()->firstOrFail();
            abort_unless(in_array($parent->organisation_id, app(BillingAccess::class)->organisationIds($actor), true), 403);
            $quote = $this->quote($parent, $quantity);
            $pending = Subscription::where('parent_subscription_id', $parent->id)->where('purchase_type', 'extra_users')->where('status', 'pending_payment')->where('checkout_expires_at', '>', now())->first();
            if ($pending) {
                abort_unless(($pending->snapshot['extra_users']['quantity'] ?? 0) === $quantity, 409, 'Complete or cancel the pending capacity purchase first.');

                return $pending;
            }
            $snapshot = $parent->snapshot;
            $config = app(BillingConfiguration::class)->get();
            $tax = ($config['tax_mode'] ?? 'none') === 'configured' ? intdiv($quote['subtotal'] * (int) $config['tax_basis_points'] + 5000, 10000) : 0;

            return Subscription::create(['purchase_type' => 'extra_users', 'parent_subscription_id' => $parent->id, 'buyer_id' => $actor->id, 'organisation_id' => $parent->organisation_id, 'plan_id' => $parent->plan_id, 'cycle' => $parent->cycle, 'status' => 'pending_payment', 'payment_mode' => 'dummy', 'checkout_expires_at' => min(now()->addMinutes(30), $parent->period_end), 'billing_details' => $parent->billing_details, 'snapshot' => [...$snapshot, 'name' => $quote['quantity'].' additional agent slot(s)', 'subtotal' => $quote['subtotal'], 'tax' => $tax, 'total' => $quote['subtotal'] + $tax, 'extra_users' => $quote, 'test_document' => true]]);
        }, 3);
    }

    public function apply(Subscription $order): void
    {
        $parent = Subscription::whereKey($order->parent_subscription_id)->lockForUpdate()->firstOrFail();
        abort_unless($parent->status === 'active' && $parent->period_end?->isFuture() && $parent->period_end->toIso8601String() === $order->snapshot['extra_users']['renewal_date'], 409, 'Subscription changed. Capacity purchase requires review.');
        $parent->increment('extra_user_slots', $order->snapshot['extra_users']['quantity']);
        $parent->increment('extra_monthly_amount', $order->snapshot['extra_users']['monthly_amount']);
        $stale = Subscription::where('organisation_id', $parent->organisation_id)->where('purchase_type', 'subscription')->where('status', 'pending_payment')->pluck('id');
        if ($stale->isNotEmpty()) {
            Subscription::whereIn('id', $stale)->update(['status' => 'cancelled']);
            Payment::whereIn('subscription_id', $stale)->where('status', 'pending')->update(['status' => 'cancelled']);
            app(BillingAccess::class)->audit($order->buyer_id, 'renewal.quotes_invalidated_for_capacity_change', $order->id, $order->organisation_id, ['count' => $stale->count()]);
        }
        $order->update(['status' => 'completed', 'activated_at' => now(), 'period_start' => now(), 'period_end' => $parent->period_end]);
        app(BillingAccess::class)->audit($order->buyer_id, 'subscription.capacity_increased', $order->id, $order->organisation_id, ['quantity' => $order->snapshot['extra_users']['quantity']]);
    }
}
