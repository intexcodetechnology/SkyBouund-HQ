<?php

namespace App\Http\Controllers\Settings;

use App\Http\Controllers\Controller;
use App\Models\User;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Storage;
use Illuminate\Support\Str;
use Illuminate\Validation\ValidationException;

final class ProfilePhotoController extends Controller
{
    public function store(Request $request)
    {
        $request->validate([
            'photo' => ['required', 'file', 'image', 'mimes:jpg,jpeg,png,webp', 'max:5120'],
            'user_id' => ['prohibited'], 'profile_photo_path' => ['prohibited'], 'avatar' => ['prohibited'],
        ]);
        $bytes = file_get_contents($request->file('photo')->getRealPath());
        $size = @getimagesizefromstring($bytes);
        if (! $size || $size[0] * $size[1] > 32000000) {
            throw ValidationException::withMessages(['photo' => 'This image cannot be processed. Choose a smaller image or crop it before uploading.']);
        }
        $source = @imagecreatefromstring($bytes);
        if (! $source) {
            throw ValidationException::withMessages(['photo' => 'The image could not be decoded. Please choose another JPG, PNG or WebP file.']);
        }
        // Persist only decoded pixels, never original metadata, filenames or payloads.
        $image = imagecreatetruecolor(512, 512);
        imagealphablending($image, false);
        imagesavealpha($image, true);
        imagefill($image, 0, 0, imagecolorallocatealpha($image, 0, 0, 0, 127));
        $side = min($size[0], $size[1]);
        imagecopyresampled($image, $source, 0, 0, (int) (($size[0] - $side) / 2), (int) (($size[1] - $side) / 2), 512, 512, $side, $side);
        ob_start();
        imagepng($image, null, 6);
        $encoded = ob_get_clean();
        imagedestroy($source);
        imagedestroy($image);

        $path = 'profile-photos/'.$request->user()->id.'/'.Str::uuid().'.png';
        $old = null;
        try {
            DB::transaction(function () use ($request, $path, $encoded, &$old) {
                $user = User::whereKey($request->user()->id)->lockForUpdate()->firstOrFail();
                $old = $user->profile_photo_path;
                if (! Storage::disk('local')->put($path, $encoded)) {
                    throw new \RuntimeException('Profile photo storage failed.');
                }
                $user->forceFill(['profile_photo_path' => $path])->save();
            });
        } catch (\Throwable $exception) {
            Storage::disk('local')->delete($path);
            report($exception);
            throw ValidationException::withMessages(['photo' => 'Your photo could not be saved. Please try again.']);
        }
        $this->deleteOwned($old, $request->user()->id);

        return back()->with('success', 'Profile photo updated.');
    }

    public function destroy(Request $request)
    {
        $request->validate(['user_id' => 'prohibited', 'profile_photo_path' => 'prohibited']);
        $old = DB::transaction(function () use ($request) {
            $user = User::whereKey($request->user()->id)->lockForUpdate()->firstOrFail();
            $old = $user->profile_photo_path;
            $user->forceFill(['profile_photo_path' => null])->save();

            return $old;
        });
        $this->deleteOwned($old, $request->user()->id);

        return back()->with('success', 'Profile photo removed. Your initials are now displayed.');
    }

    public function show(Request $request, string $user)
    {
        abort_unless((string) $request->user()->id === $user, 403);
        $path = $request->user()->profile_photo_path;
        abort_unless($path && str_starts_with($path, 'profile-photos/'.$user.'/') && Storage::disk('local')->exists($path), 404);

        return Storage::disk('local')->response($path, headers: [
            'Content-Type' => 'image/png', 'Cache-Control' => 'private, no-store', 'X-Content-Type-Options' => 'nosniff',
            'Content-Security-Policy' => "default-src 'none'; sandbox",
        ]);
    }

    private function deleteOwned(?string $path, int $user): void
    {
        if ($path && str_starts_with($path, 'profile-photos/'.$user.'/')) {
            Storage::disk('local')->delete($path);
        }
    }
}
