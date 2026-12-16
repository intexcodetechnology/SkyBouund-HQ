<?php

namespace App\Services\Tenancy;

use App\Models\User;
use Closure;
use Illuminate\Auth\Access\AuthorizationException;
use Illuminate\Support\Facades\DB;
use LogicException;

final class TenantTransaction
{
    /**
     * A requested branch is a selector only: authority comes from stored membership.
     * Call only with the authenticated server-side User, never a submitted user ID.
     * Configuration writes lock authority on their own billing transaction instead
     * of holding a cross-connection membership range lock here.
     */
    public function run(User $actor, string $branchId, Closure $operation, bool $lockMembership = true): mixed
    {
        if (! $actor->exists || DB::getDriverName() !== 'mysql' || DB::transactionLevel() !== 0) {
            throw new LogicException('An authenticated user and a fresh MySQL transaction are required.');
        }

        return DB::transaction(function () use ($actor, $branchId, $operation, $lockMembership) {
            $membership = DB::table('branch_memberships')
                ->where('user_id', $actor->getKey())->where('branch_id', $branchId)
                ->where('active', true)->when($lockMembership, fn ($query) => $query->sharedLock())->first();
            if (! $membership) {
                throw new AuthorizationException('You do not have access to this branch.');
            }

            return app(TenantContext::class)->within($membership->organisation_id, $membership->branch_id, $operation);
        });
    }
}
