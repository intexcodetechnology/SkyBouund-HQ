<?php

namespace App\Http\Controllers;

use App\Services\AuditLog;
use App\Services\Tenancy\TenantContext;
use App\Services\WorkReport;
use App\Services\WorkspaceAuthority;
use App\Services\WorkspacePreferences;
use App\Support\WorkbookTemplate;
use Illuminate\Http\Request;
use Illuminate\Http\Response as HttpResponse;
use Illuminate\Support\Facades\DB;
use Inertia\Inertia;
use Inertia\Response;

class ReportController extends Controller
{
    private const MAX_ROWS = 10000;

    /** @return array<string, mixed> */
    private function filters(Request $request): array
    {
        abort_unless($request->user()->can('reports.view'), 403);

        return $request->validate([
            'from' => ['nullable', 'date_format:Y-m-d'], 'to' => ['nullable', 'date_format:Y-m-d', 'after_or_equal:from'],
            'organisation_id' => ['prohibited'], 'branch_id' => ['prohibited'],
            'agent' => ['nullable', 'integer'], 'group' => ['nullable', 'uuid'],
        ]);
    }

    /**
     * Agents see only their own work, whatever agent or group the address carries. Admins see the
     * whole branch, one group of it, or one member when an agent is chosen.
     *
     * @param  array<string, mixed>  $filters
     */
    private function work(Request $request, array $filters): WorkReport
    {
        $admin = app(WorkspaceAuthority::class)->admin($request->user());
        $agent = $admin ? ($filters['agent'] ?? null) : $request->user()->id;
        if ($admin && $agent) {
            abort_unless(DB::table('branch_memberships')->where(app(TenantContext::class)->current())->where('user_id', $agent)->exists(), 404);
        }

        $group = $admin ? ($filters['group'] ?? null) : null;
        if ($group) {
            abort_unless(DB::table('workspace_groups')->where(app(TenantContext::class)->current())->where('id', $group)->exists(), 404);
        }

        return new WorkReport(app(TenantContext::class), app(WorkspacePreferences::class), $filters['from'] ?? null, $filters['to'] ?? null, $agent, $group);
    }

    public function index(Request $request): Response
    {
        $filters = $this->filters($request);
        $report = $this->work($request, $filters);
        $performance = $report->performance();
        $totals = $report->totals($performance);
        $previous = $report->previous();
        $admin = app(WorkspaceAuthority::class)->admin($request->user());

        return Inertia::render(app(WorkspaceAuthority::class)->page('reports', ['admin']), [
            'filters' => [...$report->period(), 'agent' => $filters['agent'] ?? null, 'group' => $admin ? ($filters['group'] ?? null) : null],
            'isAdmin' => $admin,
            'team' => $report->team(),
            'agentOptions' => $admin ? $report->agents() : [],
            'groupOptions' => $admin ? $report->groups() : [],
            'outcomes' => config('crm.outcomes'),
            'performance' => $performance,
            'totals' => $totals,
            'summary' => $report->summary($totals),
            'previous' => ['period' => $previous->period(), ...$previous->summary($previous->totals($previous->performance()))],
            'trend' => $report->trend(),
            // Admins follow overdue work up in Agent Management.
            ...($admin ? [] : ['overdue' => $report->overdue()]),
            'records' => $report->page(),
        ]);
    }

    public function workCsv(Request $request): HttpResponse
    {
        $report = $this->work($request, $this->filters($request));
        $rows = $report->rows(self::MAX_ROWS + 1);
        abort_if($rows->count() > self::MAX_ROWS, 422, 'Narrow the filters to export at most 10,000 work records.');
        $this->recordExport($request, 'work_csv', $report, $rows->count());

        return $this->csv($this->filename('work', $report, 'csv'), $this->workHeadings($report), $rows->map(fn (array $row) => $this->workRow($report, $row))->all());
    }

    /** @return list<string> */
    private function workHeadings(WorkReport $report): array
    {
        return ['Date', ...($report->team() ? ['Agent'] : []), 'Customer', 'Activity', 'Previous status', 'New status'];
    }

    /**
     * A work record as a spreadsheet row, naming the agent when the report covers the whole team.
     *
     * @param  array<string, mixed>  $row
     * @return list<string>
     */
    private function workRow(WorkReport $report, array $row): array
    {
        return [$row['local'], ...($report->team() ? [$row['agent']] : []), $row['customer'], $row['activity'], $row['from'] ?? '', $row['to'] ?? ''];
    }

    public function workExcel(Request $request): HttpResponse
    {
        $report = $this->work($request, $this->filters($request));
        $rows = $report->rows(self::MAX_ROWS + 1);
        abort_if($rows->count() > self::MAX_ROWS, 422, 'Narrow the date range to at most 10,000 records.');
        $this->recordExport($request, 'work_xlsx', $report, $rows->count());
        $data = [$this->workHeadings($report), ...$rows->map(fn (array $row) => $this->workRow($report, $row))->all()];

        return response(WorkbookTemplate::make($data))->header('Content-Type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet')->header('Content-Disposition', 'attachment; filename="skybound-work-report.xlsx"')->header('Cache-Control', 'private, no-store');
    }

    public function performanceCsv(Request $request): HttpResponse
    {
        $report = $this->work($request, $this->filters($request));
        $performance = $report->performance();
        $this->recordExport($request, 'performance_csv', $report, count($performance));

        return $this->csv(
            $this->filename('performance', $report, 'csv'),
            ['Agent', 'Customers worked on', ...array_values(config('crm.outcomes')), 'Open follow-ups (now)', 'Overdue follow-ups (now)'],
            array_map(fn (array $row) => [$row['name'], $row['customers'], ...array_values($row['results']), $row['open'], $row['overdue']], $performance),
        );
    }

    public function workPdf(Request $request): HttpResponse
    {
        $report = $this->work($request, $this->filters($request));
        $pdf = $report->pdf();
        $this->recordExport($request, 'work_pdf', $report);

        return response($pdf, 200, ['Content-Type' => 'application/pdf', 'Content-Disposition' => 'attachment; filename="'.$this->filename('work', $report, 'pdf').'"', 'Cache-Control' => 'no-store']);
    }

    private function filename(string $name, WorkReport $report, string $extension): string
    {
        return 'skybound-'.$name.'-'.implode('-to-', $report->period()).'.'.$extension;
    }

    private function recordExport(Request $request, string $format, WorkReport $report, ?int $count = null): void
    {
        app(AuditLog::class)->record($request->user()->id, 'report.exported', 'report', metadata: ['format' => $format, ...$report->period(), 'count' => $count]);
    }

    /**
     * @param  list<string>  $headings
     * @param  array<int, list<string|int>>  $rows
     */
    private function csv(string $filename, array $headings, array $rows): HttpResponse
    {
        $handle = fopen('php://temp', 'r+');
        if ($handle === false) {
            throw new \RuntimeException('Unable to prepare export.');
        }
        fwrite($handle, "\xEF\xBB\xBF");
        fputcsv($handle, $headings, ',', '"', '');
        foreach ($rows as $row) {
            // Neutralise spreadsheet formula prefixes.
            fputcsv($handle, array_map(fn ($value) => preg_match('/^[\s]*[=+@\-]/u', (string) $value) ? "'".$value : $value, $row), ',', '"', '');
        }
        rewind($handle);
        $csv = stream_get_contents($handle);
        fclose($handle);

        return response($csv, 200, ['Content-Type' => 'text/csv; charset=UTF-8', 'Content-Disposition' => 'attachment; filename="'.$filename.'"', 'Cache-Control' => 'no-store']);
    }
}
