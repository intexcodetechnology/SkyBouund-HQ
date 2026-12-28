<?php

namespace App\Services;

use App\Models\ProductModel;
use App\Services\Tenancy\TenantContext;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Storage;
use Illuminate\Support\Str;
use Illuminate\Validation\ValidationException;

/**
 * Product pictures are decoded and re-encoded as PNG (at most 1024px on the long
 * side), so only pixels — never the uploaded file itself — reach storage.
 */
final class ProductImageStore
{
    public const MAX_PIXELS = 32000000;

    /** Decode any GD-readable image and return normalised PNG bytes, or null when it is not an image. */
    public function normalise(string $bytes): ?string
    {
        $size = @getimagesizefromstring($bytes);
        if (! $size || $size[0] < 1 || $size[1] < 1 || $size[0] * $size[1] > self::MAX_PIXELS) {
            return null;
        }
        $source = @imagecreatefromstring($bytes);
        if (! $source) {
            return null;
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
        $encoded = (string) ob_get_clean();
        imagedestroy($image);
        imagedestroy($source);

        return $encoded;
    }

    /** Normalise or fail validation on the given field. */
    public function normaliseOrFail(string $bytes, string $field = 'image'): string
    {
        return $this->normalise($bytes)
            ?? throw ValidationException::withMessages([$field => 'Choose a JPG, PNG or WebP image with at most 32 million pixels.']);
    }

    /** Write normalised PNG bytes to the organisation's private image folder and return the path. */
    public function put(string $png): string
    {
        $path = 'product-images/'.app(TenantContext::class)->current()['organisation_id'].'/'.Str::uuid().'.png';
        if (! Storage::disk('local')->put($path, $png)) {
            throw ValidationException::withMessages(['image' => 'Image storage failed. Please retry.']);
        }

        return $path;
    }

    /**
     * Attach a stored picture to a product inside the caller's transaction, deleting the
     * previous file only after the transaction commits.
     */
    public function attach(ProductModel $product, string $path, int $userId): void
    {
        $old = $product->image_path;
        $product->update(['image_path' => $path, 'version' => $product->version + 1]);
        app(AuditLog::class)->record($userId, 'product.image_updated', 'product', $product->id);
        DB::afterCommit(function () use ($old) {
            if ($old) {
                Storage::disk('local')->delete($old);
            }
        });
    }
}
