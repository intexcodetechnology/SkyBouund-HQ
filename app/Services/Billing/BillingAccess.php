<?php

namespace App\Services\Billing;

use App\Models\Billing\Subscription;
use App\Models\User;
use Illuminate\Support\Facades\DB;

final class BillingAccess
{
    /** @return list<string> */
    public function organisationIds(User $user): array
    {
        $members = DB::connection('billing')->table('organisation_members')->where('user_id', $user->id)->where('active', true)->where('is_admin', true)->pluck('organisation_id')->all();
        // Existing administrators retain billing authority through their persisted team role and branch membership.
        $legacy = DB::connection('billing')->table('branch_memberships as m')->join('model_has_roles as mr', function ($join) use ($user) {
            $join->on('mr.organisation_id', '=', 'm.organisation_id')->on('mr.model_id', '=', 'm.user_id')->where('mr.model_type', $user->getMorphClass());
        })->join('roles as r', 'r.id', '=', 'mr.role_id')->whereColumn('r.organisation_id', 'm.organisation_id')->where('m.user_id', $user->id)->where('m.active', true)
            ->whereIn('r.name', ['organization_admin', 'System Admin', 'HQ Admin'])->pluck('m.organisation_id')->all();

        return array_values(array_unique([...$members, ...$legacy]));
    }

    public function order(User $user, string $id): Subscription
    {
        return Subscription::where('id', $id)->where(function ($q) use ($user) {
            $q->where(fn ($own) => $own->where('buyer_id', $user->id)->whereNull('organisation_id'))
                ->orWhereIn('organisation_id', $this->organisationIds($user));
        })->firstOrFail();
    }

    public function current(string $org): ?Subscription
    {
        return Subscription::where('organisation_id', $org)->where('status', 'active')->where('period_start', '<=', now())
            ->where(function ($q) {
                $q->where('payment_mode', 'live');
                if (app(BillingConfiguration::class)->dummyEnabled()) {
                    $q->orWhere('payment_mode', 'dummy');
                }
            })
            ->where('period_end', '>', now())->where(function ($access) {
                $access->where(fn ($paid) => $paid->where('entitlement_source', 'paid')->whereExists(fn ($q) => $q->selectRaw('1')->from('payment_transactions')->whereColumn('payment_transactions.subscription_id', 'subscriptions.id')->where('payment_transactions.status', 'paid')));
                if (app()->environment(['local', 'staging']) || (app()->environment('testing') && app()->runningUnitTests())) {
                    $access->orWhere('entitlement_source', 'internal_test');
                }
            })
            ->orderByDesc('period_start')->first();
    }

    /** @param array<string, mixed> $metadata */
    public function audit(?int $actor, string $action, ?string $entity = null, ?string $org = null, array $metadata = []): void
    {
        DB::connection('billing')->table('billing_audit_logs')->insert(['actor_id' => $actor, 'action' => $action, 'entity_id' => $entity, 'organisation_id' => $org, 'metadata' => json_encode($metadata, JSON_THROW_ON_ERROR), 'created_at' => now()]);
    }
}
