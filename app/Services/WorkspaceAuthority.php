<?php

namespace App\Services;

use App\Models\User;
use App\Services\Billing\BillingAccess;
use App\Services\Tenancy\TenantContext;

final class WorkspaceAuthority
{
    public function admin(?User $actor = null): bool
    {
        $actor ??= auth()->user();
        if (! $actor || $actor->isSuperAdmin()) {
            return false;
        }
        $scope = app(TenantContext::class)->current();

        return in_array($scope['organisation_id'], app(BillingAccess::class)->organisationIds($actor), true) || $actor->hasRole('branch_admin');
    }

    /**
     * The Inertia page for a screen that Admins and Agents both open (resources/js/pages).
     * A role listed in $roleFolders has its own file, admin/{screen} or agent/{screen};
     * every other role is sent the shared/{screen} page.
     */
    public function page(string $screen, array $roleFolders = []): string
    {
        $role = $this->admin() ? 'admin' : 'agent';

        return (in_array($role, $roleFolders, true) ? $role : 'shared').'/'.$screen;
    }
}
