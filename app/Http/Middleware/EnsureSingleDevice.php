<?php

namespace App\Http\Middleware;

use Closure;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Auth;

/** Signs out a device once the same account has signed in somewhere else. */
final class EnsureSingleDevice
{
    public const SESSION_KEY = 'auth.device_key';

    public const MESSAGE = 'You were signed out because your account was signed in on another device.';

    public function handle(Request $request, Closure $next): mixed
    {
        $user = $request->user();
        // Accounts that have not signed in since this rule was added have no key yet.
        if (! $user?->active_device_key || $request->session()->get(self::SESSION_KEY) === $user->active_device_key) {
            return $next($request);
        }

        // Background requests are refused but keep the session, so the next page visit can show the message.
        if ($request->expectsJson()) {
            return response()->json(['message' => self::MESSAGE], 401);
        }

        // Not logout(): that would also replace the "Remember me" token of the device now in use.
        Auth::guard('web')->logoutCurrentDevice();
        $request->session()->invalidate();
        $request->session()->regenerateToken();

        // 303 so an interrupted PUT or DELETE is followed with a GET.
        return redirect($user->isSuperAdmin() ? '/super-admin/login' : '/login', 303)->with('status', self::MESSAGE);
    }
}
