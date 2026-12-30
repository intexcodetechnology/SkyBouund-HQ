<?php

namespace App\Services\Billing;

use App\Models\Billing\Payment;
use App\Models\Billing\Subscription;
use App\Models\User;
use Carbon\CarbonInterface;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\ValidationException;

final class AgentCapacity
{
    /** How long an Admin has to pay for extra agents. */
    public const PAYMENT_MINUTES = 10;

    /** After the payment page closes, a refresh has this long to come back before the payment is cancelled. */
    public const LEAVE_SECONDS = 15;

    public function limits(Subscription $subscription): array
    {
        $limits = $subscription->snapshot['limits'];
        $slots = (int) $subscription->extra_user_slots;
        $limits['users'] += $slots;
        $limits['agents'] += $slots;

        return $limits;
    }

    /**
     * Extra seats the workspace pays for on top of the plan: those carried over by a renewal (in its
     * snapshot) plus those bought during this period.
     *
     * @return array{quantity: int, monthly_amount: int}
     */
    public function extras(Subscription $subscription): array
    {
        $carried = $subscription->snapshot['extra_seats'] ?? [];

        return ['quantity' => (int) ($carried['quantity'] ?? 0) + (int) $subscription->extra_user_slots,
            'monthly_amount' => (int) ($carried['monthly_amount'] ?? 0) + (int) $subscription->extra_monthly_amount];
    }

    /**
     * What the next renewal costs and allows, after any seats the Admin has chosen to give up.
     *
     * @return array{subtotal: int, limits: array<string, int>, extra_seats: array{quantity: int, monthly_amount: int}}
     */
    public function renewal(Subscription $subscription): array
    {
        $extras = $this->extras($subscription);
        $removed = min((int) $subscription->seat_reduction, $extras['quantity']);
        $saving = $extras['quantity'] ? intdiv($extras['monthly_amount'] * $removed, $extras['quantity']) : 0;
        $limits = $this->limits($subscription);
        $limits['users'] -= $removed;
        $limits['agents'] -= $removed;

        return ['subtotal' => (int) $subscription->snapshot['subtotal'] + ((int) $subscription->extra_monthly_amount - $saving) * ($subscription->cycle === 'yearly' ? 12 : 1),
            'limits' => $limits, 'extra_seats' => ['quantity' => $extras['quantity'] - $removed, 'monthly_amount' => $extras['monthly_amount'] - $saving]];
    }

    /** Extra seats that can be given up at the next renewal: bought as extras and not in use. */
    public function removable(Subscription $subscription): int
    {
        $seats = $this->seats($subscription->organisation_id, $subscription);
        $free = (int) min($seats['shared_limit'] - $seats['shared_used'], $seats['shared_agent_limit'] - $seats['shared_agents']);

        return max(0, min($this->extras($subscription)['quantity'], $free));
    }

    /** Sets how many extra seats end at the next renewal. Zero keeps them all. */
    public function reduce(User $actor, string $org, int $quantity): void
    {
        DB::connection('billing')->transaction(function () use ($actor, $org, $quantity) {
            // Same lock as adding an agent, so a seat cannot be filled while it is being given up.
            DB::connection('billing')->table('organisations')->where('id', $org)->lockForUpdate()->firstOrFail();
            $current = app(BillingAccess::class)->current($org);
            abort_unless($current && $current->purchase_type === 'subscription', 409, 'An active subscription is required.');
            $subscription = Subscription::whereKey($current->id)->lockForUpdate()->firstOrFail();
            abort_if($this->renewed($subscription), 409, 'The next renewal is already paid. Change seats after it starts.');
            if ($quantity > $this->extras($subscription)['quantity']) {
                throw ValidationException::withMessages(['quantity' => 'Only extra seats can be removed. The seats included in your plan stay with the plan.']);
            }
            if ($quantity > $this->removable($subscription)) {
                throw ValidationException::withMessages(['quantity' => 'These seats are in use. Remove users first, then remove their seats.']);
            }
            $from = (int) $subscription->seat_reduction;
            $subscription->update(['seat_reduction' => $quantity]);
            $this->discardRenewalQuotes($subscription, $actor->id);
            app(BillingAccess::class)->audit($actor->id, 'subscription.seat_reduction_changed', $subscription->id, $org, ['from' => $from, 'to' => $quantity]);
        }, 3);
    }

    private function renewed(Subscription $subscription): bool
    {
        return Subscription::where('organisation_id', $subscription->organisation_id)->where('purchase_type', 'subscription')->where('status', 'active')->where('period_start', '>=', $subscription->period_end)->exists();
    }

    /** Unpaid renewal checkouts were priced for the old number of seats. */
    private function discardRenewalQuotes(Subscription $parent, ?int $actor, ?string $cause = null): void
    {
        $stale = Subscription::where('organisation_id', $parent->organisation_id)->where('purchase_type', 'subscription')->where('status', 'pending_payment')->pluck('id');
        if ($stale->isNotEmpty()) {
            Subscription::whereIn('id', $stale)->update(['status' => 'cancelled']);
            Payment::whereIn('subscription_id', $stale)->where('status', 'pending')->update(['status' => 'cancelled']);
            app(BillingAccess::class)->audit($actor, 'renewal.quotes_invalidated_for_capacity_change', $cause ?? $parent->id, $parent->organisation_id, ['count' => $stale->count()]);
        }
    }

    /**
     * Who holds which seats. Plan seats are shared. An Admin's extra seats are only for the agents who
     * report to that Admin, directly or through a supervisor; those agents fill them before shared seats.
     *
     * @return array<string, mixed>
     */
    public function seats(string $org, ?Subscription $subscription): array
    {
        $db = DB::connection('billing');
        $members = $db->table('branch_memberships as m')->join('users as u', 'u.id', '=', 'm.user_id')
            ->where('m.organisation_id', $org)->where('u.account_status', '!=', 'deleted')->orderBy('u.name')->orderBy('m.id')
            ->get(['m.user_id', 'm.manager_user_id', 'm.branch_id', 'm.group_id', 'u.name', 'u.email'])->groupBy('user_id');
        $roles = $db->table('model_has_roles as m')->join('roles as r', 'r.id', '=', 'm.role_id')->where('m.organisation_id', $org)
            ->where('m.model_type', (new User)->getMorphClass())->get(['m.model_id', 'r.name'])->groupBy('model_id');
        $holds = fn (int $id, string $role) => $roles->get($id, collect())->pluck('name')->intersect(PlatformPresentation::WORKSPACE_ROLES[$role])->isNotEmpty();
        $extras = $db->table('organisation_members')->where('organisation_id', $org)->pluck('extra_user_seats', 'user_id');
        $admins = $members->filter(fn ($rows, $id) => $holds($id, 'admin'));
        $agents = $members->filter(fn ($rows, $id) => $holds($id, 'agent') && ! $admins->has($id));
        $managers = $members->map(fn ($rows) => $rows->pluck('manager_user_id')->filter()->first());
        $responsible = $members->map(function ($rows, $id) use ($admins, $managers) {
            for ($seen = []; $id && ! isset($seen[$id]); $id = $managers->get($id)) {
                if ($admins->has($id)) {
                    return $id;
                }
                $seen[$id] = true;
            }

            return null;
        });
        $perAdmin = $agents->keys()->countBy(fn ($id) => $responsible[$id] ?? 0);
        $admins = $admins->map(fn ($rows, $id) => ['id' => $id, 'name' => $rows[0]->name, 'email' => $rows[0]->email,
            'extra' => (int) ($extras[$id] ?? 0), 'agents' => (int) $perAdmin->get($id, 0),
            // Where the Admin works, so the Super Admin can find them by branch and group.
            'branches' => $rows->map(fn ($m) => ['branch_id' => $m->branch_id, 'group_id' => $m->group_id])->values()->all()]);
        $total = (int) $db->table('organisations')->where('id', $org)->value('extra_user_seats');
        $unassigned = max(0, $total - $admins->sum('extra'));
        $own = $admins->sum(fn ($a) => min($a['agents'], $a['extra']));
        $limits = $subscription ? $this->limits($subscription) : null;

        return ['limits' => $limits, 'extra' => $total, 'unassigned' => $unassigned, 'used' => $members->count(),
            'admins' => $admins->all(), 'responsible' => $responsible->all(),
            'agent_ids' => $agents->keys()->all(), 'supervisors' => $managers->map(fn ($id) => $members->get($id)?->first()->name)->all(),
            'shared_limit' => $limits ? $limits['users'] + $unassigned : null, 'shared_used' => $members->count() - $own,
            'shared_agent_limit' => $limits ? $limits['agents'] + $unassigned : null, 'shared_agents' => $agents->count() - $own];
    }

    /**
     * Accounts that do not fit: more people on shared seats than the plan allows.
     *
     * @param  array<string, mixed>  $seats
     */
    public function overflow(array $seats): int
    {
        return $seats['limits'] ? max(0, $seats['shared_used'] - $seats['shared_limit'], $seats['shared_agents'] - $seats['shared_agent_limit']) : 0;
    }

    /** Agents that can still be added under this supervisor: free shared seats plus their Admin's own extra seats. */
    public function usage(Subscription $subscription, int $supervisor): array
    {
        $seats = $this->seats($subscription->organisation_id, $subscription);
        $admin = $seats['admins'][$seats['responsible'][$supervisor] ?? 0] ?? null;
        $shared = max(0, min($seats['shared_limit'] - $seats['shared_used'], $seats['shared_agent_limit'] - $seats['shared_agents']));
        $own = $admin ? max(0, $admin['extra'] - $admin['agents']) : 0;

        return ['purchased' => $seats['limits']['users'] + $seats['extra'], 'occupied' => $seats['used'], 'available' => $shared + $own,
            'own_extra' => $admin['extra'] ?? 0, 'own_available' => $own, 'agent_limit' => $seats['limits']['agents'] + $seats['extra']];
    }

    public function quote(Subscription $parent, int $quantity): array
    {
        $c = app(BillingConfiguration::class)->get();
        $rate = (int) ($c['extra_agent_monthly_amount'] ?? 0);
        abort_unless($rate > 0 && ($c['extra_agent_billing'] ?? null) === 'prorated_to_renewal', 422, 'Additional agent pricing has not been configured.');
        abort_unless($parent->status === 'active' && $parent->period_start && $parent->period_end?->isFuture(), 409, 'An active subscription is required.');
        abort_if($this->renewed($parent), 409, 'A prepaid future renewal exists. Contact the administrator to reconcile additional capacity with that renewal before purchasing.');
        // Each extra agent is charged the full monthly price up front, with no proration, and the same amount is added to every renewal.
        $monthly = $rate * $quantity;

        return ['quantity' => $quantity, 'monthly_amount' => $monthly, 'subtotal' => $monthly, 'renewal_date' => $parent->period_end->toIso8601String()];
    }

    public function checkout(User $actor, Subscription $parent, int $quantity): Subscription
    {
        app(PayFirstService::class)->enabled();

        return DB::connection('billing')->transaction(function () use ($actor, $parent, $quantity) {
            $parent = Subscription::whereKey($parent->id)->lockForUpdate()->firstOrFail();
            abort_unless(in_array($parent->organisation_id, app(BillingAccess::class)->organisationIds($actor), true), 403);
            $quote = $this->quote($parent, $quantity);
            // Starting again replaces the Admin's own unfinished payment, but never another Admin's.
            foreach (Subscription::where('parent_subscription_id', $parent->id)->where('purchase_type', 'extra_users')->where('status', 'pending_payment')->get() as $pending) {
                if ($pending->buyer_id !== $actor->id && $pending->checkout_expires_at?->isFuture()) {
                    throw ValidationException::withMessages(['quantity' => 'Another admin is paying for extra agents right now. Try again in a few minutes.']);
                }
                $this->cancelCheckout($pending, $pending->checkout_expires_at?->isFuture() ? 'replaced' : 'expired');
            }
            $snapshot = $parent->snapshot;
            $config = app(BillingConfiguration::class)->get();
            $tax = ($config['tax_mode'] ?? 'none') === 'configured' ? intdiv($quote['subtotal'] * (int) $config['tax_basis_points'] + 5000, 10000) : 0;

            return Subscription::create(['purchase_type' => 'extra_users', 'parent_subscription_id' => $parent->id, 'buyer_id' => $actor->id, 'organisation_id' => $parent->organisation_id, 'plan_id' => $parent->plan_id, 'cycle' => $parent->cycle, 'status' => 'pending_payment', 'payment_mode' => 'dummy', 'checkout_expires_at' => min(now()->addMinutes(self::PAYMENT_MINUTES), $parent->period_end), 'billing_details' => $parent->billing_details, 'snapshot' => [...$snapshot, 'name' => $quote['quantity'].' additional agent slot(s)', 'subtotal' => $quote['subtotal'], 'tax' => $tax, 'total' => $quote['subtotal'] + $tax, 'extra_users' => $quote, 'test_document' => true,
                // The invoice and receipt need the issuer and tax details, which a test entitlement's snapshot may not carry.
                'tax_mode' => $config['tax_mode'] ?? 'none', 'tax_basis_points' => (int) ($config['tax_basis_points'] ?? 0), 'tax_label' => $config['tax_label'] ?? null,
                'issuer' => array_intersect_key($config, array_flip(['issuer_name', 'issuer_address', 'issuer_registration', 'issuer_tax_id']))]]);
        }, 3);
    }

    /** The moment an extra-agent payment runs out, however often its page is reloaded. */
    public function deadline(Subscription $order): CarbonInterface
    {
        $end = $order->created_at->toImmutable()->addMinutes(self::PAYMENT_MINUTES);
        $renewal = Subscription::whereKey($order->parent_subscription_id)->first()?->period_end;

        return $renewal && $renewal->lessThan($end) ? $renewal : $end;
    }

    /** The payment page is open: undo a pending leave, or cancel when the time is up. */
    public function resumeCheckout(Subscription $order): Subscription
    {
        return DB::connection('billing')->transaction(function () use ($order) {
            $order = Subscription::whereKey($order->id)->lockForUpdate()->firstOrFail();
            if ($order->purchase_type !== 'extra_users' || $order->status !== 'pending_payment') {
                return $order;
            }
            $deadline = $this->deadline($order);
            if (! $order->checkout_expires_at?->isFuture() || ! $deadline->isFuture()) {
                return $this->cancelCheckout($order, 'expired');
            }
            $order->update(['checkout_expires_at' => $deadline]);

            return $order;
        }, 3);
    }

    /** The payment page was closed or refreshed: cancel shortly, unless the page comes back. */
    public function leaveCheckout(Subscription $order): void
    {
        DB::connection('billing')->transaction(function () use ($order) {
            $order = Subscription::whereKey($order->id)->lockForUpdate()->firstOrFail();
            $soon = now()->addSeconds(self::LEAVE_SECONDS);
            if ($order->purchase_type === 'extra_users' && $order->status === 'pending_payment' && $order->checkout_expires_at?->greaterThan($soon)) {
                $order->update(['checkout_expires_at' => $soon]);
            }
        }, 3);
    }

    /** Cancels an unpaid extra-agent payment. A paid or already closed one is left as it is. */
    public function cancelCheckout(Subscription $order, string $reason): Subscription
    {
        return DB::connection('billing')->transaction(function () use ($order, $reason) {
            $order = Subscription::whereKey($order->id)->lockForUpdate()->firstOrFail();
            if ($order->purchase_type !== 'extra_users' || $order->status !== 'pending_payment') {
                return $order;
            }
            Payment::where('subscription_id', $order->id)->where('status', 'pending')->update(['status' => 'cancelled']);
            $order->update(['status' => 'cancelled']);
            app(BillingAccess::class)->audit($order->buyer_id, 'capacity.checkout_cancelled', $order->id, $order->organisation_id, ['reason' => $reason]);

            return $order;
        }, 3);
    }

    /** Cancels extra-agent payments whose time ran out, in one workspace or in all of them. */
    public function cancelExpired(?string $org = null): void
    {
        $expired = Subscription::where('purchase_type', 'extra_users')->where('status', 'pending_payment')->where('checkout_expires_at', '<=', now())
            ->when($org, fn ($q) => $q->where('organisation_id', $org))->pluck('id');
        foreach ($expired as $id) {
            DB::connection('billing')->transaction(function () use ($id) {
                $order = Subscription::whereKey($id)->lockForUpdate()->firstOrFail();
                // A refreshed page may have resumed it since the list was read.
                if (! $order->checkout_expires_at?->isFuture()) {
                    $this->cancelCheckout($order, 'expired');
                }
            }, 3);
        }
    }

    public function apply(Subscription $order): void
    {
        $parent = Subscription::whereKey($order->parent_subscription_id)->lockForUpdate()->firstOrFail();
        abort_unless($parent->status === 'active' && $parent->period_end?->isFuture() && $parent->period_end->toIso8601String() === $order->snapshot['extra_users']['renewal_date'], 409, 'Subscription changed. Capacity purchase requires review.');
        $parent->increment('extra_user_slots', $order->snapshot['extra_users']['quantity']);
        $parent->increment('extra_monthly_amount', $order->snapshot['extra_users']['monthly_amount']);
        $this->discardRenewalQuotes($parent, $order->buyer_id, $order->id);
        $order->update(['status' => 'completed', 'activated_at' => now(), 'period_start' => now(), 'period_end' => $parent->period_end]);
        app(BillingAccess::class)->audit($order->buyer_id, 'subscription.capacity_increased', $order->id, $order->organisation_id, ['quantity' => $order->snapshot['extra_users']['quantity']]);
    }
}
