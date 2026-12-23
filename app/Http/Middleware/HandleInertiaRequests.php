<?php

namespace App\Http\Middleware;

use Illuminate\Http\Request;
use Inertia\Inertia;
use Inertia\Middleware;

class HandleInertiaRequests extends Middleware
{
    /**
     * The root template that's loaded on the first page visit.
     *
     * @see https://inertiajs.com/server-side-setup#root-template
     *
     * @var string
     */
    protected $rootView = 'app';

    /**
     * Determines the current asset version.
     *
     * @see https://inertiajs.com/asset-versioning
     */
    public function version(Request $request): ?string
    {
        return parent::version($request);
    }

    /**
     * Define the props that are shared by default.
     *
     * @see https://inertiajs.com/shared-data
     *
     * @return array<string, mixed>
     */
    public function share(Request $request): array
    {
        return [
            ...parent::share($request),
            'name' => config('app.name'),
            'theme' => fn () => $request->attributes->get('theme'),
            'workspace' => fn () => $request->attributes->get('workspace'),
            // Always sent, also on partial reloads such as live polling. Otherwise the browser keeps
            // the last message and shows its popup again after every background refresh.
            'flash' => Inertia::always(fn () => [
                'success' => $request->session()->get('success'),
                'notice' => $request->session()->get('notice'),
                'error' => $request->session()->get('error'),
                // Optional popup heading and follow-up link, e.g. ['label' => 'View in Catalog', 'url' => '/products'].
                'title' => $request->session()->get('flash_title'),
                'action' => $request->session()->get('flash_action'),
            ]),
            'auth' => [
                'user' => $request->user(),
                'platformAdmin' => (bool) $request->user()?->isSuperAdmin(),
                'portalRole' => $request->user()?->portalRole(),
            ],
            'sidebarOpen' => ! $request->hasCookie('sidebar_state') || $request->cookie('sidebar_state') === 'true',
        ];
    }
}
