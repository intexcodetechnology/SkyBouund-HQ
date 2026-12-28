<?php

namespace App\Http\Controllers;

use App\Models\AgentReminder;
use App\Models\Customer;
use App\Models\ProductModel;
use App\Models\Task;
use App\Models\WhatsAppTemplate;
use App\Services\AgentTeam;
use App\Services\AuditLog;
use App\Services\Tenancy\TenantContext;
use App\Services\WorkspaceAuthority;
use Illuminate\Http\Request;
use Illuminate\Support\Carbon;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\Rule;
use Inertia\Inertia;
use Inertia\Response;

/** An Admin's view of one agent's work, and reminders the Admin sends when work is missed. */
final class AgentWorkController extends Controller
{
    /** Outcomes that keep a customer on the auto calling list. */
    private const CALLABLE = ['new', 'no_answer', 'callback', 'follow_up'];

    /** A customer waiting longer than this on the calling list needs attention. */
    private const STALE_DAYS = 3;

    /** Audit actions that are reads, not work. Call attempts have their own column on the calling list. */
    private const NOT_WORK = ['dashboard.viewed', 'customer.viewed', 'customer.list_viewed', 'directory.viewed', 'customer.call_attempt'];

    /** What happened when the agent's auto-dialer reached a customer. */
    public const CALL_RESULTS = ['answered', 'no_answer', 'skipped'];

    private function member(Request $r, int $agent): array
    {
        abort_unless(app(WorkspaceAuthority::class)->admin($r->user()), 403);
        abort_unless(app(AgentTeam::class)->contains($r->user(), $agent), 404);

        return app(TenantContext::class)->current();
    }

    public function show(Request $r, int $agent): Response
    {
        $scope = $this->member($r, $agent);
        $today = now()->startOfDay();
        $outcomes = config('crm.outcomes');
        $profile = DB::table('branch_memberships as m')->join('users as u', 'u.id', '=', 'm.user_id')
            ->leftJoin('users as mg', 'mg.id', '=', 'm.manager_user_id')
            ->leftJoin('workspace_groups as g', 'g.id', '=', 'm.group_id')
            ->where('m.organisation_id', $scope['organisation_id'])->where('m.branch_id', $scope['branch_id'])->where('u.id', $agent)
            ->select('u.id', 'u.name', 'u.email', 'u.last_login_at', 'g.name as group_name', 'mg.name as manager_name')
            ->selectRaw('COALESCE(u.user_code, u.agent_code) AS agent_code, COALESCE(mg.user_code, mg.agent_code) AS manager_code')
            ->selectRaw("CASE WHEN m.active = 0 THEN 'suspended' ELSE u.account_status END AS account_status")
            ->firstOrFail();

        $customers = Customer::where('assigned_user_id', $agent)->with(['leads' => fn ($q) => $q->latest()])->orderBy('display_name')->limit(500)->get();
        $customerRows = $customers->map(fn ($c) => [
            'id' => $c->id, 'display_name' => $c->display_name, 'phone' => $c->phone,
            'status' => config('crm.lifecycle')[$c->lifecycle_status] ?? $c->lifecycle_status,
            'outcome' => $c->leads->first()?->action_status, 'do_not_call' => $c->do_not_call,
            'updated_at' => $c->updated_at?->toIso8601String(), 'can_remind' => $c->leads->isNotEmpty(),
        ]);
        // The agent's auto-dialer attempts per customer: how many, and how the last one ended.
        $attempts = DB::table('audit_events')->where($scope)->where('actor_user_id', $agent)->where('action', 'customer.call_attempt')
            ->whereIn('entity_id', $customers->pluck('id'))->orderBy('created_at')->get(['entity_id', 'metadata', 'created_at'])
            ->groupBy('entity_id')->map(function ($rows) {
                $results = $rows->map(fn ($e) => json_decode($e->metadata ?? '{}', true)['result'] ?? null);

                return ['count' => $rows->count(), 'no_answer' => $results->filter(fn ($r) => $r !== 'answered')->count(),
                    'last_result' => $results->last(), 'last_at' => Carbon::parse($rows->last()->created_at)->toIso8601String()];
            });
        $calling = $customers->filter(fn ($c) => ! $c->do_not_call && in_array($c->leads->first()?->action_status, self::CALLABLE, true))
            ->map(function ($c) use ($today, $attempts) {
                $touched = $c->leads->first()->updated_at ?? $c->updated_at;

                return ['id' => $c->id, 'display_name' => $c->display_name, 'phone' => $c->phone, 'outcome' => $c->leads->first()->action_status,
                    'last_touched' => $touched?->toIso8601String(), 'waiting_days' => $touched ? (int) $touched->copy()->startOfDay()->diffInDays($today) : null,
                    'attempts' => $attempts->get($c->id)];
            })->sortByDesc('waiting_days')->values();

        $followUps = Task::where('assigned_user_id', $agent)->with('lead.customer')->orderByRaw("CASE WHEN status IN ('open','in_progress') THEN 0 ELSE 1 END")->orderBy('due_on')->limit(200)->get()
            ->map(fn ($t) => ['id' => $t->id, 'title' => $t->title, 'due_on' => $t->due_on?->format('Y-m-d'), 'status' => $t->status,
                'customer' => $t->lead?->customer?->display_name, 'overdue' => in_array($t->status, ['open', 'in_progress'], true) && $t->due_on && $t->due_on->lt($today)]);

        $events = DB::table('audit_events as e')->where($scope)->where('e.actor_user_id', $agent)->whereNotIn('e.action', self::NOT_WORK)
            // A spreadsheet upload is one piece of work: its "Imported customers" row stands for
            // every customer it added, so the per-row records are left out, as in WorkReport.
            ->whereRaw("COALESCE(JSON_UNQUOTE(JSON_EXTRACT(e.metadata, '$.source')), '') <> 'import'")
            // Uploads before 18 December 2026 have no source; they were written moments before their import's completion record.
            ->whereNot(fn ($legacy) => $legacy
                ->whereIn('e.action', ['customer.created', 'customer.updated'])
                ->whereRaw("JSON_EXTRACT(e.metadata, '$.source') IS NULL")
                ->whereExists(fn ($import) => $import->from('audit_events as i')->where($scope)
                    ->where('i.action', 'customer_import.completed')->whereColumn('i.actor_user_id', 'e.actor_user_id')
                    ->whereColumn('i.created_at', '>=', 'e.created_at')
                    ->whereRaw('i.created_at <= e.created_at + INTERVAL 60 SECOND')))
            ->orderByDesc('e.created_at')->orderByDesc('e.id')->select('e.*')->limit(300)->get();
        $products = $this->products($events);
        $template = WhatsAppTemplate::query()->first();
        $templateEdit = $events->firstWhere('action', 'whatsapp_template.edited');

        $reminders = AgentReminder::where('agent_user_id', $agent)->with('sender:id,name')->latest()->limit(50)->get()
            ->map(fn ($n) => ['id' => $n->id, 'topic' => $n->topic, 'message' => $n->message, 'due_on' => $n->due_on?->format('Y-m-d'), 'status' => $n->status,
                'sender' => $n->sender?->name, 'created_at' => $n->created_at?->toIso8601String(), 'completed_at' => $n->completed_at?->toIso8601String()]);

        $overdue = $followUps->where('overdue', true)->count();
        $stale = $calling->where('waiting_days', '>=', self::STALE_DAYS)->count();
        $lastLogin = $profile->last_login_at ? Carbon::parse($profile->last_login_at) : null;
        $attention = array_values(array_filter([
            $overdue ? ['topic' => 'follow_ups', 'title' => "{$overdue} overdue follow-up".($overdue > 1 ? 's' : ''), 'detail' => 'Follow-up tasks past their due date.'] : null,
            $stale ? ['topic' => 'calling', 'title' => "{$stale} customer".($stale > 1 ? 's' : '').' waiting on the calling list', 'detail' => 'Not called for '.self::STALE_DAYS.' days or more.'] : null,
            ! $lastLogin || $lastLogin->lt(now()->subDays(self::STALE_DAYS)) ? ['topic' => 'other', 'title' => $lastLogin ? 'Not signed in for '.(int) $lastLogin->diffInDays(now()).' days' : 'Has never signed in', 'detail' => 'The agent may be missing their work.'] : null,
            $reminders->where('status', 'open')->filter(fn ($n) => $n['due_on'] && $n['due_on'] < $today->format('Y-m-d'))->count() ? ['topic' => 'other', 'title' => 'Your reminders are past due', 'detail' => 'The agent has not marked them done.'] : null,
        ]));

        return Inertia::render('admin/agent-detail', [
            'agent' => $profile,
            'stats' => [
                'customers' => $customers->count(),
                'calling' => $calling->count(),
                'follow_ups' => $followUps->whereIn('status', ['open', 'in_progress'])->count(),
                'overdue' => $overdue,
                'closed' => $customers->filter(fn ($c) => $c->leads->first()?->action_status === 'closed')->count(),
                'reminders' => $reminders->where('status', 'open')->count(),
            ],
            'attention' => $attention,
            'customers' => $customerRows,
            'calling' => $calling,
            'followUps' => $followUps,
            'template' => [
                'body' => $template->body ?? WhatsAppTemplate::DEFAULT_BODY,
                'can_edit' => $template ? in_array($agent, $template->editorIds(), true) : false,
                'updated_at' => $template?->updated_at?->toIso8601String(),
                'agent_edited_at' => $templateEdit ? Carbon::parse($templateEdit->created_at)->toIso8601String() : null,
            ],
            'products' => $products,
            'activity' => $events->take(40)->map(fn ($e) => ['id' => $e->id, 'action' => $e->action, 'entity_type' => $e->entity_type, 'at' => Carbon::parse($e->created_at)->toIso8601String()])->values(),
            'reminders' => $reminders,
            'topics' => AgentReminder::TOPICS,
            'outcomeLabels' => $outcomes,
        ]);
    }

    /** Products the agent added or changed, newest first, with what they last did. */
    private function products($events): array
    {
        $touched = $events->filter(fn ($e) => str_starts_with($e->action, 'product.'))->unique('entity_id');
        $models = ProductModel::with('category')->whereIn('id', $touched->pluck('entity_id'))->get()->keyBy('id');

        return $touched->map(function ($e) use ($models) {
            $p = $models->get($e->entity_id);
            $meta = json_decode($e->metadata ?? '{}', true) ?: [];

            return ['id' => $e->entity_id, 'name' => $p->name ?? 'Deleted product', 'model_code' => $p->model_code ?? ($meta['model_code'] ?? null),
                'category' => $p?->category?->name, 'price' => $p?->monthly_price, 'active' => (bool) ($p->is_active ?? false),
                'action' => $e->action, 'at' => Carbon::parse($e->created_at)->toIso8601String()];
        })->values()->all();
    }

    public function nudge(Request $r, int $agent)
    {
        $this->member($r, $agent);
        $data = $r->validate([
            'topic' => ['required', Rule::in(array_keys(AgentReminder::TOPICS))],
            'message' => ['required', 'string', 'max:500'],
            'due_on' => ['nullable', 'date_format:Y-m-d', 'after_or_equal:today'],
        ]);
        $reminder = AgentReminder::create([...$data, 'agent_user_id' => $agent, 'created_by' => $r->user()->id, 'status' => 'open']);
        app(AuditLog::class)->record($r->user()->id, 'agent_reminder.sent', 'agent_reminder', $reminder->id, ['topic' => $data['topic'], 'agent' => $agent]);

        return back()->with('success', 'Reminder sent. The agent is notified straight away.');
    }

    /** The signed-in agent's open reminders, polled by their browser so new ones pop up live. */
    public function live(Request $r)
    {
        return response()->json([
            'reminders' => AgentReminder::where('agent_user_id', $r->user()->id)->where('status', 'open')->with('sender:id,name')->latest()->limit(20)->get()
                ->map(fn ($n) => ['id' => $n->id, 'topic' => AgentReminder::TOPICS[$n->topic] ?? $n->topic, 'message' => $n->message,
                    'due_on' => $n->due_on?->format('Y-m-d'), 'sender' => $n->sender?->name, 'created_at' => $n->created_at?->toIso8601String()])->values(),
        ])->header('Cache-Control', 'no-store');
    }

    /** The agent's auto-dialer finished with a customer: record the attempt so their Admin can see it. */
    public function attempt(Request $r)
    {
        abort_unless($r->user()->can('customers.view'), 403);
        $data = $r->validate([
            'customer_id' => ['required', 'uuid'],
            'result' => ['required', Rule::in(self::CALL_RESULTS)],
        ]);
        $customer = Customer::findOrFail($data['customer_id']);
        abort_if($customer->do_not_call, 422, 'This customer is marked Do Not Call.');
        app(AuditLog::class)->record($r->user()->id, 'customer.call_attempt', 'customer', $customer->id, ['result' => $data['result']]);

        return response()->noContent();
    }

    /** The agent marks a reminder from their Admin as done. */
    public function complete(Request $r, string $reminder)
    {
        $model = AgentReminder::where('agent_user_id', $r->user()->id)->findOrFail($reminder);
        if ($model->status !== 'done') {
            $model->update(['status' => 'done', 'completed_at' => now()]);
            app(AuditLog::class)->record($r->user()->id, 'agent_reminder.completed', 'agent_reminder', $model->id);
        }

        return back()->with('success', 'Reminder marked as done.');
    }
}
