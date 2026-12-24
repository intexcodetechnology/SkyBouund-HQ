<?php

namespace App\Http\Middleware;

use Closure;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\View;
use Symfony\Component\HttpFoundation\Response;

class HandleAppearance
{
    /**
     * Handle an incoming request.
     *
     * @param  Closure(Request): (Response)  $next
     */
    public function handle(Request $request, Closure $next): Response
    {
        // Public URLs always use the Light brand appearance, even when a session is authenticated.
        $public = ! $request->user() || $request->is('/', 'features', 'plans', 'plans/*', 'checkout', 'checkout/*', 'onboarding/*', 'subscription/resume', 'login', 'super-admin/login', 'register', 'pricing', 'pricing/*', 'terms', 'privacy', 'legal/*', 'email/verify', 'email/verify/*', 'forgot-password', 'reset-password', 'reset-password/*');
        $preference = $request->user()?->appearance;
        $context = [
            'scope' => $public ? 'public' : 'authenticated',
            'userId' => $public ? null : $request->user()->id,
            'preference' => $public ? 'light' : (in_array($preference, ['light', 'dark'], true) ? $preference : 'dark'),
        ];
        $request->attributes->set('theme', $context);
        View::share('themeContext', $context);
        View::share('appearance', $context['preference']);

        return $next($request);
    }
}
