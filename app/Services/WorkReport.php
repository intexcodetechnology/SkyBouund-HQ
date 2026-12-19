<?php

namespace App\Services;

use App\Services\Tenancy\TenantContext;
use Carbon\CarbonImmutable;
use Dompdf\Dompdf;
use Dompdf\Options;
use Illuminate\Database\Query\Builder;
use Illuminate\Database\Query\JoinClause;
use Illuminate\Pagination\LengthAwarePaginator;
use Illuminate\Support\Collection;
use Illuminate\Support\Facades\DB;

/**
 * Agent work report built from audit events: who changed what, and when.
 * Shared by the Reports page, its CSV downloads and the PDF so they always agree.
 * Never exposes phone or IC numbers, and never reports call counts: no calls are
 * recorded until telephony is connected.
 *
 * @phpstan-type WorkRecord array{id:string, at:string, agent:string, customer:string, deleted:bool, activity:string, from:?string, to:?string}
 * @phpstan-type LocalWorkRecord array{id:string, at:string, agent:string, customer:string, deleted:bool, activity:string, from:?string, to:?string, local:string}
 */
final class WorkReport
{
    /** Audit actions that count as work. Page views and exports do not. */
    private const ACTIVITIES = [
        'customer.created' => 'Customer added',
        'customer.updated' => 'Customer updated',
        'customer.outcome_updated' => 'Status updated',
        'task.created' => 'Follow-up created',
    ];

    /** The customer behind an event: the customer itself, or the one a follow-up belongs to. */
    private const CUSTOMER_ID = "CASE WHEN e.entity_type = 'customer' THEN e.entity_id ELSE l.customer_id END";

    public const PDF_ROWS = 500;

    /** @var array{organisation_id:string, branch_id:string} */
    private readonly array $scope;

    private readonly string $timezone;

    private readonly string $from;

    private readonly string $to;

    /** Dates are calendar days in the workspace time zone. The period defaults to this month. */
    public function __construct(TenantContext $context, WorkspacePreferences $preferences, ?string $from = null, ?string $to = null, private readonly ?int $agent = null)
    {
        $this->scope = $context->current();
        $this->timezone = $preferences->section($this->scope['organisation_id'], 'regional')['timezone'];
        $today = CarbonImmutable::now($this->timezone)->toDateString();
        $this->to = $to ?? max($today, $from ?? $today);
        $this->from = $from ?? CarbonImmutable::parse($this->to)->startOfMonth()->toDateString();
    }

    /** @return array{from:string, to:string} */
    public function period(): array
    {
        return ['from' => $this->from, 'to' => $this->to];
    }

    /** @return array{CarbonImmutable, CarbonImmutable} UTC start (inclusive) and end (exclusive) */
    public function bounds(): array
    {
        return [
            CarbonImmutable::parse($this->from, $this->timezone)->utc(),
            CarbonImmutable::parse($this->to, $this->timezone)->addDay()->utc(),
        ];
    }

    /**
     * Everyone who belongs, or used to belong, to the current branch.
     *
     * @return Collection<int, \stdClass>
     */
    public function agents(): Collection
    {
        return DB::table('branch_memberships as m')->join('users as u', 'u.id', '=', 'm.user_id')
            ->where('m.organisation_id', $this->scope['organisation_id'])->where('m.branch_id', $this->scope['branch_id'])
            ->orderBy('u.name')->orderBy('u.id')->get(['u.id', 'u.name', 'm.active']);
    }

    /** @return array<string, string> */
    private function outcomes(): array
    {
        return config('crm.outcomes');
    }

    /** Raw queries bypass the tenant model scopes, so every table is scoped here. */
    private function events(): Builder
    {
        [$start, $end] = $this->bounds();
        $inScope = fn (JoinClause $join, string $table) => $join
            ->where($table.'.organisation_id', $this->scope['organisation_id'])
            ->where($table.'.branch_id', $this->scope['branch_id']);

        return DB::table('audit_events as e')
            ->leftJoin('tasks as t', fn (JoinClause $join) => $inScope($join->on('t.id', '=', 'e.entity_id')->where('e.entity_type', 'task'), 't'))
            ->leftJoin('leads as l', fn (JoinClause $join) => $inScope($join->on('l.id', '=', 't.lead_id'), 'l'))
            ->leftJoin('customers as c', fn (JoinClause $join) => $inScope($join->on('c.id', '=', DB::raw(self::CUSTOMER_ID)), 'c'))
            ->where('e.organisation_id', $this->scope['organisation_id'])->where('e.branch_id', $this->scope['branch_id'])
            ->when(auth()->check() && ! app(WorkspaceAuthority::class)->admin(), fn ($q) => $q->where('c.assigned_user_id', auth()->id()))
            ->whereIn('e.action', array_keys(self::ACTIVITIES))
            ->where('e.created_at', '>=', $start)->where('e.created_at', '<', $end)
            // A spreadsheet upload is one bulk action, not hundreds of customers worked on.
            ->whereRaw("COALESCE(JSON_UNQUOTE(JSON_EXTRACT(e.metadata, '$.source')), '') <> 'import'")
            // Uploads before 18 December 2026 have no source. They share a transaction with their
            // import's completion record, so the same person completed an import moments later.
            ->whereNot(fn (Builder $legacy) => $legacy
                ->whereIn('e.action', ['customer.created', 'customer.updated'])
                ->whereRaw("JSON_EXTRACT(e.metadata, '$.source') IS NULL")
                ->whereExists(fn (Builder $import) => $import->from('audit_events as i')
                    ->where('i.organisation_id', $this->scope['organisation_id'])->where('i.branch_id', $this->scope['branch_id'])
                    ->where('i.action', 'customer_import.completed')->whereColumn('i.actor_user_id', 'e.actor_user_id')
                    ->whereColumn('i.created_at', '>=', 'e.created_at')
                    ->whereRaw('i.created_at <= e.created_at + INTERVAL 60 SECOND')))
            ->when($this->agent, fn (Builder $query, int $agent) => $query->where('e.actor_user_id', $agent));
    }

    private function records(): Builder
    {
        return $this->events()->join('users as u', 'u.id', '=', 'e.actor_user_id')
            ->orderByDesc('e.created_at')->orderByDesc('e.id')
            ->select(['e.id', 'e.created_at', 'e.action', 'e.metadata', 'u.name as agent', 'c.display_name as customer']);
    }

    /** @return WorkRecord */
    private function record(\stdClass $row): array
    {
        $metadata = json_decode($row->metadata ?? '{}', true) ?: [];
        $label = fn (string $key) => isset($metadata[$key]) ? (config('crm.outcomes')[$metadata[$key]] ?? $metadata[$key]) : null;

        return [
            'id' => $row->id,
            'at' => CarbonImmutable::parse($row->created_at, 'UTC')->toIso8601String(),
            'agent' => $row->agent,
            'customer' => $row->customer ?? 'Deleted customer',
            'deleted' => $row->customer === null,
            'activity' => self::ACTIVITIES[$row->action],
            'from' => $label('from'),
            'to' => $label('to'),
        ];
    }

    /** @return LengthAwarePaginator<int|string, WorkRecord> */
    public function page(): LengthAwarePaginator
    {
        return $this->records()->paginate(20)->withQueryString()->through(fn (\stdClass $row) => $this->record($row));
    }

    /** @return Collection<int, LocalWorkRecord> */
    public function rows(int $limit): Collection
    {
        return $this->records()->limit($limit)->get()->map(fn (\stdClass $row) => [
            ...$this->record($row),
            'local' => CarbonImmutable::parse($row->created_at, 'UTC')->setTimezone($this->timezone)->format('Y-m-d H:i'),
        ]);
    }

    /**
     * Each customer counts once per agent, under the last result that agent set in the period.
     * Follow-ups are the agent's current ones, whatever the period.
     *
     * @return list<array{id:int, name:string, active:bool, customers:int, results:array<string, int>, open:int, overdue:int}>
     */
    public function performance(): array
    {
        $worked = $this->events()->groupBy('e.actor_user_id')
            ->selectRaw('e.actor_user_id as agent, COUNT(DISTINCT '.self::CUSTOMER_ID.') as total')->pluck('total', 'agent');
        $result = "JSON_UNQUOTE(JSON_EXTRACT(e.metadata, '$.to'))";
        $latest = $this->events()->where('e.entity_type', 'customer')->whereRaw("$result IS NOT NULL")
            ->selectRaw("e.actor_user_id as agent, $result as result, ROW_NUMBER() OVER (PARTITION BY e.actor_user_id, e.entity_id ORDER BY e.created_at DESC, e.id DESC) as recency");
        $results = DB::query()->fromSub($latest, 'r')->where('recency', 1)->groupBy('agent', 'result')
            ->selectRaw('agent, result, COUNT(*) as total')->get()->groupBy('agent');
        $followUps = DB::table('tasks')->where($this->scope)->whereIn('status', ['open', 'in_progress'])->groupBy('assigned_user_id')
            ->selectRaw('assigned_user_id as agent, COUNT(*) as open_total, SUM(due_on < ?) as overdue_total', [CarbonImmutable::now($this->timezone)->toDateString()])
            ->get()->keyBy('agent');

        $rows = [];
        foreach ($this->agents() as $agent) {
            if ($this->agent && $agent->id !== $this->agent) {
                continue;
            }
            // Former members appear only when they have something to report.
            if (! $this->agent && ! $agent->active && ! isset($worked[$agent->id]) && ! isset($followUps[$agent->id])) {
                continue;
            }
            $counts = ($results[$agent->id] ?? collect())->pluck('total', 'result');
            $rows[] = [
                'id' => $agent->id, 'name' => $agent->name, 'active' => (bool) $agent->active,
                'customers' => (int) ($worked[$agent->id] ?? 0),
                'results' => collect($this->outcomes())->map(fn ($label, $key) => (int) ($counts[$key] ?? 0))->all(),
                'open' => (int) ($followUps[$agent->id]->open_total ?? 0),
                'overdue' => (int) ($followUps[$agent->id]->overdue_total ?? 0),
            ];
        }

        return $rows;
    }

    /**
     * @param  list<array{id:int, name:string, active:bool, customers:int, results:array<string, int>, open:int, overdue:int}>  $performance
     * @return array{customers:int, results:array<string, int>, open:int, overdue:int}
     */
    public function totals(array $performance): array
    {
        $sum = fn (callable $value): int => array_sum(array_map($value, $performance));

        return [
            'customers' => $sum(fn ($row) => $row['customers']),
            'results' => collect($this->outcomes())->map(fn ($label, $key) => $sum(fn ($row) => $row['results'][$key]))->all(),
            'open' => $sum(fn ($row) => $row['open']),
            'overdue' => $sum(fn ($row) => $row['overdue']),
        ];
    }

    public function pdf(): string
    {
        $performance = $this->performance();
        $rows = $this->rows(self::PDF_ROWS + 1);
        $options = new Options;
        $options->set('isRemoteEnabled', false);
        $options->set('isPhpEnabled', false);
        $options->set('defaultFont', 'DejaVu Sans');
        $options->set('chroot', storage_path('app'));
        $options->set('tempDir', storage_path('app/private'));
        $pdf = new Dompdf($options);
        $pdf->loadHtml(view('reports.work', [
            'branch' => DB::table('branches')->where('organisation_id', $this->scope['organisation_id'])->where('id', $this->scope['branch_id'])->value('name'),
            'agent' => $this->agent ? ($performance[0]['name'] ?? '—') : 'All agents',
            'period' => $this->period(),
            'generated' => CarbonImmutable::now($this->timezone)->format('d M Y, H:i'),
            'timezone' => $this->timezone,
            'outcomes' => config('crm.outcomes'),
            'performance' => $performance,
            'totals' => $this->totals($performance),
            'rows' => $rows->take(self::PDF_ROWS),
            'shortened' => $rows->count() > self::PDF_ROWS,
        ])->render());
        $pdf->setPaper('A4', 'landscape');
        $pdf->render();

        return (string) $pdf->output();
    }
}
