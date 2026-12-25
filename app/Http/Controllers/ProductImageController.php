<?php

namespace App\Http\Controllers;

use App\Models\ProductModel;
use App\Services\ProductImageStore;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Storage;

final class ProductImageController extends Controller
{
    public function show(Request $r, string $product)
    {
        abort_unless($r->user()->can('products.view'), 403);
        $model = ProductModel::findOrFail($product);
        abort_unless($model->image_path && Storage::disk('local')->exists($model->image_path), 404);

        return Storage::disk('local')->response($model->image_path, headers: ['Content-Type' => 'image/png', 'Cache-Control' => 'private, no-store', 'X-Content-Type-Options' => 'nosniff']);
    }

    public function store(Request $r, string $product, ProductImageStore $images)
    {
        abort_unless($r->user()->can('products.manage'), 403);
        $r->validate(['image' => 'required|image|mimes:jpg,jpeg,png,webp|max:5120']);
        $model = ProductModel::findOrFail($product);
        $path = $images->put($images->normaliseOrFail((string) file_get_contents($r->file('image')->getRealPath())));
        try {
            DB::transaction(fn () => $images->attach(ProductModel::whereKey($model->id)->lockForUpdate()->firstOrFail(), $path, $r->user()->id));
        } catch (\Throwable $e) {
            Storage::disk('local')->delete($path);
            throw $e;
        }

        return back()->with('success', 'Product image updated.');
    }
}
