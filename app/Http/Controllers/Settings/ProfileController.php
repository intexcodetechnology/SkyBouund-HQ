<?php

namespace App\Http\Controllers\Settings;

use App\Http\Controllers\Controller;
use App\Http\Requests\Settings\ProfileDeleteRequest;
use App\Http\Requests\Settings\ProfileUpdateRequest;
use App\Models\Billing\Registration;
use App\Models\Billing\Subscription;
use App\Models\User;
use Illuminate\Contracts\Auth\MustVerifyEmail;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Auth;
use Illuminate\Support\Facades\Storage;
use Illuminate\Validation\Rules\Password;
use Illuminate\Validation\ValidationException;
use Inertia\Inertia;
use Inertia\Response;

class ProfileController extends Controller
{
    /**
     * Show the user's profile settings page.
     */
    public function edit(Request $request): Response
    {
        // My Profile has an entry in each role's folder (resources/js/pages/{super-admin,admin,agent}/profile.tsx).
        $folder = match ($request->user()->portalRole()) {
            'super_admin' => 'super-admin',
            'agent', 'manager' => 'agent',
            default => 'admin',
        };

        return Inertia::render($folder.'/profile', [
            'mustVerifyEmail' => $request->user() instanceof MustVerifyEmail,
            'status' => $request->session()->get('status'),
            'passwordRules' => Password::defaults()->toPasswordRulesString(),
            'avatarPresets' => collect(User::AVATAR_PRESETS)
                ->map(fn (string $label, string $key) => ['key' => $key, 'label' => $label, 'url' => "/avatars/{$key}.svg"])->values(),
        ]);
    }

    /**
     * Update the user's profile information.
     */
    public function update(ProfileUpdateRequest $request): RedirectResponse
    {
        $request->user()->update($request->validated());

        Inertia::flash('toast', ['type' => 'success', 'message' => __('Profile updated.')]);

        return to_route('profile.edit');
    }

    /**
     * Delete the user's profile.
     */
    public function destroy(ProfileDeleteRequest $request): RedirectResponse
    {
        $user = $request->user();

        if (Subscription::where('buyer_id', $user->id)->exists() || Registration::where('user_id', $user->id)->exists()) {
            throw ValidationException::withMessages(['password' => 'This account has billing records. Contact the platform administrator to arrange account closure and statutory record retention.']);
        }

        Auth::logout();

        $user->delete();
        if ($user->avatar_path) {
            Storage::disk('local')->delete($user->avatar_path);
        }

        $request->session()->invalidate();
        $request->session()->regenerateToken();

        return redirect('/');
    }
}
