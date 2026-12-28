<?php

namespace App\Http\Controllers;

use App\Http\Requests\SaveProductRequest;
use App\Models\ProductCategory;
use App\Models\ProductModel;
use App\Services\AuditLog;
use App\Services\ProductImageStore;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Storage;
use Illuminate\Validation\Rule;
use Illuminate\Validation\ValidationException;
use Inertia\Inertia;
use Inertia\Response;

class ProductController extends Controller
{
    private const SORTS = ['newest', 'oldest', 'name', 'price_asc', 'price_desc'];

    public function index(Request $request): Response
    {
        abort_unless($request->user()->can('products.view'), 403);
        $filters = $request->validate([
            'search' => ['nullable', 'string', 'max:100'],
            'category' => ['nullable', 'string', 'max:100'],
            'status' => ['nullable', Rule::in(['active', 'inactive'])],
            'sort' => ['nullable', Rule::in(self::SORTS)],
        ]);
        $sort = $filters['sort'] ?? 'newest';
        $products = ProductModel::query()->with('category')
            ->when($filters['search'] ?? null, function ($query, string $search) {
                $like = '%'.addcslashes($search, '%_\\').'%';
                $query->where(fn ($q) => $q->where('name', 'like', $like)->orWhere('model_code', 'like', $like)
                    ->orWhereHas('category', fn ($c) => $c->where('name', 'like', $like)));
            })
            ->when($filters['category'] ?? null, fn ($query, string $category) => $query->whereHas('category', fn ($c) => $c->where('name', $category)))
            ->when($filters['status'] ?? null, fn ($query, string $status) => $query->where('is_active', $status === 'active'))
            ->when($sort === 'newest', fn ($q) => $q->latest())
            ->when($sort === 'oldest', fn ($q) => $q->oldest())
            ->when($sort === 'name', fn ($q) => $q->orderBy('name'))
            ->when($sort === 'price_asc', fn ($q) => $q->orderBy('monthly_price'))
            ->when($sort === 'price_desc', fn ($q) => $q->orderByDesc('monthly_price'))
            ->orderBy('id')
            ->paginate(15)->withQueryString();

        return Inertia::render('shared/products', [
            'products' => $products,
            'categories' => ProductCategory::orderBy('name')->pluck('name'),
            'filters' => ['search' => $filters['search'] ?? '', 'category' => $filters['category'] ?? '', 'status' => $filters['status'] ?? '', 'sort' => $sort],
        ]);
    }

    public function destroy(Request $request, string $product): RedirectResponse
    {
        abort_unless($request->user()->can('products.manage'), 403);

        return DB::transaction(function () use ($request, $product) {
            $data = $request->validate(['version' => ['required', 'integer', 'min:1']]);
            $record = ProductModel::query()->lockForUpdate()->findOrFail($product);
            if ($record->version !== (int) $data['version']) {
                throw ValidationException::withMessages(['version' => 'This product changed. Reload before deleting.']);
            }
            $record->delete();
            app(AuditLog::class)->record($request->user()->id, 'product.deleted', 'product', $record->id, ['model_code' => $record->model_code]);

            return back()->with(['success' => "{$record->name} was deleted from the catalog.", 'flash_title' => 'Product deleted']);
        });
    }

    public function store(SaveProductRequest $request): RedirectResponse
    {
        return $this->save($request);
    }

    public function update(SaveProductRequest $request, string $product): RedirectResponse
    {
        return $this->save($request, $product);
    }

    private function save(SaveProductRequest $request, ?string $id = null): RedirectResponse
    {
        // The optional picture is decoded and stored before the row lock is taken.
        $images = app(ProductImageStore::class);
        $path = $request->hasFile('image')
            ? $images->put($images->normaliseOrFail((string) file_get_contents($request->file('image')->getRealPath())))
            : null;
        try {
            return $this->persist($request, $id, $path);
        } catch (\Throwable $e) {
            if ($path) {
                Storage::disk('local')->delete($path);
            }
            throw $e;
        }
    }

    private function persist(SaveProductRequest $request, ?string $id, ?string $path): RedirectResponse
    {
        return DB::transaction(function () use ($request, $id, $path) {
            $data = $request->validated();
            $product = $id ? ProductModel::query()->lockForUpdate()->findOrFail($id) : new ProductModel;
            if ($id && $product->version !== (int) $data['version']) {
                throw ValidationException::withMessages(['version' => 'This product changed. Reload before saving.']);
            }
            $category = ProductCategory::firstOrCreate(['name' => $data['category']]);
            $product->fill(collect($data)->only(['name', 'model_code', 'monthly_price', 'description', 'is_active', 'contract_months'])->all());
            $product->category_id = $category->id;
            $product->version = $id ? $product->version + 1 : 1;
            $product->save();
            app(AuditLog::class)->record($request->user()->id, $id ? 'product.updated' : 'product.created', 'product', $product->id);
            if ($path) {
                app(ProductImageStore::class)->attach($product, $path, $request->user()->id);
            }

            return back()->with([
                'success' => $id ? "{$product->name} was updated in the catalog." : "{$product->name} was added to the {$category->name} category. You can view it in the Product Catalog.",
                'flash_title' => $id ? 'Product updated' : 'Product saved',
                'flash_action' => ['label' => 'View in Catalog', 'url' => '/products'],
            ]);
        });
    }
}
