<?php

namespace App\Http\Controllers;

use App\Models\ProductCategory;
use App\Models\ProductModel;
use App\Services\AuditLog;
use App\Services\CustomerSpreadsheetReader;
use App\Services\ProductImageStore;
use App\Services\Tenancy\TenantContext;
use App\Services\WorkbookPictures;
use App\Support\WorkbookTemplate;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Storage;
use Illuminate\Support\Facades\Validator;
use Illuminate\Support\Str;

final class ProductImportController extends Controller
{
    const HEADERS = ['Product code', 'Product name', 'Category', 'Description', 'Price', 'Product image reference', 'Additional details'];

    public function template(Request $r)
    {
        abort_unless($r->user()->can('products.manage'), 403);

        return response(WorkbookTemplate::make([self::HEADERS]))->header('Content-Type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet')->header('Content-Disposition', 'attachment; filename="skybound-product-catalogue.xlsx"');
    }

    /**
     * Each row's picture comes from, in order: a file named in "Product image
     * reference", a picture placed on that row of the workbook, or a selected
     * file named after the product code (e.g. WF-200.jpg).
     */
    public function preview(Request $r, ProductImageStore $store)
    {
        abort_unless($r->user()->can('products.manage'), 403);
        $r->validate([
            'file' => 'required|file|extensions:xlsx,xls|mimes:xlsx,xls|max:20480',
            'images' => 'nullable|array|max:19', // PHP's default max_file_uploads is 20, workbook included.
            'images.*' => 'file|image|mimes:jpg,jpeg,png,webp|max:5120',
        ]);
        $file = $r->file('file');
        $rows = app(CustomerSpreadsheetReader::class)->read($file, allowPictures: true);
        $headers = array_map('trim', array_shift($rows) ?? []);
        abort_unless(array_slice($headers, 0, 7) === self::HEADERS, 422, 'Use the downloaded Product Catalogue template headings.');
        $embedded = strtolower($file->getClientOriginalExtension()) === 'xlsx' ? app(WorkbookPictures::class)->byRow($file->getRealPath()) : [];
        $files = [];
        foreach ($r->file('images', []) as $image) {
            $name = mb_strtolower(trim($image->getClientOriginalName()));
            $files[$name] = $image;
            $files[pathinfo($name, PATHINFO_FILENAME)] ??= $image;
        }

        $this->discardStaged($r);
        $id = (string) Str::uuid();
        $folder = $this->stagingFolder($r).'/'.$id;
        $valid = [];
        $errors = [];
        $seen = [];
        $skipped = 0;
        foreach ($rows as $i => $row) {
            if (! array_filter($row, fn ($v) => trim((string) $v) !== '')) {
                continue;
            }
            $row = array_pad($row, 7, '');
            $line = $i + 2;
            $data = ['model_code' => trim($row[0]), 'name' => trim($row[1]), 'category' => trim($row[2]), 'description' => trim($row[3]), 'monthly_price' => trim($row[4]), 'image_reference' => trim($row[5]), 'additional_details' => trim($row[6])];
            $validator = Validator::make($data, ['model_code' => 'required|string|max:60|regex:/^[A-Za-z0-9_-]+$/', 'name' => 'required|string|max:200', 'category' => 'required|string|max:100', 'description' => 'nullable|string|max:4000', 'monthly_price' => 'required|numeric|min:0|max:9999999999.99|decimal:0,2', 'image_reference' => 'nullable|string|max:200', 'additional_details' => 'nullable|string|max:2000']);
            if ($validator->fails()) {
                $errors[] = ['row' => $line, 'errors' => $validator->errors()->all()];

                continue;
            }
            $key = mb_strtolower($data['model_code']);
            if (isset($seen[$key]) || ProductModel::where('model_code', $data['model_code'])->exists()) {
                $skipped++;

                continue;
            }

            // A picture placed in a cell reads back as an Excel error value such as #VALUE!.
            $reference = preg_match('/^#[A-Z0-9\/]+[!?]?$/iD', $data['image_reference']) ? '' : mb_strtolower($data['image_reference']);
            if ($reference !== '' && preg_match('#^(?:https?:)?//#i', $reference)) {
                $errors[] = ['row' => $line, 'errors' => ['Web links are not fetched. Paste the picture into the row or select the picture file instead.']];

                continue;
            }
            if ($reference !== '' && ! isset($files[$reference]) && ! isset($files[pathinfo($reference, PATHINFO_FILENAME)])) {
                $errors[] = ['row' => $line, 'errors' => ["Picture file \"{$data['image_reference']}\" was not selected. Add it under Product pictures."]];

                continue;
            }
            $picture = $reference !== ''
                ? ($files[$reference] ?? $files[pathinfo($reference, PATHINFO_FILENAME)])->get()
                : ($embedded[$line] ?? ($files[$key] ?? null)?->get());
            $data['image_tmp'] = null;
            if ($picture !== null) {
                $png = $store->normalise($picture);
                if ($png === null) {
                    $errors[] = ['row' => $line, 'errors' => ['The picture could not be read. Use a JPG, PNG or WebP image.']];

                    continue;
                }
                $data['image_tmp'] = $folder.'/'.count($valid).'.png';
                Storage::disk('local')->put($data['image_tmp'], $png);
            }
            $seen[$key] = true;
            $valid[] = $data;
        }
        $r->session()->put('product_import', ['id' => $id, 'user' => $r->user()->id, 'scope' => app(TenantContext::class)->current(), 'expires' => now()->addMinutes(30)->timestamp, 'rows' => $valid, 'errors' => $errors, 'skipped' => $skipped]);

        return response()->json([
            'id' => $id,
            'valid' => count($valid),
            'invalid' => count($errors),
            'duplicates' => $skipped,
            'with_images' => count(array_filter($valid, fn ($row) => $row['image_tmp'] !== null)),
            'rows' => array_map(fn ($row) => ['model_code' => $row['model_code'], 'name' => $row['name'], 'category' => $row['category'], 'price' => $row['monthly_price'], 'has_image' => $row['image_tmp'] !== null], array_slice($valid, 0, 100)),
            'errors' => $errors,
        ]);
    }

    public function confirm(Request $r)
    {
        abort_unless($r->user()->can('products.manage'), 403);
        $id = $r->validate(['id' => 'required|uuid'])['id'];
        $batch = $r->session()->get('product_import');
        abort_unless($batch && $batch['id'] === $id && $batch['user'] === $r->user()->id && $batch['scope'] === app(TenantContext::class)->current() && $batch['expires'] > now()->timestamp, 404);
        $disk = Storage::disk('local');
        $moved = [];
        try {
            $result = DB::transaction(function () use ($r, $batch, $disk, &$moved) {
                $imported = 0;
                $pictures = 0;
                $skipped = $batch['skipped'];
                $folder = 'product-images/'.app(TenantContext::class)->current()['organisation_id'];
                foreach ($batch['rows'] as $data) {
                    if (ProductModel::where('model_code', $data['model_code'])->lockForUpdate()->exists()) {
                        $skipped++;

                        continue;
                    }
                    $path = null;
                    if (($data['image_tmp'] ?? null) && $disk->exists($data['image_tmp'])) {
                        $path = $folder.'/'.Str::uuid().'.png';
                        $disk->move($data['image_tmp'], $path);
                        $moved[] = $path;
                        $pictures++;
                    }
                    $category = ProductCategory::firstOrCreate(['name' => $data['category']]);
                    ProductModel::create(['category_id' => $category->id, 'model_code' => $data['model_code'], 'name' => $data['name'], 'description' => trim($data['description']."\n".$data['additional_details']), 'monthly_price' => $data['monthly_price'], 'image_path' => $path, 'is_active' => true, 'version' => 1]);
                    $imported++;
                }
                app(AuditLog::class)->record($r->user()->id, 'product_import.completed', 'product_import', metadata: ['imported' => $imported, 'pictures' => $pictures, 'skipped' => $skipped, 'invalid' => count($batch['errors'])]);

                return ['imported' => $imported, 'pictures' => $pictures, 'skipped' => $skipped, 'invalid' => count($batch['errors'])];
            });
        } catch (\Throwable $e) {
            $disk->delete($moved);
            throw $e;
        }
        $this->discardStaged($r);
        $r->session()->forget('product_import');

        return back()->with([
            'flash_title' => 'Catalogue imported',
            'success' => "Imported {$result['imported']} products ({$result['pictures']} with pictures); skipped {$result['skipped']} duplicates; {$result['invalid']} invalid rows were not imported.",
            'flash_action' => ['label' => 'View in Catalog', 'url' => '/products'],
        ]);
    }

    /** Pictures waiting for confirmation live per user, and only the latest preview is kept. */
    private function stagingFolder(Request $r): string
    {
        return 'product-import/'.app(TenantContext::class)->current()['organisation_id'].'/'.$r->user()->id;
    }

    private function discardStaged(Request $r): void
    {
        Storage::disk('local')->deleteDirectory($this->stagingFolder($r));
    }
}
