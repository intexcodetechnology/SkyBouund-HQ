<?php

namespace App\Http\Controllers;

use App\Models\ProductCategory;
use App\Models\ProductModel;
use App\Services\AuditLog;
use App\Services\CustomerSpreadsheetReader;
use App\Services\Tenancy\TenantContext;
use App\Support\WorkbookTemplate;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Validator;
use Illuminate\Support\Str;

final class ProductImportController extends Controller
{
    const HEADERS = ['Product code', 'Product name', 'Category', 'Description', 'Price', 'Product image reference', 'Additional details'];

    public function template(Request $r)
    {
        abort_unless($r->user()->can('products.manage'), 403);

        return response(WorkbookTemplate::make([self::HEADERS]))->header('Content-Type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet')->header('Content-Disposition', 'attachment; filename="skybound-products.xlsx"');
    }

    public function preview(Request $r)
    {
        abort_unless($r->user()->can('products.manage'), 403);
        $r->validate(['file' => 'required|file|extensions:xlsx,xls|mimes:xlsx,xls|max:2048']);
        $rows = app(CustomerSpreadsheetReader::class)->read($r->file('file'));
        $headers = array_map('trim', array_shift($rows) ?? []);
        abort_unless(array_slice($headers, 0, 7) === self::HEADERS, 422, 'Use the downloaded Product Catalogue template headings.');
        $valid = [];
        $errors = [];
        $seen = [];
        $skipped = 0;
        foreach ($rows as $i => $row) {
            if (! array_filter($row, fn ($v) => trim((string) $v) !== '')) {
                continue;
            }$row = array_pad($row, 7, '');
            $data = ['model_code' => trim($row[0]), 'name' => trim($row[1]), 'category' => trim($row[2]), 'description' => trim($row[3]), 'monthly_price' => trim($row[4]), 'image_reference' => trim($row[5]), 'additional_details' => trim($row[6])];
            $validator = Validator::make($data, ['model_code' => 'required|string|max:60|regex:/^[A-Za-z0-9_-]+$/', 'name' => 'required|string|max:200', 'category' => 'required|string|max:100', 'description' => 'nullable|string|max:4000', 'monthly_price' => 'required|numeric|min:0|max:9999999999.99|decimal:0,2', 'image_reference' => 'nullable|string|max:100', 'additional_details' => 'nullable|string|max:2000']);
            if ($validator->fails()) {
                $errors[] = ['row' => $i + 2, 'errors' => $validator->errors()->all()];

                continue;
            }
            $key = mb_strtolower($data['model_code']);
            if (isset($seen[$key]) || ProductModel::where('model_code', $data['model_code'])->exists()) {
                $skipped++;

                continue;
            }$seen[$key] = true;
            if ($data['image_reference']) {
                $errors[] = ['row' => $i + 2, 'errors' => ['Upload product images separately after import; remote image references are not fetched.']];

                continue;
            }
            $valid[] = $data;
        }
        $id = (string) Str::uuid();
        $r->session()->put('product_import', ['id' => $id, 'user' => $r->user()->id, 'scope' => app(TenantContext::class)->current(), 'expires' => now()->addMinutes(30)->timestamp, 'rows' => $valid, 'errors' => $errors, 'skipped' => $skipped]);

        return response()->json(['id' => $id, 'valid' => count($valid), 'invalid' => count($errors), 'duplicates' => $skipped, 'errors' => $errors]);
    }

    public function confirm(Request $r)
    {
        abort_unless($r->user()->can('products.manage'), 403);
        $id = $r->validate(['id' => 'required|uuid'])['id'];
        $batch = $r->session()->get('product_import');
        abort_unless($batch && $batch['id'] === $id && $batch['user'] === $r->user()->id && $batch['scope'] === app(TenantContext::class)->current() && $batch['expires'] > now()->timestamp, 404);
        $result = DB::transaction(function () use ($r, $batch) {
            $imported = 0;
            $skipped = $batch['skipped'];
            foreach ($batch['rows'] as $data) {
                if (ProductModel::where('model_code', $data['model_code'])->lockForUpdate()->exists()) {
                    $skipped++;

                    continue;
                }$category = ProductCategory::firstOrCreate(['name' => $data['category']]);
                ProductModel::create(['category_id' => $category->id, 'model_code' => $data['model_code'], 'name' => $data['name'], 'description' => trim($data['description']."\n".$data['additional_details']), 'monthly_price' => $data['monthly_price'], 'is_active' => true, 'version' => 1]);
                $imported++;
            }app(AuditLog::class)->record($r->user()->id, 'product_import.completed', 'product_import', metadata: ['imported' => $imported, 'skipped' => $skipped, 'invalid' => count($batch['errors'])]);

            return ['imported' => $imported, 'skipped' => $skipped, 'invalid' => count($batch['errors'])];
        });
        $r->session()->forget('product_import');

        return back()->with('success', "Imported {$result['imported']} products; skipped {$result['skipped']} duplicates; {$result['invalid']} invalid rows were not imported.");
    }
}
