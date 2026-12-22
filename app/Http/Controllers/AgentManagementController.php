<?php

namespace App\Http\Controllers;

use App\Models\Customer;
use App\Models\Task;
use App\Models\User;
use App\Services\AgentTeam;
use App\Services\AuditLog;
use App\Services\Billing\AgentCapacity;
use App\Services\Billing\BillingAccess;
use App\Services\Billing\BillingConfiguration;
use App\Services\Billing\BillingService;
use App\Services\Tenancy\TenantContext;
use App\Services\UserCodeGenerator;
use App\Services\WorkspaceAuthority;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\URL;
use Illuminate\Support\Str;
use Illuminate\Validation\Rules\Password;
use Illuminate\Validation\ValidationException;
use Inertia\Inertia;

final class AgentManagementController extends Controller
{
    private function scope(Request $r): array
    {
        abort_unless(app(WorkspaceAuthority::class)->admin($r->user()), 403);

        return app(TenantContext::class)->current();
    }

    /** The agent must be in the Admin's team: reporting to them, directly or through a supervisor. */
    private function member(Request $r, int $agent): void
    {
        abort_unless(app(AgentTeam::class)->contains($r->user(), $agent), 404);
    }

    public function index(Request $r)
    {
        $scope = $this->scope($r);
        $org = $scope['organisation_id'];
        $current = app(BillingAccess::class)->current($org);
        $team = app(AgentTeam::class)->members($r->user());
        $db = DB::connection('billing');
        $agents = $db->table('branch_memberships as m')->join('users as u', 'u.id', '=', 'm.user_id')
            ->leftJoin('users as mg', 'mg.id', '=', 'm.manager_user_id')
            ->leftJoin('workspace_groups as g', 'g.id', '=', 'm.group_id')
            ->where('m.organisation_id', $org)->where('m.branch_id', $scope['branch_id'])->whereIn('u.id', $team)
            ->select('u.id', 'u.name', 'u.email', 'u.last_login_at', 'm.group_id', 'g.name as group_name', 'm.manager_user_id', 'mg.name as manager_name')
            ->selectRaw('COALESCE(u.user_code, u.agent_code) AS agent_code')
            ->selectRaw('COALESCE(mg.user_code, mg.agent_code) AS manager_code')
            ->selectRaw("CASE WHEN m.active = 0 THEN 'suspended' ELSE u.account_status END AS account_status")
            ->orderBy('u.name')->get();
        $customers = Customer::whereIn('assigned_user_id', $team)->groupBy('assigned_user_id')->selectRaw('assigned_user_id, COUNT(*) AS total')->pluck('total', 'assigned_user_id');
        $followUps = Task::whereIn('assigned_user_id', $team)->whereIn('status', ['open', 'in_progress'])->groupBy('assigned_user_id')->selectRaw('assigned_user_id, COUNT(*) AS total')->pluck('total', 'assigned_user_id');
        $overdue = Task::whereIn('assigned_user_id', $team)->whereIn('status', ['open', 'in_progress'])->where('due_on', '<', now()->toDateString())->groupBy('assigned_user_id')->selectRaw('assigned_user_id, COUNT(*) AS total')->pluck('total', 'assigned_user_id');
        $agents = $agents->map(fn ($a) => [...(array) $a, 'customers' => (int) ($customers[$a->id] ?? 0), 'follow_ups' => (int) ($followUps[$a->id] ?? 0), 'overdue' => (int) ($overdue[$a->id] ?? 0)]);
        $me = $r->user();
        $supervisors = collect([['id' => $me->id, 'code' => $me->user_code ?? $me->agent_code, 'name' => $me->name.' (you)']])
            ->concat($agents->where('account_status', 'active')->map(fn ($a) => ['id' => $a['id'], 'code' => $a['agent_code'], 'name' => $a['name']]))->values();

        return Inertia::render('agents/index', [
            'agents' => $agents->values(),
            'me' => ['id' => $me->id, 'code' => $me->user_code ?? $me->agent_code, 'name' => $me->name],
            'supervisors' => $supervisors,
            'usage' => $current ? app(AgentCapacity::class)->usage($current, $me->id) : null,
            'groups' => $db->table('workspace_groups')->where($scope)->orderBy('name')->get(['id', 'name']),
            'subscription' => $current?->id,
            'extraAgentMonthlyAmount' => app(BillingConfiguration::class)->get()['extra_agent_monthly_amount'] ?? null,
        ]);
    }

    public function store(Request $r)
    {
        $scope = $this->scope($r);
        $data = $r->validate(['name' => 'required|string|max:255', 'email' => 'required|email|max:255|unique:users,email', 'password' => ['required', 'confirmed', Password::min(12)->mixedCase()->numbers()->symbols()], 'group_id' => 'nullable|uuid', 'manager_user_id' => 'nullable|integer']);
        DB::connection('billing')->transaction(function () use ($r, $scope, $data) {
            $db = DB::connection('billing');
            $db->table('organisations')->where('id', $scope['organisation_id'])->lockForUpdate()->firstOrFail();
            $current = app(BillingAccess::class)->current($scope['organisation_id']);
            abort_unless($current, 403);
            if ($data['group_id'] ?? null) {
                abort_unless($db->table('workspace_groups')->where($scope)->where('id', $data['group_id'])->exists(), 422, 'Select an authorized group.');
            }
            app(AgentTeam::class)->assertSupervisor($r->user(), $data['manager_user_id'] ?? null);
            // The agent takes a shared seat, or an extra seat of the Admin they will report to.
            $usage = app(AgentCapacity::class)->usage($current, (int) ($data['manager_user_id'] ?? $r->user()->id));
            abort_unless($usage['available'] > 0, 422, 'No seat is available for this agent. Purchase another slot, or ask the Super Admin for extra seats, before creating an agent.');
            $agent = User::on('billing')->make(['name' => $data['name'], 'email' => mb_strtolower($data['email']), 'password' => $data['password']]);
            $code = app(UserCodeGenerator::class)->next('agent', 'billing');
            $agent->forceFill(['user_code' => $code, 'agent_code' => $code, 'password_change_required' => true, 'account_status' => 'active'])->save();
            $db->table('branch_memberships')->insert([...$scope, 'user_id' => $agent->id, 'active' => true, 'group_id' => $data['group_id'] ?? null, 'manager_user_id' => $data['manager_user_id'] ?? $r->user()->id, 'created_at' => now(), 'updated_at' => now()]);
            $db->table('organisation_members')->insert(['organisation_id' => $scope['organisation_id'], 'user_id' => $agent->id, 'is_admin' => false, 'active' => true, 'created_at' => now(), 'updated_at' => now()]);
            $role = $db->table('roles')->where('organisation_id', $scope['organisation_id'])->where('name', 'agent')->first();
            $roleId = $role?->id ?? $db->table('roles')->insertGetId(['organisation_id' => $scope['organisation_id'], 'name' => 'agent', 'guard_name' => 'web', 'created_at' => now(), 'updated_at' => now()]);
            $names = ['dashboard.view', 'customers.view', 'customers.create', 'customers.update', 'tasks.view', 'products.view', 'products.manage', 'reports.view'];
            foreach ($db->table('permissions')->whereIn('name', $names)->pluck('id') as $id) {
                $db->table('role_has_permissions')->insertOrIgnore(['role_id' => $roleId, 'permission_id' => $id]);
            }
            $db->table('model_has_roles')->insert(['organisation_id' => $scope['organisation_id'], 'role_id' => $roleId, 'model_type' => $agent->getMorphClass(), 'model_id' => $agent->id]);
            app(BillingAccess::class)->audit($r->user()->id, 'agent.created', (string) $agent->id, $scope['organisation_id']);
            $url = URL::temporarySignedRoute('verification.verify', now()->addMinutes(60), ['id' => $agent->id, 'hash' => sha1($agent->email)]);
            app(BillingService::class)->email('agent.verification:'.$agent->id, $agent->email, 'Verify your SkyBound HQ email', ['message' => 'Verify your email and change your temporary password before accessing your workspace.', 'action_url' => $url, 'action_label' => 'Verify email']);
        }, 3);

        return back()->with('success', 'Agent created. The agent must change the temporary password and verify their email.');
    }

    public function status(Request $r, int $agent)
    {
        $scope = $this->scope($r);
        $data = $r->validate(['status' => 'required|in:active,suspended']);
        DB::connection('billing')->transaction(function () use ($r, $scope, $agent, $data) {
            $db = DB::connection('billing');
            $this->member($r, $agent);
            $user = User::on('billing')->whereKey($agent)->lockForUpdate()->firstOrFail();
            abort_unless($user->agent_code && ! $user->isSuperAdmin(), 403);
            if ($db->table('branch_memberships')->where('user_id', $agent)->count() === 1) {
                $user->forceFill(['account_status' => $data['status']])->save();
            }
            $db->table('branch_memberships')->where($scope)->where('user_id', $agent)->update(['active' => $data['status'] === 'active', 'updated_at' => now()]);
            app(BillingAccess::class)->audit($r->user()->id, 'agent.status_changed', (string) $agent, $scope['organisation_id'], ['status' => $data['status']]);
        });

        return back()->with('success', 'Agent access updated.');
    }

    public function update(Request $r, int $agent)
    {
        $scope = $this->scope($r);
        $data = $r->validate(['name' => 'required|string|max:255', 'group_id' => 'nullable|uuid', 'manager_user_id' => 'nullable|integer']);
        DB::connection('billing')->transaction(function () use ($r, $scope, $agent, $data) {
            $db = DB::connection('billing');
            $this->member($r, $agent);
            $db->table('organisations')->where('id', $scope['organisation_id'])->lockForUpdate()->firstOrFail();
            $capacity = app(AgentCapacity::class);
            $current = app(BillingAccess::class)->current($scope['organisation_id']);
            $before = $capacity->overflow($capacity->seats($scope['organisation_id'], $current));
            $target = User::on('billing')->whereKey($agent)->lockForUpdate()->firstOrFail();
            abort_unless($target->agent_code && ! $target->isSuperAdmin(), 403);
            if ($data['group_id'] ?? null) {
                abort_unless($db->table('workspace_groups')->where($scope)->where('id', $data['group_id'])->exists(), 422);
            }
            app(AgentTeam::class)->assertSupervisor($r->user(), $data['manager_user_id'] ?? null, $agent);
            $target->forceFill(['name' => $data['name']])->save();
            $db->table('branch_memberships')->where($scope)->where('user_id', $agent)->update(['group_id' => $data['group_id'] ?? null, 'manager_user_id' => $data['manager_user_id'] ?? $r->user()->id, 'updated_at' => now()]);
            if ($capacity->overflow($capacity->seats($scope['organisation_id'], $current)) > $before) {
                throw ValidationException::withMessages(['manager_user_id' => 'No seat is available under this supervisor. The agent is using an extra seat that belongs to their current Admin.']);
            }
            app(BillingAccess::class)->audit($r->user()->id, 'agent.updated', (string) $agent, $scope['organisation_id'], ['fields' => array_keys($data)]);
        });

        return back()->with('success', 'Agent profile and assignment updated.');
    }

    public function remind(Request $r, int $agent)
    {
        $scope = $this->scope($r);
        $data = $r->validate(['customer_id' => 'required|uuid', 'title' => 'required|string|max:200', 'due_on' => 'required|date_format:Y-m-d']);
        $this->member($r, $agent);
        abort_unless(DB::table('branch_memberships')->where($scope)->where('user_id', $agent)->where('active', true)->exists(), 422, 'Reactivate the agent before assigning a reminder.');
        $customer = Customer::whereKey($data['customer_id'])->where('assigned_user_id', $agent)->firstOrFail();
        $lead = $customer->leads()->first();
        abort_unless($lead, 422, 'The customer needs an existing lead before scheduling a follow-up.');
        $task = Task::create(['lead_id' => $lead->id, 'assigned_user_id' => $agent, 'title' => $data['title'], 'due_on' => $data['due_on'], 'status' => 'open']);
        app(AuditLog::class)->record($r->user()->id, 'task.created', 'task', $task->id);

        return back()->with('success', 'Follow-up reminder assigned to the agent.');
    }

    public function customers(Request $r, int $agent)
    {
        $scope = $this->scope($r);
        $this->member($r, $agent);
        $customers = Customer::where('assigned_user_id', $agent)->with(['leads' => fn ($q) => $q->latest()])->orderBy('display_name')->limit(200)->get(['id', 'display_name', 'phone', 'lifecycle_status']);
        $outcomes = config('crm.outcomes');

        return response()->json($customers->map(fn ($c) => ['id' => $c->id, 'display_name' => $c->display_name, 'phone' => $c->phone, 'status' => config('crm.lifecycle')[$c->lifecycle_status] ?? $c->lifecycle_status, 'outcome' => $outcomes[$c->leads->first()?->action_status] ?? null, 'can_remind' => $c->leads->isNotEmpty()]));
    }

    public function group(Request $r)
    {
        $scope = $this->scope($r);
        $name = $r->validate(['name' => 'required|string|max:120'])['name'];
        DB::connection('billing')->table('workspace_groups')->insert(['id' => (string) Str::uuid(), ...$scope, 'name' => $name, 'created_at' => now(), 'updated_at' => now()]);
        app(BillingAccess::class)->audit($r->user()->id, 'group.created', null, $scope['organisation_id']);

        return back()->with('success', 'Group created.');
    }

    public function resetPassword(Request $r, int $agent)
    {
        $scope = $this->scope($r);
        $this->member($r, $agent);
        $target = User::on('billing')->whereKey($agent)->firstOrFail();
        abort_unless($target->agent_code && ! $target->isSuperAdmin(), 403);
        $token = \Illuminate\Support\Facades\Password::broker()->createToken($target);
        app(BillingService::class)->email('agent-password-reset:'.$target->id.':'.Str::uuid(), $target->email, 'Reset your SkyBound HQ password', ['message' => 'Your workspace administrator requested a password reset.', 'action_url' => url(route('password.reset', ['token' => $token, 'email' => $target->email], false)), 'action_label' => 'Reset password']);
        app(BillingAccess::class)->audit($r->user()->id, 'agent.password_reset_requested', (string) $agent, $scope['organisation_id']);

        return back()->with('success', 'Password reset notification queued.');
    }

    public function assignCustomer(Request $r, string $customer)
    {
        $scope = $this->scope($r);
        $data = $r->validate(['assigned_user_id' => 'required|integer']);
        abort_unless(DB::table('branch_memberships')->where($scope)->where('active', true)->where('user_id', $data['assigned_user_id'])->exists(), 422, 'Select an active agent in this branch.');
        $target = (int) $data['assigned_user_id'];
        abort_if($target !== $r->user()->id && User::whereKey($target)->whereNotNull('agent_code')->exists() && ! app(AgentTeam::class)->contains($r->user(), $target), 422, 'Select an agent in your team.');
        $model = Customer::findOrFail($customer);
        $model->assigned_user_id = $data['assigned_user_id'];
        $model->save();
        app(AuditLog::class)->record($r->user()->id, 'customer.assigned', 'customer', $customer, ['assigned_user_id' => $data['assigned_user_id']]);

        return back()->with('success', 'Customer assignment updated.');
    }

    public function purchase(Request $r)
    {
        $scope = $this->scope($r);
        $data = $r->validate(['quantity' => 'required|integer|min:1|max:1000', 'confirm' => 'sometimes|boolean']);
        $parent = app(BillingAccess::class)->current($scope['organisation_id']);
        abort_unless($parent, 409);
        $quote = app(AgentCapacity::class)->quote($parent, $data['quantity']);
        if (! $r->boolean('confirm')) {
            return response()->json($quote);
        }
        $order = app(AgentCapacity::class)->checkout($r->user(), $parent, $data['quantity']);

        return redirect('/checkout/'.$order->id);
    }
}
