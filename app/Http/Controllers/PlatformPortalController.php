<?php

namespace App\Http\Controllers;

use App\Models\Billing\Payment;
use App\Models\Billing\Subscription;
use App\Models\User;
use App\Services\Billing\AgentCapacity;
use App\Services\Billing\BillingAccess;
use App\Services\Billing\BillingService;
use App\Services\Billing\PlatformPresentation;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Password;
use Illuminate\Support\Str;
use Illuminate\Validation\ValidationException;
use Inertia\Inertia;
use Inertia\Response;

final class PlatformPortalController extends Controller
{
    public function overview(Request $request): Response
    {
        $db = DB::connection('billing');
        app(BillingAccess::class)->audit($request->user()->id, 'platform.overview_viewed');

        return Inertia::render('super-admin/overview', ['metrics' => [
            'subscribers' => $db->table('pending_organisation_registrations')->count(),
            'organizations' => $db->table('organisations')->where('workspace_status', '!=', 'deleted')->count(),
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
            'users' => $db->table('users')->where('account_status', '!=', 'deleted')->count(),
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

        return Inertia::render('super-admin/users', ['section' => $section, ...$data,
            'workspaces' => $section === 'Users' ? app(PlatformPresentation::class)->workspaces() : []]);
    }

    /**
     * Set the extra paid seats one Admin holds for their own agents. Without an Admin, only extra
     * seats that nobody holds can be reduced; they stay shared until then.
     */
    public function seats(Request $request, string $organisation): RedirectResponse
    {
        $data = $request->validate(['admin_user_id' => 'nullable|integer', 'extra_user_seats' => 'required|integer|min:0|max:100000', 'reason' => 'required|string|max:2000']);
        $message = DB::connection('billing')->transaction(function () use ($request, $organisation, $data) {
            $db = DB::connection('billing');
            $org = $db->table('organisations')->where('id', $organisation)->where('workspace_status', '!=', 'deleted')->lockForUpdate()->first();
            abort_unless($org, 404);
            $capacity = app(AgentCapacity::class);
            $current = app(BillingAccess::class)->current($organisation);
            $before = $capacity->seats($organisation, $current);
            $adminId = isset($data['admin_user_id']) ? (int) $data['admin_user_id'] : null;
            $admin = $adminId ? ($before['admins'][$adminId] ?? null) : null;
            $to = (int) $data['extra_user_seats'];
            $from = $admin ? $admin['extra'] : $before['unassigned'];
            if (! $admin && ($adminId || $to > $from)) {
                throw ValidationException::withMessages(['admin_user_id' => 'Choose the Admin in this organization who gets the extra seats.']);
            }
            $db->table('organisations')->where('id', $organisation)->update(['extra_user_seats' => max(0, $before['extra'] + $to - $from), 'updated_at' => now()]);
            if ($admin) {
                $member = ['organisation_id' => $organisation, 'user_id' => $adminId];
                // Older Admins may only have a branch role. This row holds seats and grants no authority.
                $db->table('organisation_members')->insertOrIgnore([...$member, 'is_admin' => false, 'active' => true, 'created_at' => now(), 'updated_at' => now()]);
                $db->table('organisation_members')->where($member)->update(['extra_user_seats' => $to, 'updated_at' => now()]);
            }
            if ($to < $from && $capacity->overflow($capacity->seats($organisation, $current)) > $capacity->overflow($before)) {
                throw ValidationException::withMessages(['extra_user_seats' => 'These seats are in use. Delete accounts before reducing them this far.']);
            }
            app(BillingAccess::class)->audit($request->user()->id, 'platform.extra_seats_changed', $organisation, $organisation, ['admin_user_id' => $adminId, 'from' => $from, 'to' => $to, 'reason' => $data['reason']]);

            return $admin ? "{$admin['name']} now has {$to} extra seat(s) for their agents in {$org->name}." : "{$org->name} now has {$to} shared extra seat(s).";
        });

        return back()->with('flash_title', 'Seats updated')->with('success', $message);
    }

    /**
     * Delete an Admin, Manager or Agent account. Audit, billing and CRM records keep foreign keys
     * to the user, so the row is retained as a closed, unusable account rather than removed.
     */
    public function destroyUser(Request $request, int $user): RedirectResponse
    {
        $data = $request->validate(['reason' => 'required|string|max:2000']);
        $name = DB::connection('billing')->transaction(function () use ($request, $user, $data) {
            $db = DB::connection('billing');
            $target = User::on('billing')->whereKey($user)->where('account_status', '!=', 'deleted')->lockForUpdate()->firstOrFail();
            abort_if($target->isSuperAdmin() || $target->id === $request->user()->id, 403, 'The Super Admin account cannot be deleted.');
            $roles = $db->table('model_has_roles as m')->join('roles as r', 'r.id', '=', 'm.role_id')
                ->where('m.model_id', $target->id)->where('m.model_type', $target->getMorphClass())->pluck('r.name');
            abort_unless($roles->intersect(array_merge(...array_values(PlatformPresentation::WORKSPACE_ROLES)))->isNotEmpty(), 422, 'Only Admin, Manager and Agent accounts can be deleted.');
            if ($db->table('pending_organisation_registrations as r')->leftJoin('organisations as o', 'o.id', '=', 'r.organisation_id')->where('r.user_id', $target->id)
                ->where(fn ($q) => $q->whereNull('o.id')->orWhere('o.workspace_status', '!=', 'deleted'))->exists()) {
                throw ValidationException::withMessages(['reason' => 'This Admin owns the workspace subscription. Cancel or transfer the subscription before deleting the owner.']);
            }
            $organisations = $db->table('branch_memberships')->where('user_id', $target->id)->distinct()->pluck('organisation_id');
            $db->table('branch_memberships')->where('user_id', $target->id)->update(['active' => false, 'updated_at' => now()]);
            $db->table('organisation_members')->where('user_id', $target->id)->update(['active' => false, 'updated_at' => now()]);
            $db->table('model_has_roles')->where('model_id', $target->id)->where('model_type', $target->getMorphClass())->delete();
            // Release the email address for reuse and make the account impossible to sign in to.
            $target->forceFill(['account_status' => 'deleted', 'email' => 'deleted-'.$target->id.'-'.Str::lower(Str::random(8)).'@deleted.invalid',
                'password' => Str::random(64), 'remember_token' => null])->save();
            app(BillingAccess::class)->audit($request->user()->id, 'platform.user_deleted', (string) $target->id, $organisations->first(), ['roles' => $roles->values()->all(), 'reason' => $data['reason']]);

            return $target->name;
        });

        return back()->with('flash_title', 'Account deleted')->with('success', "{$name} has been deleted and can no longer sign in.");
    }

    /**
     * Delete an organisation. Invoices, payments, CRM and audit records keep foreign keys to it, so
     * the row is retained as a closed workspace that nobody can open, renew or reactivate.
     */
    public function destroyOrganisation(Request $request, string $organisation): RedirectResponse
    {
        $data = $request->validate(['reason' => 'required|string|max:2000']);
        $name = DB::connection('billing')->transaction(function () use ($request, $organisation, $data) {
            $db = DB::connection('billing');
            $org = $db->table('organisations')->where('id', $organisation)->where('workspace_status', '!=', 'deleted')->lockForUpdate()->first();
            abort_unless($org !== null, 404);
            $orders = Subscription::where('organisation_id', $organisation)->lockForUpdate()->pluck('id');
            $unsettled = fn () => Payment::whereIn('subscription_id', $orders)->whereIn('status', ['pending', 'processing']);
            if ($unsettled()->where('provider', '!=', 'dummy')->exists()) {
                throw ValidationException::withMessages(['reason' => 'This organization has a payment waiting for review. Approve or reject it on the Payments page first.']);
            }
            $unsettled()->update(['status' => 'cancelled']);
            Subscription::whereIn('id', $orders)->whereIn('status', ['active', 'past_due', 'suspended', 'pending_payment', 'pending_registration', 'pending_verification'])->update(['status' => 'cancelled']);
            foreach (['branch_memberships', 'organisation_members'] as $table) {
                $db->table($table)->where('organisation_id', $organisation)->update(['active' => false, 'updated_at' => now()]);
            }
            $db->table('organisations')->where('id', $organisation)->update(['workspace_status' => 'deleted', 'updated_at' => now()]);
            app(BillingAccess::class)->audit($request->user()->id, 'platform.organisation_deleted', $organisation, $organisation, ['name' => $org->name, 'reason' => $data['reason']]);

            return $org->name;
        });

        return back()->with('flash_title', 'Organization deleted')->with('success', "{$name} has been deleted. Its members can no longer open the workspace.");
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
