<?php

namespace App\Http\Controllers;

use App\Models\Customer;
use App\Services\CustomerImport;
use App\Services\CustomerImportTemplate;
use Illuminate\Database\QueryException;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Http\Response;
use Illuminate\Support\Facades\Gate;
use Illuminate\Support\Facades\Log;
use Illuminate\Validation\ValidationException;
use Symfony\Component\HttpFoundation\StreamedResponse;

class CustomerImportController extends Controller
{
    public function preview(Request $request, CustomerImport $imports): JsonResponse
    {
        Gate::authorize('create', Customer::class);
        $request->validate(['file' => ['required', 'file', 'extensions:xlsx,xls,csv', 'mimes:xlsx,xls,csv,txt', 'max:2048']]);
        $batch = $imports->preview($request->file('file'), $request->user());

        return response()->json($imports->present($batch), 201)->header('Cache-Control', 'private, no-store');
    }

    public function show(Request $request, string $batch, CustomerImport $imports): JsonResponse
    {
        return response()->json($imports->present($imports->find($batch, $request->user())))->header('Cache-Control', 'private, no-store');
    }

    public function confirm(Request $request, string $batch, CustomerImport $imports): JsonResponse
    {
        $data = $request->validate(['updates' => ['present', 'array', 'max:500'], 'updates.*' => ['required', 'integer', 'distinct', 'min:2', 'max:501']]);
        try {
            $result = $imports->confirm($batch, array_values(array_map('intval', $data['updates'])), $request->user());
        } catch (QueryException $exception) {
            Log::error('Customer import transaction failed', ['batch_id' => $batch, 'exception_type' => get_class($exception)]);
            throw ValidationException::withMessages(['file' => 'The import could not be saved. No changes were committed. Contact your administrator.']);
        }

        return response()->json($imports->present($result))->header('Cache-Control', 'private, no-store');
    }

    public function discard(Request $request, string $batch, CustomerImport $imports): Response
    {
        $imports->discard($imports->find($batch, $request->user()), $request->user());

        return response()->noContent();
    }

    public function errors(Request $request, string $batch, CustomerImport $imports): StreamedResponse
    {
        $result = $imports->find($batch, $request->user());

        return response()->streamDownload(function () use ($result) {
            $output = fopen('php://output', 'wb');
            if ($output === false) {
                throw new \RuntimeException('Unable to stream the import report.');
            }
            fputcsv($output, ['Spreadsheet Row', 'Status', 'Validation / Review Details'], ',', '"', '');
            foreach ($result->report ?? [] as $row) {
                if ($row['errors']) {
                    fputcsv($output, [$row['row'], $row['status'], implode(' ', $row['errors'])], ',', '"', '');
                }
            }
            fclose($output);
        }, 'customer-import-errors.csv', ['Content-Type' => 'text/csv; charset=UTF-8', 'Cache-Control' => 'private, no-store']);
    }

    public function template(): Response
    {
        Gate::authorize('create', Customer::class);

        return response(app(CustomerImportTemplate::class)->bytes(), 200, ['Content-Type' => 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet', 'Content-Disposition' => 'attachment; filename="skybound-customer-import-template.xlsx"', 'Cache-Control' => 'private, no-store']);
    }
}
