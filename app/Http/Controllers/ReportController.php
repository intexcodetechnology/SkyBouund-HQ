<?php

namespace App\Http\Controllers;

use App\Services\AuditLog;
use App\Services\Tenancy\TenantContext;
use App\Services\WorkReport;
use App\Services\WorkspacePreferences;
use Illuminate\Http\Request;
use Illuminate\Http\Response as HttpResponse;
use Illuminate\Validation\Rule;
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
            'agent' => ['nullable', 'integer', Rule::exists('branch_memberships', 'user_id')->where(fn ($q) => $q->where(app(TenantContext::class)->current()))],
            'organisation_id' => ['prohibited'], 'branch_id' => ['prohibited'],
        ]);
    }

    /** Agents do not hold agents.view: they only ever see their own work. */
    private function managesTeam(Request $request): bool
    {
        return $request->user()->can('agents.view');
    }

    /** @param array<string, mixed> $filters */
    private function work(Request $request, array $filters): WorkReport
    {
        $agent = isset($filters['agent']) ? (int) $filters['agent'] : null;
        if (! $this->managesTeam($request)) {
            abort_if($agent !== null && $agent !== $request->user()->id, 403);
            $agent = $request->user()->id;
        }

        return new WorkReport(app(TenantContext::class), app(WorkspacePreferences::class), $filters['from'] ?? null, $filters['to'] ?? null, $agent);
    }

    public function index(Request $request): Response
    {
        $filters = $this->filters($request);
        $report = $this->work($request, $filters);
        $manages = $this->managesTeam($request);
        $performance = $report->performance();

        return Inertia::render('reports/index', [
            'filters' => [...$report->period(), 'agent' => $manages ? (string) ($filters['agent'] ?? '') : ''],
            'managesTeam' => $manages,
            'agents' => $manages ? $report->agents() : [],
            'outcomes' => config('crm.outcomes'),
            'performance' => $performance,
            'totals' => $report->totals($performance),
            'records' => $report->page(),
        ]);
    }

    public function workCsv(Request $request): HttpResponse
    {
        $report = $this->work($request, $this->filters($request));
        $rows = $report->rows(self::MAX_ROWS + 1);
        abort_if($rows->count() > self::MAX_ROWS, 422, 'Narrow the filters to export at most 10,000 work records.');
        $this->recordExport($request, 'work_csv', $report, $rows->count());

        return $this->csv($this->filename('work', $report, 'csv'), ['Date', 'Agent', 'Customer', 'Activity', 'Previous status', 'New status'], $rows
            ->map(fn (array $row) => [$row['local'], $row['agent'], $row['customer'], $row['activity'], $row['from'] ?? '', $row['to'] ?? ''])->all());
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
