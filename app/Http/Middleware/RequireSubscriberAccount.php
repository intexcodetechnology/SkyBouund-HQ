<?php

namespace App\Http\Middleware;

use Closure;
use Illuminate\Http\Request;

final class RequireSubscriberAccount
{
    public function handle(Request $request, Closure $next): mixed
    {
        if ($request->user()?->isSuperAdmin()) {
            if ($request->isMethod('get')) {
                return redirect('/platform');
            }
            abort(403, 'Super Admin accounts do not purchase or manage personal subscriber checkouts.');
        }

        return $next($request);
    }
}
