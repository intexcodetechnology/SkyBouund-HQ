<?php

namespace App\Http\Controllers\Settings;

use App\Http\Controllers\Controller;
use App\Http\Requests\Settings\EmailChangeRequest;
use App\Models\User;
use App\Notifications\ConfirmEmailChange;
use App\Notifications\EmailChanged;
use Illuminate\Auth\Events\Verified;
use Illuminate\Database\UniqueConstraintViolationException;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Notification;
use Illuminate\Support\Facades\URL;
use Illuminate\Validation\ValidationException;
use Inertia\Inertia;
use Throwable;

/** The current email keeps working until the new address is confirmed. */
final class EmailController extends Controller
{
    public function update(EmailChangeRequest $request): RedirectResponse
    {
        $user = $request->user();
        $email = $request->validated('email');
        $url = URL::temporarySignedRoute('profile.email.confirm', now()->addMinutes(60), ['id' => $user->id, 'hash' => sha1($email)]);

        try {
            Notification::route('mail', $email)->notify(new ConfirmEmailChange($url));
        } catch (Throwable $exception) {
            report($exception);
            throw ValidationException::withMessages(['email' => 'The confirmation email could not be sent. Your email was not changed.']);
        }
        $user->forceFill(['pending_email' => $email])->save();
        Inertia::flash('toast', ['type' => 'success', 'message' => __('Confirmation link sent to your new email.')]);

        return back(fallback: route('profile.edit'));
    }

    public function confirm(Request $request, string $id, string $hash): RedirectResponse
    {
        $user = $request->user();
        $email = $user->pending_email;
        if ((string) $user->id !== $id || ! $email || ! hash_equals(sha1($email), $hash)) {
            return to_route('profile.edit')->with('status', 'email-link-invalid');
        }
        if (User::where('email', $email)->exists()) {
            return $this->taken($user);
        }

        $previous = $user->email;
        $wasVerified = $user->hasVerifiedEmail();
        try {
            DB::transaction(function () use ($user, $email, $previous) {
                $user->forceFill(['email' => $email, 'email_verified_at' => now(), 'pending_email' => null])->save();
                DB::table('password_reset_tokens')->where('email', $previous)->delete();
            });
        } catch (UniqueConstraintViolationException) {
            return $this->taken($user->refresh());
        }
        if (! $wasVerified) {
            event(new Verified($user));
        }
        // The change is already saved; a mail failure must not undo or hide it.
        rescue(fn () => Notification::route('mail', $previous)->notify(new EmailChanged));

        return to_route('profile.edit')->with('status', 'email-changed');
    }

    public function destroy(Request $request): RedirectResponse
    {
        $request->user()->forceFill(['pending_email' => null])->save();
        Inertia::flash('toast', ['type' => 'success', 'message' => __('Email change cancelled.')]);

        return back(fallback: route('profile.edit'));
    }

    private function taken(User $user): RedirectResponse
    {
        $user->forceFill(['pending_email' => null])->save();

        return to_route('profile.edit')->with('status', 'email-taken');
    }
}
