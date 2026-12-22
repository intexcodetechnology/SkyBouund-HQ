<?php

namespace App\Services;

use App\Models\User;
use App\Services\Billing\AgentCapacity;
use App\Services\Billing\BillingAccess;
use App\Services\Tenancy\TenantContext;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\ValidationException;

/**
 * The agents an Admin manages: those in the current branch who report to that Admin, directly or
 * through a supervisor. Agents whose reporting line reaches no Admin are unassigned and visible to
 * every Admin, so any of them can take the agent on.
 */
final class AgentTeam
{
    /** @return list<int> */
    public function members(User $actor): array
    {
        $scope = app(TenantContext::class)->current();
        $seats = app(AgentCapacity::class)->seats($scope['organisation_id'], app(BillingAccess::class)->current($scope['organisation_id']));
        $branch = DB::connection('billing')->table('branch_memberships')->where($scope)->pluck('user_id')->map(fn ($id) => (int) $id)->all();

        return array_values(array_filter($seats['agent_ids'], function ($id) use ($seats, $actor, $branch) {
            $owner = $seats['responsible'][$id] ?? null;

            return in_array((int) $id, $branch, true) && ($owner === null || (int) $owner === $actor->id);
        }));
    }

    public function contains(User $actor, int $agent): bool
    {
        return in_array($agent, $this->members($actor), true);
    }

    /**
     * Who an agent may report to: the Admin, or an active agent in the Admin's team. An agent can never
     * report to itself or to someone in its own reporting line.
     */
    public function assertSupervisor(User $actor, ?int $supervisor, ?int $agent = null): void
    {
        if (! $supervisor || $supervisor === $actor->id) {
            return;
        }
        $scope = app(TenantContext::class)->current();
        $managers = DB::connection('billing')->table('branch_memberships')->where($scope)->pluck('manager_user_id', 'user_id');
        $active = DB::connection('billing')->table('branch_memberships')->where($scope)->where('user_id', $supervisor)->where('active', true)->exists();
        $loops = false;
        for ($id = $supervisor, $seen = []; $agent && $id && ! isset($seen[$id]); $id = $managers[$id] ?? null) {
            $loops = $loops || (int) $id === $agent;
            $seen[$id] = true;
        }
        if (! $active || $loops || ! $this->contains($actor, $supervisor)) {
            throw ValidationException::withMessages(['manager_user_id' => 'Choose yourself or an active agent in your team as the supervisor.']);
        }
    }
}
