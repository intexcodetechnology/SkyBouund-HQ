<?php

namespace App\Http\Middleware;

use Closure;
use Illuminate\Http\Request;

final class RequireBillingOwner
{
    public function handle(Request $r, Closure $next): mixed
    {
        abort_unless($r->user()?->portalRole() === 'admin', 403, 'Billing is available only to workspace administrators.');

        return $next($r);
    }
}
