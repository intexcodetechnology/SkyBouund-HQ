<?php

namespace App\Services\Billing;

use App\Models\Billing\Plan;
use App\Models\User;
use Illuminate\Database\Query\Builder;
use Illuminate\Http\Request;
use Illuminate\Support\Carbon;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Validator;
use Illuminate\Support\Str;
use Illuminate\Validation\ValidationException;

/** Read-only presentation queries. Authorization remains on the existing platform routes. */
final class PlatformPresentation
{
    private function dateBoundary(string $date, bool $end = false): string
    {
        $value = Carbon::parse($date, 'Asia/Kuala_Lumpur');

        return ($end ? $value->endOfDay() : $value->startOfDay())->utc()->format('Y-m-d H:i:s');
    }

    public function filters(Request $request): array
    {
        $filters = $request->validate([
            'search' => 'nullable|string|max:150', 'status' => 'nullable|string|max:40',
            'actor' => ['nullable', 'string', 'regex:/^(system|[1-9][0-9]{0,18})$/'], 'organization' => 'nullable|uuid',
'event' => 'nullable|string|max:100', 'role' => 'nullable|in:subscriber,super_admin,admin,agent,manager',
            'from' => 'nullable|date_format:Y-m-d', 'to' => 'nullable|date_format:Y-m-d',
            'sort' => 'nullable|in:name,email,created_at,status,company_name,amount,issued_at,period_end',
            'plan' => 'nullable|uuid', 'cycle' => 'nullable|in:monthly,yearly', 'ending' => 'nullable|in:7,30',
            'direction' => 'nullable|in:asc,desc', 'page' => 'nullable|integer|min:1|max:1000000',
            'cursor' => 'nullable|string|max:1024', 'mode' => 'nullable|in:dummy,live',
            'method' => 'nullable|in:dummy_card,dummy_fpx', 'admin' => 'nullable|integer|min:1',
        ]);
        if (! empty($filters['from']) && ! empty($filters['to']) && $filters['to'] < $filters['from']) {
            throw ValidationException::withMessages(['to' => 'The end date must be on or after the start date.']);
        }

        return $filters;
    }

    private function options(): array
    {
        $db = DB::connection('billing');

        return ['actors' => $db->table('users')->orderBy('name')->limit(500)->get(['id', 'name']),
            'organizations' => $db->table('organisations')->orderBy('name')->limit(500)->get(['id', 'name'])];
    }

    public function redact(mixed $value, string $key = ''): mixed
    {
        if (preg_match('/password|token|secret|credential|authorization|cookie|session|(^|[_-])ic($|[_-]|number|no)|nric|passport|identity|national|email|phone|address|api.?key|bank.?account/i', $key)) {
            return '[redacted]';
        }
        if (is_object($value)) {
            $value = (array) $value;
        }
        if (is_array($value)) {
            $result = [];
            foreach ($value as $k => $v) {
                $result[$k] = $this->redact($v, (string) $k);
            }

            return $result;
        }
        if (is_numeric($value) && preg_match('/^\d{9,16}$/', (string) $value)) {
            return '[redacted personal identifier]';
        }
        if (! is_string($value)) {
            return $value;
        }
        $value = preg_replace('/[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/i', '[redacted email]', $value);
        $value = preg_replace('/\b\d{6}[- ]?\d{2}[- ]?\d{4}\b|\+?\b\d{9,16}\b/', '[redacted personal identifier]', $value);
        $value = preg_replace('~(Bearer\s+\S+|(?:password|token|secret|api[_-]?key)\s*[:=]\s*\S+|eyJ[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+|/onboarding/[a-f0-9-]+/\S+|[A-Za-z0-9_-]{32,})~i', '[redacted token]', $value);

        return mb_substr($value, 0, 3000);
    }

    private function auditQuery(string $source)
    {
        $crm = $source === 'crm';
        $q = DB::connection($crm ? config('database.default') : 'billing')->table(($crm ? 'audit_events' : 'billing_audit_logs').' as a')
            ->leftJoin('users as u', 'u.id', '=', $crm ? 'a.actor_user_id' : 'a.actor_id')
            ->leftJoin('organisations as o', 'o.id', '=', 'a.organisation_id');

        return $q->select('a.id', 'a.action', 'a.entity_id', 'a.organisation_id', 'a.metadata', 'a.created_at', 'u.name as actor_name', 'o.name as organization_name')
            ->selectRaw(($crm ? 'a.actor_user_id' : 'a.actor_id').' as actor_id')
            ->selectRaw($crm ? 'a.entity_type as resource' : "SUBSTRING_INDEX(a.action, '.', 1) as resource")
            ->selectRaw("CASE WHEN a.action LIKE '%fail%' OR a.action LIKE '%reject%' THEN 'failed' WHEN a.action LIKE '%pending%' THEN 'pending' WHEN a.action LIKE '%suspend%' THEN 'suspended' ELSE 'recorded' END as status");
    }

    public function audit(Request $request): array
    {
        $f = $this->filters($request);
        $cursor = null;
        if (! empty($f['cursor'])) {
            $cursor = json_decode(base64_decode($f['cursor'], true) ?: '', true);
            abort_unless(is_array($cursor) && isset($cursor['time'], $cursor['source'], $cursor['id']) && in_array($cursor['source'], ['billing', 'crm'], true)
                && is_string($cursor['time']) && (is_string($cursor['id']) || is_int($cursor['id']))
                && Validator::make($cursor, ['time' => 'required|date_format:Y-m-d H:i:s'])->passes()
                && ($cursor['source'] === 'billing' ? ctype_digit((string) $cursor['id']) : Str::isUuid($cursor['id'])), 422);
        }
        $records = collect();
        $total = 0;
        $events = collect();
        foreach (['billing', 'crm'] as $source) {
            $base = $this->auditQuery($source);
            $events = $events->merge((clone $base)->reorder()->select('a.action')->distinct()->limit(200)->pluck('a.action'));
            $q = $base->when($f['event'] ?? null, fn ($q, $v) => $q->where('a.action', $v))
                ->when($f['actor'] ?? null, fn ($q, $v) => $v === 'system' ? $q->whereNull($source === 'crm' ? 'a.actor_user_id' : 'a.actor_id') : $q->where($source === 'crm' ? 'a.actor_user_id' : 'a.actor_id', $v))
                ->when($f['organization'] ?? null, fn ($q, $v) => $q->where('a.organisation_id', $v))
                ->when($f['from'] ?? null, fn ($q, $v) => $q->where('a.created_at', '>=', $this->dateBoundary($v)))
                ->when($f['to'] ?? null, fn ($q, $v) => $q->where('a.created_at', '<=', $this->dateBoundary($v, true)));
            if (! empty($f['search'])) {
                $term = '%'.addcslashes($f['search'], '%_\\').'%';
                $q->where(fn ($q) => $q->where('a.action', 'like', $term)->orWhere('u.name', 'like', $term)->orWhere('o.name', 'like', $term)->orWhere('a.entity_id', 'like', $term));
            }
            $wrapped = $q->getConnection()->query()->fromSub($q, 'audit')->when($f['status'] ?? null, fn ($q, $v) => $q->where('status', $v));
            $total += (clone $wrapped)->count();
            if ($cursor) {
                $wrapped->where(function ($q) use ($cursor, $source) {
                    $q->where('created_at', '<', $cursor['time'])->orWhere(function ($q) use ($cursor, $source) {
                        $q->where('created_at', $cursor['time']);
                        if ($source === $cursor['source']) {
                            $q->where('id', '<', $cursor['id']);
                        } elseif ($source > $cursor['source']) {
                            $q->whereRaw('1 = 0');
                        }
                    });
                });
            }
            $records = $records->merge($wrapped->orderByDesc('created_at')->orderByDesc('id')->limit(31)->get()->map(function ($row) use ($source) {
                $row->source = $source;
                $row->metadata = $this->redact(json_decode($row->metadata ?? '{}', true));

                return $row;
            }));
        }
        $sorted = $records->sortByDesc(fn ($r) => $r->created_at.'|'.$r->source.'|'.($r->source === 'billing' ? str_pad((string) $r->id, 20, '0', STR_PAD_LEFT) : $r->id))->values();
        $page = $sorted->take(30)->values();
        $last = $page->last();

        return ['rows' => $page, 'filters' => $f, 'total' => $total, 'options' => [...$this->options(), 'events' => $events->unique()->sort()->values()],
            'nextCursor' => $sorted->count() > 30 && $last ? base64_encode(json_encode(['time' => $last->created_at, 'source' => $last->source, 'id' => $last->id])) : null];
    }

    public function management(Request $request, string $section): array
    {
        $f = $this->filters($request);
        $db = DB::connection('billing');
        $stats = [];
        $statusColumn = 'status';
        $dateColumn = 'created_at';
        if ($section === 'Organizations') {
            $q = $db->table('organisations as o')->leftJoin('pending_organisation_registrations as r', 'r.organisation_id', '=', 'o.id')
                ->leftJoin('users as u', 'u.id', '=', 'r.user_id')->select('o.id', 'o.name', 'o.workspace_status as status', 'o.created_at', 'u.name as subscriber', 'u.email', 'r.user_id')
                ->selectSub($db->table('subscriptions as s')->whereColumn('s.organisation_id', 'o.id')->orderByDesc('s.created_at')->orderByDesc('s.id')->limit(1)->select('s.status'), 'subscription_status');
            $stats = ['Total organizations' => $db->table('organisations')->count(), 'Ready workspaces' => $db->table('organisations')->where('workspace_status', 'ready')->count(), 'Suspended workspaces' => $db->table('organisations')->where('workspace_status', 'suspended')->count()];
        } elseif ($section === 'Subscriptions') {
            $q = $db->table('subscriptions as s')->leftJoin('users as u', 'u.id', '=', 's.buyer_id')->leftJoin('organisations as o', 'o.id', '=', 's.organisation_id')
                ->select('s.id', 's.status', 's.cycle', 's.period_start', 's.period_end', 's.cancel_at_period_end', 's.payment_mode', 's.entitlement_source', 's.created_at', 'o.name as organization', 'u.name as subscriber')
                ->selectRaw("JSON_UNQUOTE(JSON_EXTRACT(s.snapshot, '$.name')) as plan, JSON_UNQUOTE(JSON_EXTRACT(s.billing_details, '$.email')) as email")
                ->selectRaw("EXISTS(SELECT 1 FROM payment_transactions p WHERE p.subscription_id = s.id AND p.status = 'paid') as paid");
            foreach (['Total subscriptions' => null, 'Active' => 'active', 'Expired' => 'expired', 'Cancelled' => 'cancelled'] as $label => $status) {
                $stats[$label] = $db->table('subscriptions')->when($status, fn ($q) => $q->where('status', $status))->count();
            }
            $stats['Pending setup'] = $db->table('subscriptions')->whereIn('status', ['pending_payment', 'pending_registration', 'pending_verification'])->count();
        } elseif ($section === 'Invoices') {
            $q = $db->table('invoices as i')->join('payment_transactions as p', 'p.id', '=', 'i.payment_id')->join('subscriptions as s', 's.id', '=', 'i.subscription_id')
                ->select('i.id', 'i.number', 'i.issued_at', 'i.created_at', 'p.status', 'p.amount', 'p.provider', 's.cycle', 'i.subscription_id')
                ->selectRaw("JSON_UNQUOTE(JSON_EXTRACT(i.document, '$.billing.company')) as organization, JSON_UNQUOTE(JSON_EXTRACT(i.document, '$.billing.email')) as email, JSON_UNQUOTE(JSON_EXTRACT(i.document, '$.pricing.name')) as plan");
            $dateColumn = 'issued_at';
            $stats = ['Total invoices' => $db->table('invoices')->count(), 'Test documents' => $db->table('invoices as i')->join('payment_transactions as p', 'p.id', '=', 'i.payment_id')->where('p.provider', 'dummy')->count()];
        } else {
            $q = $db->table('payment_transactions as p')->join('subscriptions as s', 's.id', '=', 'p.subscription_id')->leftJoin('invoices as i', 'i.payment_id', '=', 'p.id')
                ->select('p.id', 'p.status', 'p.amount', 'p.currency', 'p.provider', 'p.payment_method', 'p.bank_name', 'p.simulation_scenario', 'p.submitted_reference', 'p.verified_reference', 'p.verified_at', 'p.created_at', 'p.review_note', 'p.subscription_id', 's.cycle', 'i.id as invoice_id', 'i.number as invoice_number')
                ->selectRaw("JSON_UNQUOTE(JSON_EXTRACT(s.snapshot, '$.name')) as plan, JSON_UNQUOTE(JSON_EXTRACT(s.billing_details, '$.name')) as subscriber, JSON_UNQUOTE(JSON_EXTRACT(s.billing_details, '$.company')) as organization, JSON_UNQUOTE(JSON_EXTRACT(s.billing_details, '$.email')) as email");
            foreach (['Verified payments' => 'paid', 'Pending' => 'pending', 'Failed' => 'failed', 'Refunded' => 'refunded'] as $label => $status) {
                $stats[$label] = $db->table('payment_transactions')->where('status', $status)->count();
            }
        }
        $query = $db->query()->fromSub($q, 'records');
        if ($section === 'Payments' && ! empty($f['method'])) {
            $query->where('payment_method', $f['method']);
        }
        if (! empty($f['status'])) {
            $query->where($statusColumn, $f['status']);
        }
        if (! empty($f['mode']) && in_array($section, ['Payments', 'Invoices', 'Subscriptions'], true)) {
            $query->where($section === 'Subscriptions' ? 'payment_mode' : 'provider', $f['mode'] === 'dummy' ? '=' : '!=', 'dummy');
        }
        if (! empty($f['from'])) {
            $query->where($dateColumn, '>=', $this->dateBoundary($f['from']));
        }
        if (! empty($f['to'])) {
            $query->where($dateColumn, '<=', $this->dateBoundary($f['to'], true));
        }
        if (! empty($f['search'])) {
            $columns = match ($section) {
                'Organizations' => ['name', 'subscriber', 'email'], 'Subscriptions' => ['subscriber', 'organization', 'plan', 'email'], 'Invoices' => ['number', 'organization', 'email'], default => ['submitted_reference', 'verified_reference', 'subscriber', 'organization', 'email']
            };
            $term = '%'.addcslashes($f['search'], '%_\\').'%';
            $query->where(function ($q) use ($columns, $term) {
                foreach ($columns as $col) {
                    $q->orWhere($col, 'like', $term);
                }
            });
        }
        $sort = in_array($f['sort'] ?? '', ['created_at', 'status'], true) ? $f['sort'] : $dateColumn;
        if (($f['sort'] ?? '') === 'amount' && in_array($section, ['Payments', 'Invoices'], true)) {
            $sort = 'amount';
        }
        if (($f['sort'] ?? '') === 'name' && $section === 'Organizations') {
            $sort = 'name';
        }
        $total = (clone $query)->count();
        $page = (int) ($f['page'] ?? 1);

        return ['rows' => $query->orderBy($sort, $f['direction'] ?? 'desc')->orderByDesc('id')->offset(($page - 1) * 30)->limit(30)->get(),
            'stats' => $stats, 'filters' => $f, 'total' => $total, 'page' => $page, 'hasMore' => $page * 30 < $total];
    }

    /** Tenant role names (current and legacy) grouped into the Admin and Agent account roles. Branch managers count as Admins. */
    public const WORKSPACE_ROLES = [
        'admin' => ['organization_admin', 'System Admin', 'HQ Admin', 'subscriber', 'branch_admin', 'Branch Manager'],
        'agent' => ['agent', 'Agent'],
    ];

    /** Highest workspace role a user holds in any organisation: admin, agent or null. */
    private function workspaceRole()
    {
        $rank = collect(array_keys(self::WORKSPACE_ROLES))->map(function ($role, $i) {
            $names = implode(', ', array_map(fn ($name) => DB::connection('billing')->getPdo()->quote($name), self::WORKSPACE_ROLES[$role]));

            return 'WHEN wr.name IN ('.$names.') THEN '.($i + 1);
        })->implode(' ');

        return DB::connection('billing')->table('model_has_roles as wm')->join('roles as wr', 'wr.id', '=', 'wm.role_id')
            ->whereColumn('wm.model_id', 'u.id')->where('wm.model_type', (new User)->getMorphClass())
            ->selectRaw("CASE MIN(CASE {$rank} END) WHEN 1 THEN 'admin' WHEN 2 THEN 'agent' END");
    }

    /**
     * Account seats for a workspace: the plan's user limit, extra paid seats (per Admin, or shared when
     * unassigned) and accounts in use. New Admins can only take shared seats.
     *
     * @return array<string, mixed>
     */
    public function seats(string $organisation): array
    {
        $subscription = app(BillingAccess::class)->current($organisation);
        $seats = app(AgentCapacity::class)->seats($organisation, $subscription);
        $planUsers = (int) ($seats['limits']['users'] ?? 0);

        return ['plan' => $subscription?->snapshot['name'] ?? null, 'plan_id' => $subscription?->plan_id, 'plan_users' => $planUsers,
            'extra' => $seats['extra'], 'unassigned' => $seats['unassigned'], 'limit' => $subscription ? $planUsers + $seats['extra'] : null,
            'used' => $seats['used'], 'shared_limit' => $seats['shared_limit'], 'shared_used' => $seats['shared_used'],
            'admins' => array_values($seats['admins'])];
    }

    /** Plans that can be sold today, with the total payable (tax included) for each billing cycle offered. */
    public function plans(): array
    {
        $config = app(BillingConfiguration::class);
        $billing = app(BillingService::class);

        return Plan::where('active', true)->orderByRaw('public_slot IS NULL')->orderBy('public_slot')->orderBy('name')->get()
            ->filter(fn ($plan) => $config->available($plan))
            ->map(fn ($plan) => ['id' => $plan->id, 'name' => $plan->name, 'limits' => $plan->limits,
                'totals' => collect(['monthly', 'yearly'])->filter(fn ($cycle) => $config->available($plan, $cycle))
                    ->mapWithKeys(fn ($cycle) => [$cycle => $billing->snapshot($plan, $cycle)['total']])->all()])
            ->values()->all();
    }

    /** Organisations with their branches and seats, for adding Admins and granting extra seats. */
    public function workspaces(): array
    {
        $db = DB::connection('billing');
        $organisations = $db->table('organisations')->where('workspace_status', '!=', 'suspended')->orderBy('name')->limit(500)->get(['id', 'name']);
        $branches = $db->table('branches')->whereIn('organisation_id', $organisations->pluck('id'))->orderBy('name')->get(['id', 'organisation_id', 'name'])->groupBy('organisation_id');

        return $organisations->map(fn ($o) => ['id' => $o->id, 'name' => $o->name, 'seats' => $this->seats($o->id),
            'branches' => ($branches[$o->id] ?? collect())->map(fn ($b) => ['id' => $b->id, 'name' => $b->name])->values()])->values()->all();
    }

    /**
     * Which Admin each agent works under, in every organisation the given users belong to.
     * Follows supervisors up to an Admin, the same rule that decides whose extra seats an agent uses.
     *
     * @param  iterable<int>  $users
     * @return array{agents: array<int, list<int>>, reports: array<int, array{name: ?string, admin: ?string}>}
     */
    private function teams(iterable $users): array
    {
        $teams = ['agents' => [], 'reports' => []];
        $organisations = DB::connection('billing')->table('branch_memberships')->whereIn('user_id', collect($users)->all())->distinct()->pluck('organisation_id');
        foreach ($organisations as $organisation) {
            $seats = app(AgentCapacity::class)->seats($organisation, null);
            foreach ($seats['agent_ids'] as $agent) {
                $admin = $seats['responsible'][$agent];
                if ($admin) {
                    $teams['agents'][$admin][] = $agent;
                }
                // For an agent in several organisations, show the first one where they have a supervisor.
                if (! isset($teams['reports'][$agent]['name'])) {
                    $teams['reports'][$agent] = ['name' => $seats['supervisors'][$agent] ?? null, 'admin' => $seats['admins'][$admin]['name'] ?? null];
                }
            }
        }

        return ['agents' => array_map(fn ($ids) => array_values(array_unique($ids)), $teams['agents']), 'reports' => $teams['reports']];
    }

    /**
     * The one subscription that describes an account: the plan in use today, then one that is paused
     * but unexpired, then the newest. Renewal checkouts and extra-agent orders never hide the plan in use.
     */
    private function accountSubscription(): Builder
    {
        $now = now()->format('Y-m-d H:i:s');

        return DB::connection('billing')->table('subscriptions as s')->where('s.purchase_type', 'subscription')
            ->where(fn ($q) => $q->whereColumn('s.buyer_id', 'u.id')->orWhereColumn('s.organisation_id', 'r.organisation_id'))
            ->orderByRaw("CASE WHEN s.status = 'active' AND s.period_start <= ? AND s.period_end > ? THEN 0 WHEN s.status IN ('suspended', 'past_due') AND s.period_end > ? THEN 1 ELSE 2 END", [$now, $now, $now])
            ->orderByDesc('s.created_at')->orderByDesc('s.id')->limit(1)->select('s.id');
    }

    /**
     * Plans a subscriber can be filtered by, including ones no longer on sale.
     *
     * @return array<int, object>
     */
    public function planOptions(): array
    {
        return DB::connection('billing')->table('subscription_plans')->orderBy('name')->get(['id', 'name'])->all();
    }

    /** Buyers who paid but have not created their account yet, so they cannot be listed as subscribers. */
    public function awaitingRegistration(): int
    {
        return DB::connection('billing')->table('subscriptions')->where('status', 'pending_registration')->count();
    }

    /** The newest payment attempt of a subscriber or their organisation, including extra-agent orders. */
    private function latestPayment(int $user, ?string $organisation): ?object
    {
        return DB::connection('billing')->table('payment_transactions as p')->join('subscriptions as s', 's.id', '=', 'p.subscription_id')
            ->leftJoin('invoices as i', 'i.payment_id', '=', 'p.id')
            ->where(fn ($q) => $q->where('s.buyer_id', $user)->when($organisation, fn ($q) => $q->orWhere('s.organisation_id', $organisation)))
            ->orderByDesc('p.created_at')->orderByDesc('p.id')
            ->first(['p.amount', 'p.status', 'p.provider', 'p.verified_at', 'p.created_at', 'i.id as invoice_id', 'i.number as invoice_number']);
    }

    public function directory(Request $request, string $section): array
    {
        $subscribers = $section === 'Subscribers';
        $f = $this->filters($request);
        $db = DB::connection('billing');
        // Accounts added by the Super Admin have no registration, so fall back to their workspace membership.
        $membership = '(SELECT m.organisation_id FROM branch_memberships m WHERE m.user_id = u.id AND m.active = 1 ORDER BY m.id LIMIT 1)';
        $accounts = $db->table('users as u')->leftJoin('pending_organisation_registrations as r', 'r.user_id', '=', 'u.id')
            ->where('u.account_status', '!=', 'deleted')
            ->when($subscribers, fn ($q) => $q->whereNotNull('r.id'))
            ->select('u.id', 'u.user_code', 'u.name', 'u.email', 'u.avatar_preset', 'u.account_status', 'u.platform_role', 'u.created_at', 'u.last_login_at', 'r.company_name as registered_company')
            ->selectRaw('COALESCE(u.phone, r.phone) as phone')
            ->selectRaw("COALESCE(r.organisation_id, {$membership}) as organisation_id")
            ->selectRaw('r.id IS NOT NULL as is_owner')
            ->selectSub($this->workspaceRole(), 'workspace_role')
            ->selectRaw("CASE WHEN u.platform_role='super_admin' THEN 'super_admin' WHEN EXISTS(SELECT 1 FROM organisation_members m2 WHERE m2.user_id=u.id AND m2.is_admin=1 AND m2.active=1) THEN 'admin' WHEN EXISTS(SELECT 1 FROM model_has_roles mr JOIN roles rr ON rr.id=mr.role_id WHERE mr.model_id=u.id AND rr.name='manager') THEN 'manager' ELSE 'agent' END as portal_role")
            ->selectSub($this->accountSubscription(), 'subscription_id');
        $base = $db->query()->fromSub($accounts, 'a')->leftJoin('organisations as o', 'o.id', '=', 'a.organisation_id')
            ->leftJoin('subscriptions as s', 's.id', '=', 'a.subscription_id')
            ->select('a.*', 'o.workspace_status', 's.status as subscription_status')->selectRaw('COALESCE(a.registered_company, o.name) as company_name');
        $now = now()->format('Y-m-d H:i:s');
        if ($subscribers) {
            $base->addSelect('s.plan_id', 's.cycle', 's.period_start', 's.period_end', 's.cancel_at_period_end')
                ->selectRaw("JSON_UNQUOTE(JSON_EXTRACT(s.snapshot, '$.name')) as plan, CAST(JSON_UNQUOTE(JSON_EXTRACT(s.snapshot, '$.total')) AS UNSIGNED) as price")
                ->selectRaw("(s.payment_mode = 'dummy' OR s.entitlement_source = 'internal_test') as is_test")
                ->selectRaw("EXISTS(SELECT 1 FROM payment_transactions p WHERE p.subscription_id = s.id AND p.status = 'paid') as subscription_paid")
                // A renewal that is already paid starts when the current period ends.
                ->selectSub($db->table('subscriptions as n')->whereColumn('n.organisation_id', 'a.organisation_id')->where('n.purchase_type', 'subscription')
                    ->where('n.status', 'active')->whereColumn('n.period_start', '>=', 's.period_end')->selectRaw('MAX(n.period_end)'), 'renewed_until');
        }
        $counts = $db->query()->fromSub(clone $base, 'directory')->selectRaw("COUNT(*) as total, SUM(workspace_role = 'admin') as admins, SUM(workspace_role = 'agent') as agents, SUM(account_status = 'active') as active, SUM(account_status = 'suspended') as suspended, SUM(account_status = 'pending_verification') as pending")->first();
        $ending = fn ($q, int $days) => $q->where('subscription_status', 'active')->whereNull('renewed_until')
            ->where('period_end', '>', $now)->where('period_end', '<=', now()->addDays($days)->format('Y-m-d H:i:s'));
        $stats = ['Active accounts' => (int) $counts->active, 'Pending verification' => (int) $counts->pending, 'Suspended accounts' => (int) $counts->suspended];
        if ($subscribers) {
            $plans = $db->query()->fromSub(clone $base, 'directory')->selectRaw("SUM(subscription_status = 'active') as active, SUM(subscription_status IS NULL OR subscription_status LIKE 'pending%') as pending, SUM(subscription_status IN ('expired', 'cancelled')) as ended")->first();
            $stats = ['Total Subscribers' => (int) $counts->total, 'Active subscriptions' => (int) $plans->active,
                'Ending in 30 days' => $ending($db->query()->fromSub(clone $base, 'directory'), 30)->count(),
                'Awaiting payment or setup' => (int) $plans->pending, 'Expired or cancelled' => (int) $plans->ended];
        } else {
            $stats = ['Total admins' => (int) $counts->admins, 'Total agents' => (int) $counts->agents, ...$stats];
        }
        $q = $db->query()->fromSub($base, 'directory');
        if ($subscribers) {
            $q->when($f['plan'] ?? null, fn ($q, $v) => $q->where('plan_id', $v))
                ->when($f['cycle'] ?? null, fn ($q, $v) => $q->where('cycle', $v))
                ->when($f['mode'] ?? null, fn ($q, $v) => $q->where('is_test', $v === 'dummy'))
                ->when($f['ending'] ?? null, fn ($q, $v) => $ending($q, (int) $v));
        }
        if (! empty($f['status'])) {
            $q->where($subscribers ? 'subscription_status' : 'account_status', $f['status']);
        }
        if (! empty($f['role'])) {
match ($f['role']) {
                'super_admin' => $q->where('platform_role', 'super_admin'),
                'subscriber' => $q->whereNull('platform_role')->whereNull('workspace_role'),
                default => $q->whereNull('platform_role')->where('workspace_role', $f['role']),
            };
        }
        if ($section === 'Users' && ! empty($f['admin'])) {
            $q->whereIn('id', $this->teams([(int) $f['admin']])['agents'][(int) $f['admin']] ?? []);
        }
        if (! empty($f['search'])) {
            $term = '%'.addcslashes($f['search'], '%_\\').'%';
            $q->where(fn ($q) => $q->where('name', 'like', $term)->orWhere('email', 'like', $term)->orWhere('company_name', 'like', $term));
        }
        $total = (clone $q)->count();
        $page = (int) ($f['page'] ?? 1);
        $sort = in_array($f['sort'] ?? '', ['name', 'email', 'created_at', 'company_name', ...($subscribers ? ['period_end'] : [])], true) ? $f['sort'] : 'name';
        if ($sort === 'period_end') {
            // Running periods first; ended and unpaid subscriptions follow.
            $q->orderByRaw('(period_end IS NULL OR period_end <= ?)', [$now]);
        }
        $rows = $q->orderBy($sort, $f['direction'] ?? 'asc')->orderBy('id')->offset(($page - 1) * 30)->limit(30)->get();
        foreach ($rows as $row) {
            $row->avatar = isset(User::AVATAR_PRESETS[$row->avatar_preset ?? '']) ? "/avatars/{$row->avatar_preset}.svg" : null;
            unset($row->avatar_preset);
        }
        if ($section === 'Users') {
            $teams = $this->teams($rows->whereNotNull('workspace_role')->pluck('id'));
            foreach ($rows as $row) {
                $row->agent_count = $row->workspace_role === 'admin' ? count($teams['agents'][$row->id] ?? []) : null;
                $row->reports_to = $row->workspace_role === 'agent' ? ($teams['reports'][$row->id] ?? null) : null;
            }
        }

        if ($subscribers) {
            foreach ($rows as $row) {
                $row->seats = $row->organisation_id ? $this->seats($row->organisation_id) : null;
                $row->latest_payment = $this->latestPayment($row->id, $row->organisation_id);
            }
        }

        return ['rows' => $rows, 'stats' => $stats,
            'total' => $total, 'page' => $page, 'hasMore' => $page * 30 < $total, 'search' => $f['search'] ?? '', 'filters' => $f];
    }
}
