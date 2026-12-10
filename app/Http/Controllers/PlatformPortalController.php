<?php

namespace App\Http\Controllers;

use App\Models\Billing\Payment;
use App\Models\Billing\Subscription;
use App\Models\User;
use App\Services\Billing\BillingAccess;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Inertia\Inertia;
use Inertia\Response;

final class PlatformPortalController extends Controller
{
    public function overview(Request $request): Response
    {
        $db = DB::connection('billing');
        app(BillingAccess::class)->audit($request->user()->id, 'platform.overview_viewed');

        return Inertia::render('platform/overview', ['metrics' => [
            'subscribers' => $db->table('pending_organisation_registrations')->count(),
            'organizations' => $db->table('organisations')->count(),
            'active_subscriptions' => Subscription::where('status', 'active')->where('period_start', '<=', now())->where('period_end', '>', now())->whereExists(fn ($q) => $q->selectRaw('1')->from('payment_transactions')->whereColumn('payment_transactions.subscription_id', 'subscriptions.id')->where('payment_transactions.status', 'paid'))->count(),
            'pending_payments' => Payment::whereIn('status', ['pending', 'processing'])->count(),
            'revenue_minor' => (int) Payment::where('status', 'paid')->where('currency', 'MYR')->sum('amount'),
            'users' => $db->table('users')->whereNull('platform_role')->count(),
        ], 'subscriptionStatuses' => Subscription::select('status', DB::raw('count(*) as total'))->groupBy('status')->pluck('total', 'status'),
            'recentAudit' => $db->table('billing_audit_logs')->latest('id')->limit(8)->get(['id', 'action', 'actor_id', 'created_at'])]);
    }

    public function directory(Request $request): Response
    {
        $data = $request->validate(['page' => 'nullable|integer|min:1|max:1000000', 'search' => 'nullable|string|max:150']);
        $page = (int) ($data['page'] ?? 1);
        $search = $data['search'] ?? '';
        $section = $request->route('section');
        $query = DB::connection('billing')->table('users as u')->leftJoin('pending_organisation_registrations as reg', 'reg.user_id', '=', 'u.id')
            ->leftJoin('organisations as org', 'org.id', '=', 'reg.organisation_id');
        if ($section === 'Subscribers') {
            $query->whereNotNull('reg.id');
        }
        if ($search !== '') {
            $query->where(fn ($q) => $q->where('u.name', 'like', '%'.addcslashes($search, '%_\\').'%')->orWhere('u.email', 'like', '%'.addcslashes($search, '%_\\').'%')->orWhere('reg.company_name', 'like', '%'.addcslashes($search, '%_\\').'%'));
        }
        $total = (clone $query)->count();
        $rows = $query->select('u.id', 'u.name', 'u.email', 'u.account_status', 'u.platform_role', 'reg.company_name', 'reg.organisation_id', 'org.workspace_status')->orderBy('u.id')->offset(($page - 1) * 30)->limit(30)->get();
        app(BillingAccess::class)->audit($request->user()->id, 'platform.directory_viewed', metadata: ['section' => $section, 'count' => $rows->count()]);

        return Inertia::render('platform/directory', ['section' => $section, 'rows' => $rows, 'page' => $page, 'hasMore' => $total > $page * 30, 'search' => $search]);
    }

    public function user(Request $request, int $user): RedirectResponse
    {
        $data = $request->validate(['status' => 'required|in:active,suspended', 'reason' => 'required|string|max:2000']);
        DB::connection('billing')->transaction(function () use ($request, $user, $data) {
            $target = User::on('billing')->whereKey($user)->lockForUpdate()->firstOrFail();
            abort_if($target->isSuperAdmin() || $target->id === $request->user()->id, 403, 'Platform owner accounts cannot be modified through subscriber management.');
            $status = $data['status'] === 'active' && ! $target->hasVerifiedEmail() ? 'pending_verification' : $data['status'];
            $target->forceFill(['account_status' => $status])->save();
            app(BillingAccess::class)->audit($request->user()->id, 'platform.user_status_changed', (string) $target->id, metadata: ['status' => $status, 'reason' => $data['reason']]);
        });

        return back()->with('success', 'Subscriber account status updated. Verification, membership and paid access checks still apply.');
    }

    public function subscription(Request $request, string $subscription): RedirectResponse
    {
        $data = $request->validate(['action' => 'required|in:suspend,reactivate,cancel', 'reason' => 'required|string|max:2000']);
        DB::connection('billing')->transaction(function () use ($request, $subscription, $data) {
            $sub = Subscription::whereKey($subscription)->lockForUpdate()->firstOrFail();
            abort_unless(in_array($sub->status, ['active', 'past_due'], true) && $sub->period_end && $sub->period_end->isFuture(), 409, 'Only an unexpired paid subscription can be managed here.');
            abort_unless(Payment::where('subscription_id', $sub->id)->where('status', 'paid')->exists(), 409);
            if ($data['action'] === 'cancel') {
                $sub->update(['cancel_at_period_end' => true]);
            } else {
                $sub->update(['status' => $data['action'] === 'suspend' ? 'past_due' : 'active']);
            }
            app(BillingAccess::class)->audit($request->user()->id, 'platform.subscription_'.$data['action'], $sub->id, $sub->organisation_id, ['reason' => $data['reason']]);
        });

        return back()->with('success', 'Subscription updated. Scheduled cancellation retains prepaid access until period end.');
    }
}
