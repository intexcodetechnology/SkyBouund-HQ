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
use Illuminate\Validation\Rules\Password as PasswordRule;
use Illuminate\Validation\ValidationException;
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

        return Inertia::render('platform/directory', ['section' => $section, ...$data,
            'workspaces' => $section === 'Users' ? app(PlatformPresentation::class)->workspaces() : []]);
    }

    /** Add an Admin to an existing workspace branch. */
    public function storeUser(Request $request): RedirectResponse
    {
        $data = $request->validate([
            'name' => 'required|string|max:255',
            'email' => 'required|string|lowercase|email|max:255|unique:billing.users,email',
            'organisation_id' => 'required|uuid',
            'branch_id' => 'required|uuid',
            'password' => ['required', 'string', Password::default(), 'confirmed'],
        ]);
        $user = DB::connection('billing')->transaction(function () use ($request, $data) {
            $db = DB::connection('billing');
            $organisation = $db->table('organisations')->where('id', $data['organisation_id'])->lockForUpdate()->first();
            if (! $organisation || $organisation->workspace_status === 'suspended') {
                throw ValidationException::withMessages(['organisation_id' => 'Choose an organization that is not suspended.']);
            }
            if (! $db->table('branches')->where('organisation_id', $organisation->id)->where('id', $data['branch_id'])->exists()) {
                throw ValidationException::withMessages(['branch_id' => 'Choose a branch that belongs to this organization.']);
            }
            $seats = app(PlatformPresentation::class)->seats($organisation->id);
            if ($seats['limit'] !== null && $seats['used'] >= $seats['limit']) {
                throw ValidationException::withMessages(['organisation_id' => "All {$seats['limit']} accounts for this organization are in use. Add extra seats first."]);
            }
            $user = new User(['name' => $data['name'], 'email' => $data['email'], 'password' => $data['password']]);
            $user->setConnection('billing');
            $user->forceFill(['account_status' => 'active'])->save();
            $db->table('organisation_members')->insert(['organisation_id' => $organisation->id, 'user_id' => $user->id, 'is_admin' => true, 'active' => true, 'created_at' => now(), 'updated_at' => now()]);
            $db->table('branch_memberships')->insert(['organisation_id' => $organisation->id, 'branch_id' => $data['branch_id'], 'user_id' => $user->id, 'active' => true, 'created_at' => now(), 'updated_at' => now()]);
            $db->table('model_has_roles')->insert(['organisation_id' => $organisation->id, 'role_id' => $this->workspaceRoleId($organisation->id, 'organization_admin'), 'model_type' => $user->getMorphClass(), 'model_id' => $user->id]);
            app(BillingAccess::class)->audit($request->user()->id, 'platform.user_created', (string) $user->id, $organisation->id, ['role' => 'admin', 'branch_id' => $data['branch_id']]);

            return $user;
        });
        // The new owner of this address confirms it before the workspace opens.
        $user->sendEmailVerificationNotification();

        return back()->with('flash_title', 'Admin added')
            ->with('success', "{$user->name} can sign in after verifying {$user->email}.");
    }

    /** Set the extra paid accounts a workspace may have on top of its plan's user limit. */
    public function seats(Request $request, string $organisation): RedirectResponse
    {
        $data = $request->validate(['extra_user_seats' => 'required|integer|min:0|max:100000', 'reason' => 'required|string|max:2000']);
        $name = DB::connection('billing')->transaction(function () use ($request, $organisation, $data) {
            $db = DB::connection('billing');
            $org = $db->table('organisations')->where('id', $organisation)->lockForUpdate()->first();
            abort_unless($org, 404);
            $seats = app(PlatformPresentation::class)->seats($organisation);
            if ($seats['limit'] !== null && $seats['used'] > $seats['plan_users'] + $data['extra_user_seats']) {
                throw ValidationException::withMessages(['extra_user_seats' => "{$seats['used']} accounts are in use. Delete accounts before reducing seats below that."]);
            }
            $db->table('organisations')->where('id', $organisation)->update(['extra_user_seats' => $data['extra_user_seats'], 'updated_at' => now()]);
            app(BillingAccess::class)->audit($request->user()->id, 'platform.extra_seats_changed', $organisation, $organisation, ['from' => (int) $org->extra_user_seats, 'to' => $data['extra_user_seats'], 'reason' => $data['reason']]);

            return $org->name;
        });

        return back()->with('flash_title', 'Seats updated')->with('success', "{$name} now has {$data['extra_user_seats']} extra account(s) on top of its plan.");
    }

    /** Find the organisation's role, creating it with full workspace permissions if it is missing. */
    private function workspaceRoleId(string $organisation, string $name): int
    {
        $db = DB::connection('billing');
        if ($id = $db->table('roles')->where('organisation_id', $organisation)->where('name', $name)->where('guard_name', 'web')->value('id')) {
            return $id;
        }
        $id = $db->table('roles')->insertGetId(['organisation_id' => $organisation, 'name' => $name, 'guard_name' => 'web', 'created_at' => now(), 'updated_at' => now()]);
        foreach ($db->table('permissions')->where('guard_name', 'web')->pluck('id') as $permission) {
            $db->table('role_has_permissions')->insert(['role_id' => $id, 'permission_id' => $permission]);
        }

        return $id;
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
            if ($db->table('pending_organisation_registrations')->where('user_id', $target->id)->exists()) {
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
