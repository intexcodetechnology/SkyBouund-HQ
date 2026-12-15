<?php

namespace App\Http\Controllers;

use App\Models\Customer;
use App\Models\CustomerList;
use App\Services\CustomerImport;
use App\Services\CustomerImportReport;
use App\Services\CustomerImportTemplate;
use Illuminate\Database\QueryException;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Http\Response;
use Illuminate\Support\Facades\Gate;
use Illuminate\Support\Facades\Log;
use Illuminate\Validation\Rule;
use Illuminate\Validation\ValidationException;

class CustomerImportController extends Controller
{
    public function preview(Request $request, CustomerImport $imports): JsonResponse
    {
        Gate::authorize('create', Customer::class);
        $data = $request->validate([
            'file' => ['required', 'file', 'extensions:xlsx,xls,csv', 'mimes:xlsx,xls,csv,txt', 'max:2048'],
            // Empty: a new list named after the file. Otherwise add to this existing list.
            'customer_list_id' => ['nullable', 'uuid', CustomerList::existsRule()],
        ]);
        $batch = $imports->preview($request->file('file'), $request->user(), $data['customer_list_id'] ?? null);

        return response()->json($imports->present($batch), 201)->header('Cache-Control', 'private, no-store');
    }

    public function show(Request $request, string $batch, CustomerImport $imports): JsonResponse
    {
        return response()->json($imports->present($imports->find($batch, $request->user())))->header('Cache-Control', 'private, no-store');
    }

    public function confirm(Request $request, string $batch, CustomerImport $imports): JsonResponse
    {
        $data = $request->validate([
            'updates' => ['present', 'array', 'max:500'], 'updates.*' => ['required', 'integer', 'distinct', 'min:2', 'max:501'],
            // Rows the user deselected or removed during review; never imported.
            'excluded' => ['sometimes', 'array', 'max:500'], 'excluded.*' => ['required', 'integer', 'distinct', 'min:2', 'max:501'],
        ]);
        try {
            $result = $imports->confirm($batch, array_values(array_map('intval', $data['updates'])), $request->user(), array_values(array_map('intval', $data['excluded'] ?? [])));
        } catch (QueryException $exception) {
            Log::error('Customer import transaction failed', ['batch_id' => $batch, 'exception_type' => get_class($exception),
                'sql_state' => $exception->errorInfo[0] ?? null, 'driver_code' => $exception->errorInfo[1] ?? null]);
            throw ValidationException::withMessages(['file' => 'The import could not be saved. No changes were committed. Contact your administrator.']);
        }

        return response()->json($imports->present($result))->header('Cache-Control', 'private, no-store');
    }

    public function discard(Request $request, string $batch, CustomerImport $imports): Response
    {
        $imports->discard($imports->find($batch, $request->user()), $request->user());

        return response()->noContent();
    }

    public function errors(Request $request, string $batch, CustomerImport $imports, CustomerImportReport $reports): Response
    {
        $format = $request->validate(['format' => ['sometimes', Rule::in(CustomerImportReport::FORMATS)]])['format'] ?? 'csv';
        $result = $imports->find($batch, $request->user());
        [$body, $type] = match ($format) {
            'xlsx' => [$reports->xlsx($result), 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'],
            'pdf' => [$reports->pdf($result), 'application/pdf'],
            default => [$reports->csv($result), 'text/csv; charset=UTF-8'],
        };

        return response($body, 200, [
            'Content-Type' => $type,
            'Content-Disposition' => 'attachment; filename="customer-import-errors.'.$format.'"',
            'Cache-Control' => 'private, no-store',
        ]);
    }

    public function template(): Response
    {
        Gate::authorize('create', Customer::class);

        return response(app(CustomerImportTemplate::class)->bytes(), 200, ['Content-Type' => 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet', 'Content-Disposition' => 'attachment; filename="skybound-customer-import-template.xlsx"', 'Cache-Control' => 'private, no-store']);
    }
}
