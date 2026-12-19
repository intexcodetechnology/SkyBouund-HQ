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
}
