<?php

namespace App\Http\Middleware;

use App\Models\Billing\Registration;
use App\Services\Billing\BillingAccess;
use App\Services\Billing\SubscriptionAccess;
use App\Services\Tenancy\TenantTransaction;
use App\Services\WorkspacePreferences;
use Closure;
use Illuminate\Http\Exceptions\HttpResponseException;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Spatie\Permission\PermissionRegistrar;

final class UseTenantWorkspace
{
    public function handle(Request $request, Closure $next, string $context = 'required'): mixed
    {
        $actor = $request->user();
        $navigationOnly = $context === 'navigation';
        // Account settings remain available without a paid workspace, including to owners.
        // Eligible subscribers receive the same membership and permission context as CRM pages.
        if ($navigationOnly && ($actor->isSuperAdmin() || $actor->account_status !== 'active' || ! $actor->hasVerifiedEmail())) {
            return $next($request);
        }
        if ($actor->isSuperAdmin()) {
            if ($request->is('dashboard')) {
                return redirect('/platform');
            }
            app(BillingAccess::class)->audit($actor->id, 'platform.crm_access_denied', metadata: ['path' => $request->path()]);
            abort(403, 'Platform authority does not grant access to subscriber CRM records. Use an explicitly authorized support procedure.');
        }
        // This is the only unscoped lookup: memberships are restricted to the authenticated identity.
        $memberships = DB::table('branch_memberships as m')->join('branches as b', 'b.id', '=', 'm.branch_id')
            ->join('organisations as o', 'o.id', '=', 'm.organisation_id')
            ->where('m.user_id', $actor->id)->where('m.active', true)
            ->select('m.branch_id', 'm.organisation_id', 'b.name as branch_name', 'o.name as organisation_name', 'o.workspace_status')
            ->orderBy('b.name')->get();
        $preferences = app(WorkspacePreferences::class);
        $authorizedMemberships = $memberships;
        $orgSettings = [];
        $memberships = $memberships->filter(function ($membership) use ($preferences, &$orgSettings) {
            $orgSettings[$membership->organisation_id] ??= $preferences->all($membership->organisation_id);
            $membership->branch_name = $orgSettings[$membership->organisation_id]['workspace']['branches'][$membership->branch_id]['name'] ?? $membership->branch_name;

            return $orgSettings[$membership->organisation_id]['workspace']['branches'][$membership->branch_id]['active'] ?? true;
        })->values();
        $selected = $request->session()->get('active_branch_id');
        $membership = $selected ? $memberships->firstWhere('branch_id', $selected) : $memberships->first();
        // Only an authorized branch that was subsequently deactivated may fall back.
        // A foreign or revoked selector must retain the existing access denial.
        if (! $membership && $selected && $authorizedMemberships->contains('branch_id', $selected)) {
            $request->session()->forget('active_branch_id');
            $membership = $memberships->first();
        }
        if (! $membership) {
            if ($navigationOnly) {
                return $next($request);
            }
            $request->session()->forget('active_branch_id');
            if (Registration::where('user_id', $actor->id)->exists()) {
                return redirect('/billing/checkout');
            }
            abort(403, 'No authorised branch is available. Contact your administrator.');
        }

        $navigationSubscription = $navigationOnly ? app(BillingAccess::class)->current($membership->organisation_id) : null;
        if ($navigationOnly && (! $navigationSubscription || $membership->workspace_status !== 'ready')) {
            return $next($request);
        }

        return app(TenantTransaction::class)->run($actor, $membership->branch_id, function () use ($request, $next, $actor, $membership, $memberships, $navigationOnly, $navigationSubscription, $preferences) {
            $registrar = app(PermissionRegistrar::class);
            $registrar->setPermissionsTeamId($membership->organisation_id);
            $actor->unsetRelation('roles')->unsetRelation('permissions');
            try {
                if ($navigationOnly) {
                    $request->attributes->set('subscription_features', $navigationSubscription->snapshot['features'] ?? []);
                } elseif ($blocked = app(SubscriptionAccess::class)->check($request, $membership->organisation_id)) {
                    return $blocked;
                }
                $request->attributes->set('workspace', [
                    'organisation' => $membership->organisation_name, 'branch' => $membership->branch_name,
                    'branch_id' => $membership->branch_id, 'branches' => $memberships,
                    'regional' => $preferences->section($membership->organisation_id, 'regional'),
                    'roles' => $actor->getRoleNames()->map(fn ($role) => match ($role) {
                        'System Admin', 'HQ Admin' => 'organization_admin', 'Branch Manager' => 'branch_admin', 'Agent' => 'agent', default => $role
                    })->unique()->values(), 'permissions' => $actor->getAllPermissions()->pluck('name')->filter(function ($permission) use ($request) {
                        $feature = explode('.', $permission)[0];
                        if ($feature === 'settings') {
                            $feature = 'system-settings';
                        }

                        return $request->attributes->get('subscription_features')[$feature] ?? false;
                    })->values(),
                ]);
                $response = $next($request);
                if ($response->getStatusCode() >= 400) {
                    // Laravel's inner HTTP pipeline may already have rendered an exception.
                    // Rethrow its response so the enclosing transaction still rolls back.
                    throw new HttpResponseException($response);
                }
                $response->headers->set('Cache-Control', 'private, no-store');

                return $response;
            } finally {
                $registrar->setPermissionsTeamId(null);
                $actor->unsetRelation('roles')->unsetRelation('permissions');
            }
        }, lockMembership: $context !== 'configuration');
    }
}
