<?php

namespace App\Http\Middleware;

use Closure;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Auth;

/** Ends any session still held by an account the Super Admin has deleted. */
final class SignOutDeletedAccount
{
    public function handle(Request $request, Closure $next): mixed
    {
        if ($request->user()?->account_status === 'deleted') {
            Auth::guard('web')->logout();
            $request->session()->invalidate();
            $request->session()->regenerateToken();

            return redirect('/login');
        }

        return $next($request);
    }
}
