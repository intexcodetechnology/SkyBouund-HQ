<?php

namespace App\Http\Controllers;

use App\Models\Billing\Payment;
use App\Models\Billing\Subscription;
use App\Models\User;
use App\Services\Billing\BillingAccess;
use App\Services\Billing\BillingService;
use App\Services\Billing\PlatformPresentation;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Password;
use Illuminate\Support\Str;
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
            'revenue_minor' => (int) Payment::where('status', 'paid')->where('currency', 'MYR')->where('provider', '!=', 'dummy')->sum('amount'),
            'test_receipts_minor' => (int) Payment::where('status', 'paid')->where('provider', 'dummy')->sum('amount'),
            'cancelled_subscriptions' => Subscription::where('purchase_type', 'subscription')->where('status', 'cancelled')->count(),
            'successful_payments' => Payment::where('status', 'paid')->count(),
            'monthly_verified_minor' => (int) Payment::where('status', 'paid')->where('provider', '!=', 'dummy')->where('currency', 'MYR')->where('verified_at', '>=', now()->startOfMonth())->where('verified_at', '<', now()->startOfMonth()->addMonth())->sum('amount'),
            'yearly_verified_minor' => (int) Payment::where('status', 'paid')->where('provider', '!=', 'dummy')->where('currency', 'MYR')->where('verified_at', '>=', now()->startOfYear())->where('verified_at', '<', now()->startOfYear()->addYear())->sum('amount'),
            'monthly_test_minor' => (int) Payment::where('status', 'paid')->where('provider', 'dummy')->where('currency', 'MYR')->where('verified_at', '>=', now()->startOfMonth())->where('verified_at', '<', now()->startOfMonth()->addMonth())->sum('amount'),
            'yearly_test_minor' => (int) Payment::where('status', 'paid')->where('provider', 'dummy')->where('currency', 'MYR')->where('verified_at', '>=', now()->startOfYear())->where('verified_at', '<', now()->startOfYear()->addYear())->sum('amount'),
            'profit_minor' => null,
            'users' => $db->table('users')->count(),
            'expired_subscriptions' => Subscription::where('status', 'expired')->count(),
        ], 'subscriptionStatuses' => Subscription::select('status', DB::raw('count(*) as total'))->groupBy('status')->pluck('total', 'status'),
            'recentAudit' => $db->table('billing_audit_logs as a')->leftJoin('users as u', 'u.id', '=', 'a.actor_id')->latest('a.id')->limit(6)->get(['a.id', 'a.action', 'a.actor_id', 'a.created_at', 'u.name as actor_name']),
            'trends' => $this->trends(),
        ]);
    }

    private function trends(): array
    {
        $db = DB::connection('billing');
        $start = now()->startOfMonth()->subMonths(5);
        $subscribers = $db->table('pending_organisation_registrations')->where('created_at', '>=', $start)->selectRaw("DATE_FORMAT(created_at, '%Y-%m') as month, COUNT(*) as total")->groupBy('month')->pluck('total', 'month');
        $payments = $db->table('payment_transactions')->where('status', 'paid')->where('verified_at', '>=', $start)->selectRaw("DATE_FORMAT(verified_at, '%Y-%m') as month, SUM(CASE WHEN provider = 'dummy' THEN amount ELSE 0 END) as test_total, SUM(CASE WHEN provider != 'dummy' THEN amount ELSE 0 END) as live_total")->groupBy('month')->get()->keyBy('month');

        return collect(range(0, 5))->map(function ($i) use ($start, $subscribers, $payments) {
            $month = $start->copy()->addMonths($i)->format('Y-m');

            return ['month' => $month, 'subscribers' => (int) ($subscribers[$month] ?? 0), 'live' => (int) ($payments[$month]->live_total ?? 0), 'test' => (int) ($payments[$month]->test_total ?? 0)];
        })->all();
    }

    public function directory(Request $request): Response
    {
        $section = $request->route('section');
        $data = app(PlatformPresentation::class)->directory($request, $section);
        app(BillingAccess::class)->audit($request->user()->id, 'platform.directory_viewed', metadata: ['section' => $section, 'count' => count($data['rows'])]);

        return Inertia::render('platform/directory', ['section' => $section, ...$data]);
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
            abort_unless(in_array($sub->status, ['active', 'past_due', 'suspended'], true) && $sub->period_end && $sub->period_end->isFuture(), 409, 'Only an unexpired paid subscription can be managed here.');
            abort_unless(Payment::where('subscription_id', $sub->id)->where('status', 'paid')->exists(), 409);
            if ($data['action'] === 'cancel') {
                $sub->update(['cancel_at_period_end' => true]);
            } else {
                $sub->update(['status' => $data['action'] === 'suspend' ? 'suspended' : 'active']);
            }
            app(BillingAccess::class)->audit($request->user()->id, 'platform.subscription_'.$data['action'], $sub->id, $sub->organisation_id, ['reason' => $data['reason']]);
        });

        return back()->with('success', 'Subscription updated. Scheduled cancellation retains prepaid access until period end.');
    }

    public function passwordReset(Request $r, int $user): RedirectResponse
    {
        $target = User::on('billing')->findOrFail($user);
        abort_if($target->isSuperAdmin(), 403);
        $token = Password::broker()->createToken($target);
        app(BillingService::class)->email('password-reset:'.$target->id.':'.Str::uuid(), $target->email, 'Reset your SkyBound HQ password', ['message' => 'An authorized platform administrator requested a password reset. Ignore this email if you do not need it.', 'action_url' => url(route('password.reset', ['token' => $token, 'email' => $target->email], false)), 'action_label' => 'Reset password']);
        app(BillingAccess::class)->audit($r->user()->id, 'platform.password_reset_requested', (string) $target->id);

        return back()->with('success', 'Password reset notification queued. Delivery depends on configured email service.');
    }
}
