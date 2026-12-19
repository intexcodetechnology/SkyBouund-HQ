<?php

namespace App\Http\Controllers;

use App\Models\ProductModel;
use App\Services\AuditLog;
use App\Services\Tenancy\TenantContext;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Storage;
use Illuminate\Support\Str;
use Illuminate\Validation\ValidationException;

final class ProductImageController extends Controller
{
    public function show(Request $r, string $product)
    {
        abort_unless($r->user()->can('products.view'), 403);
        $model = ProductModel::findOrFail($product);
        abort_unless($model->image_path && Storage::disk('local')->exists($model->image_path), 404);

        return Storage::disk('local')->response($model->image_path, headers: ['Content-Type' => 'image/png', 'Cache-Control' => 'private, no-store', 'X-Content-Type-Options' => 'nosniff']);
    }

    public function store(Request $r, string $product)
    {
        abort_unless($r->user()->can('products.manage'), 403);
        $r->validate(['image' => 'required|image|mimes:jpg,jpeg,png,webp|max:5120']);
        $model = ProductModel::findOrFail($product);
        $bytes = file_get_contents($r->file('image')->getRealPath());
        $size = @getimagesizefromstring($bytes);
        if (! $size || $size[0] * $size[1] > 32000000) {
            throw ValidationException::withMessages(['image' => 'Choose an image with at most 32 million pixels.']);
        }
        $source = @imagecreatefromstring($bytes);
        if (! $source) {
            throw ValidationException::withMessages(['image' => 'Unable to decode image.']);
        }
        $scale = min(1, 1024 / max($size[0], $size[1]));
        $w = max(1, (int) round($size[0] * $scale));
        $h = max(1, (int) round($size[1] * $scale));
        $image = imagecreatetruecolor($w, $h);
        imagealphablending($image, false);
        imagesavealpha($image, true);
        imagecopyresampled($image, $source, 0, 0, 0, 0, $w, $h, $size[0], $size[1]);
        ob_start();
        imagepng($image, null, 6);
        $encoded = ob_get_clean();
        imagedestroy($image);
        imagedestroy($source);
        $path = 'product-images/'.app(TenantContext::class)->current()['organisation_id'].'/'.Str::uuid().'.png';
        if (! Storage::disk('local')->put($path, $encoded)) {
            throw ValidationException::withMessages(['image' => 'Image storage failed. Please retry.']);
        }
        try {
            $old = DB::transaction(function () use ($model, $path, $r) {
                $locked = ProductModel::whereKey($model->id)->lockForUpdate()->firstOrFail();
                $old = $locked->image_path;
                $locked->update(['image_path' => $path, 'version' => $locked->version + 1]);
                app(AuditLog::class)->record($r->user()->id, 'product.image_updated', 'product', $locked->id);

                return $old;
            });
        } catch (\Throwable $e) {
            Storage::disk('local')->delete($path);
            throw $e;
        }
        if ($old) {
            Storage::disk('local')->delete($old);
        }

        return back()->with('success', 'Product image updated.');
    }
}
