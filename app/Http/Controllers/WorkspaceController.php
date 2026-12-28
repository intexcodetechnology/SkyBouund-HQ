<?php

namespace App\Http\Controllers;

use App\Models\AgentReminder;
use App\Models\Customer;
use App\Models\Lead;
use App\Models\ProductModel;
use App\Models\Task;
use App\Models\WhatsAppTemplate;
use App\Services\AgentTeam;
use App\Services\AuditLog;
use App\Services\Billing\AgentCapacity;
use App\Services\Billing\BillingAccess;
use App\Services\Tenancy\TenantContext;
use App\Services\WorkspaceAuthority;
use App\Services\WorkspacePreferences;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Inertia\Inertia;
use Inertia\Response;

class WorkspaceController extends Controller
{
    public function dashboard(Request $request): Response
    {
        abort_unless($request->user()->can('dashboard.view'), 403);
        $taskQuery = Task::query()->when(! $request->user()->can('tasks.manage'), fn ($q) => $q->where('assigned_user_id', $request->user()->id));
        $scope = app(TenantContext::class)->current();
        $subscription = app(BillingAccess::class)->current($scope['organisation_id']);

        // A live refresh of the open dashboard is not another visit.
        if (! $request->header('X-Inertia-Partial-Data')) {
            app(AuditLog::class)->record($request->user()->id, 'dashboard.viewed', 'dashboard');
        }

        $user = $request->user();
        $shared = [
            'outcomes' => fn () => Lead::whereHas('customer')->select('action_status', DB::raw('count(*) as total'))->groupBy('action_status')->pluck('total', 'action_status'),
            'reminders' => fn () => (clone $taskQuery)->with('lead.customer')->whereIn('status', ['open', 'in_progress'])->orderBy('due_on')->limit(8)->get(),
            'outcomeLabels' => config('crm.outcomes'),
            // Customers that can be called now: not Do Not Call, latest outcome still open.
            'callQueue' => fn () => [
                'ready' => Customer::where('do_not_call', false)
                    ->whereHas('leads', fn ($q) => $q->whereIn('action_status', ['new', 'no_answer', 'callback', 'follow_up']))
                    ->count(),
                'connected' => false,
            ],
        ];

        // Admins and agents have separate dashboards (pages/admin/dashboard.tsx and pages/agent/dashboard.tsx), each sent only its own data.
        if (app(WorkspaceAuthority::class)->admin($user)) {
            return Inertia::render('admin/dashboard', [
                ...$shared,
                'metrics' => fn () => [
                    'customers' => Customer::count(), 'closed' => Lead::whereHas('customer')->where('action_status', 'closed')->count(),
                    'follow_up' => (clone $taskQuery)->whereIn('status', ['open', 'in_progress'])->count(),
                    'completed_follow_up' => (clone $taskQuery)->where('status', 'completed')->count(),
                    'available_slots' => $subscription ? app(AgentCapacity::class)->usage($subscription, $user->id)['available'] : 0,
                    'active_agents' => DB::table('branch_memberships as m')->join('users as u', 'u.id', '=', 'm.user_id')->where('m.organisation_id', $scope['organisation_id'])->where('m.branch_id', $scope['branch_id'])->where('m.active', true)->whereNotNull('u.agent_code')->where('u.account_status', 'active')->count(),
                    'total_agents' => DB::table('branch_memberships as m')->join('users as u', 'u.id', '=', 'm.user_id')->where('m.organisation_id', $scope['organisation_id'])->where('m.branch_id', $scope['branch_id'])->whereNotNull('u.agent_code')->count(),
                ],
                // Reminders sent to the Admin's agents: open ones first, then the latest done.
                'sentReminders' => fn () => AgentReminder::whereIn('agent_user_id', app(AgentTeam::class)->members($user))->with(['agent:id,name', 'sender:id,name'])
                    ->orderByRaw("CASE WHEN status = 'open' THEN 0 ELSE 1 END")->orderByRaw('due_on IS NULL')->orderBy('due_on')->latest()->limit(8)->get()
                    ->map(fn ($n) => ['id' => $n->id, 'agent_id' => $n->agent_user_id, 'agent' => $n->agent?->name, 'topic' => AgentReminder::TOPICS[$n->topic] ?? $n->topic,
                        'message' => $n->message, 'due_on' => $n->due_on?->format('Y-m-d'), 'status' => $n->status, 'sender' => $n->sender?->name,
                        'completed_at' => $n->completed_at?->toIso8601String()]),
            ]);
        }

        return Inertia::render('agent/dashboard', [
            ...$shared,
            'metrics' => fn () => [
                'customers' => Customer::count(),
                'follow_up' => (clone $taskQuery)->whereIn('status', ['open', 'in_progress'])->count(),
                'completed_follow_up' => (clone $taskQuery)->where('status', 'completed')->count(),
            ],
            // Notes from the agent's Admin about missed work.
            'managerReminders' => fn () => AgentReminder::where('agent_user_id', $user->id)->where('status', 'open')->with('sender:id,name')->orderByRaw('due_on IS NULL')->orderBy('due_on')->limit(10)->get()
                ->map(fn ($n) => ['id' => $n->id, 'topic' => AgentReminder::TOPICS[$n->topic] ?? $n->topic, 'message' => $n->message, 'due_on' => $n->due_on?->format('Y-m-d'), 'sender' => $n->sender?->name]),
        ]);
    }

    public function switchBranch(Request $request): RedirectResponse
    {
        $branch = $request->validate(['branch_id' => ['required', 'uuid']])['branch_id'];
        abort_unless(DB::table('branch_memberships')->where('user_id', $request->user()->id)->where('branch_id', $branch)->where('active', true)->exists(), 403);
        $org = DB::table('branch_memberships')->where('user_id', $request->user()->id)->where('branch_id', $branch)->value('organisation_id');
        abort_unless(app(WorkspacePreferences::class)->all($org)['workspace']['branches'][$branch]['active'] ?? true, 403);
        $request->session()->put('active_branch_id', $branch);

        if ($request->input('return_to') === 'workspace-settings') {
            return redirect('/system-settings/branches');
        }

        return to_route('dashboard');
    }

    public function agents(Request $request): Response
    {
        abort_unless($request->user()->can('agents.view'), 403);
        $scope = app(TenantContext::class)->current();
        $agents = DB::table('branch_memberships as m')->join('users as u', 'u.id', '=', 'm.user_id')
            ->where('m.organisation_id', $scope['organisation_id'])->where('m.branch_id', $scope['branch_id'])
            ->where('m.active', true)->select('u.id', 'u.name', 'u.email')->orderBy('u.name')->get();

        app(AuditLog::class)->record($request->user()->id, 'directory.viewed', 'agent', metadata: ['count' => $agents->count()]);

        return Inertia::render('admin/agent-management', ['agents' => $agents]);
    }

    public function dialer(Request $request): Response
    {
        abort_unless($request->user()->can('customers.view'), 403);
        $selected = null;
        // Refreshing only the message template is not another view of the customer.
        if ($request->filled('customer') && $request->header('X-Inertia-Partial-Data') !== 'whatsapp') {
            $request->validate(['customer' => ['uuid']]);
            $selected = Customer::with(['installations', 'leads'])->findOrFail($request->string('customer')->toString());
            app(AuditLog::class)->record($request->user()->id, 'customer.viewed', 'customer', $selected->id);
        }

        return Inertia::render(app(WorkspaceAuthority::class)->page('auto-dialing', ['agent']), [
            // Full profiles, so the console can switch customer without waiting for the server.
            // Closures are skipped by the background "selected" visit that records each view.
            'customers' => function () use ($request) {
                $customers = Customer::with(['installations', 'leads'])->orderBy('display_name')->limit(100)->get();
                app(AuditLog::class)->record($request->user()->id, 'customer.list_viewed', 'customer', metadata: ['count' => $customers->count()]);

                return $customers;
            },
            'selected' => $selected,
            'products' => fn () => ProductModel::with('category')->where('is_active', true)->limit(100)->get(),
            'whatsapp' => fn () => WhatsAppTemplate::payloadFor($request->user()),
            'outcomes' => config('crm.outcomes'),
            'callingPreferences' => fn () => app(WorkspacePreferences::class)->section(app(TenantContext::class)->current()['organisation_id'], 'calling'),
        ]);
    }
}
