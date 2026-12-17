<?php

namespace App\Http\Controllers\Settings;

use App\Http\Controllers\Controller;
use App\Models\User;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Storage;
use Illuminate\Validation\Rule;
use Illuminate\Validation\ValidationException;
use Inertia\Inertia;
use Symfony\Component\HttpFoundation\StreamedResponse;

/** Photos are private files: each user can only load their own. */
final class AvatarController extends Controller
{
    public function show(Request $request): StreamedResponse
    {
        $path = $request->user()->avatar_path;
        abort_unless($path && Storage::disk('local')->exists($path), 404);

        return Storage::disk('local')->response($path, headers: [
            'Cache-Control' => 'private, max-age=86400',
            'X-Content-Type-Options' => 'nosniff',
        ]);
    }

    public function update(Request $request): RedirectResponse
    {
        $request->validate([
            'photo' => ['nullable', 'required_without:preset', 'prohibits:preset', 'image', 'mimes:jpg,jpeg,png,webp', 'max:2048', 'dimensions:max_width=6000,max_height=6000'],
            'preset' => ['nullable', 'string', Rule::in(array_keys(User::AVATAR_PRESETS))],
        ], [
            'photo.required_without' => 'Choose a photo or select an avatar.',
            'photo.max' => 'The photo must be 2 MB or smaller.',
        ]);

        $path = null;
        if ($request->hasFile('photo')) {
            $path = $request->file('photo')->store('avatars', 'local');
            if (! $path) {
                throw ValidationException::withMessages(['photo' => 'The photo could not be saved. Please try again.']);
            }
        }
        $this->replace($request->user(), $path, $path ? null : $request->input('preset'));
        Inertia::flash('toast', ['type' => 'success', 'message' => __('Profile picture updated.')]);

        return to_route('profile.edit');
    }

    public function destroy(Request $request): RedirectResponse
    {
        $this->replace($request->user(), null, null);
        Inertia::flash('toast', ['type' => 'success', 'message' => __('Profile picture removed.')]);

        return to_route('profile.edit');
    }

    private function replace(User $user, ?string $path, ?string $preset): void
    {
        $previous = $user->avatar_path;
        $user->forceFill(['avatar_path' => $path, 'avatar_preset' => $preset])->save();
        if ($previous) {
            Storage::disk('local')->delete($previous);
        }
    }
}
