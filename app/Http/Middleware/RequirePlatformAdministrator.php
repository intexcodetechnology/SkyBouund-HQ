<?php

namespace App\Http\Middleware;

use Closure;
use Illuminate\Http\Request;

final class RequirePlatformAdministrator
{
    public function handle(Request $request, Closure $next): mixed
    {
        abort_unless($request->user()?->isSuperAdmin() && $request->user()->account_status === 'active', 403);

        return $next($request);
    }
}
