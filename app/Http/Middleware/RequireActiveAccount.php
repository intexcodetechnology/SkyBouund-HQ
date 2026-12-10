<?php

namespace App\Http\Middleware;

use Closure;
use Illuminate\Http\Request;

final class RequireActiveAccount
{
    public function handle(Request $request, Closure $next): mixed
    {
        abort_if($request->user()?->account_status === 'suspended', 403, 'Your account is suspended. Contact the platform administrator.');

        return $next($request);
    }
}
