<?php

namespace App\Http\Middleware;

use Closure;
use Illuminate\Http\Request;

final class RequireTemporaryPasswordChange
{
    public function handle(Request $request, Closure $next): mixed
    {
        if ($request->user()?->password_change_required && ! $request->is('settings/temporary-password', 'logout', 'email/*')) {
            return redirect('/settings/temporary-password');
        }

        return $next($request);
    }
}
