<?php

namespace App\Services\Billing;

use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;

final class SubscriptionAccess
{
    public function check(Request $request, string $org): mixed
    {
        $workspace = DB::table('organisations')->where('id', $org)->first();
        $subscription = app(BillingAccess::class)->current($org);
        if ($request->user()->account_status !== 'active' || ! $subscription || $workspace?->workspace_status !== 'ready') {
            return redirect($request->user()->portalRole() === 'admin' ? '/billing' : '/settings/profile')->with('notice', 'An active paid subscription and a ready workspace are required. Contact your organization administrator if you cannot manage billing.');
        }
        // The Catalogue & Template page is sold as the 'tasks' plan feature.
        $feature = $request->segment(1) === 'catalogue-template' ? 'tasks' : $request->segment(1);
        // Existing membership/role provisioning paths may not exceed the purchased capacity.
        app(BillingService::class)->assertCapacity($org, app(AgentCapacity::class)->limits($subscription));
        abort_unless(($subscription->snapshot['features'][$feature] ?? false) === true, 403, 'This feature is not included in your subscription.');
        $request->attributes->set('subscription_features', $subscription->snapshot['features']);

        return null;
    }
}
