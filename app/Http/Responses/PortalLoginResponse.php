<?php

namespace App\Http\Responses;

use App\Services\Billing\BillingAccess;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\RedirectResponse;
use Illuminate\Support\Facades\DB;
use Laravel\Fortify\Contracts\LoginResponse;
use Laravel\Fortify\Contracts\TwoFactorLoginResponse;

final class PortalLoginResponse implements LoginResponse, TwoFactorLoginResponse
{
    public function toResponse($request): JsonResponse|RedirectResponse
    {
        $user = $request->user();
        // The login pipeline has just verified this password; do not ask for it again on arrival.
        if ($request->isMethod('post') && $request->is('login')) {
            $request->session()->passwordConfirmed();
        }
        $destination = '/billing';
        if ($user->account_status === 'suspended') {
            $destination = '/access-restricted';
        } elseif (! $user->hasVerifiedEmail()) {
            $destination = route('verification.notice', absolute: false);
        } elseif ($user->isSuperAdmin()) {
            $destination = '/super-admin';
        } else {
            $memberships = DB::connection('billing')->table('branch_memberships as m')
                ->join('organisations as o', 'o.id', '=', 'm.organisation_id')
                ->where('m.user_id', $user->id)->where('m.active', true)->where('o.workspace_status', 'ready')
                ->select('m.organisation_id', 'm.branch_id')->get();
            foreach ($memberships as $membership) {
                if (app(BillingAccess::class)->current($membership->organisation_id)) {
                    $request->session()->put('active_branch_id', $membership->branch_id);
                    $destination = '/dashboard';
                    break;
                }
            }
        }
        // A stale intended URL must not route a subscriber into the owner's portal.
        $intended = $request->session()->pull('url.intended');
        // Preserve an owner's signed verification link after login, but never a cross-portal intended URL.
        if ($user->account_status !== 'suspended' && ! $user->isSuperAdmin() && is_string($intended)) {
            $path = parse_url($intended, PHP_URL_PATH);
            $host = parse_url($intended, PHP_URL_HOST);
            if (is_string($path) && str_starts_with($path, '/email/verify/'.$request->user()->id.'/') && (! $host || $host === parse_url(config('app.url'), PHP_URL_HOST))) {
                $destination = $intended;
            }
        }
        if ($request->wantsJson() && $request->is('two-factor-challenge')) {
            return response()->json(null, 204);
        }

        return $request->wantsJson() ? response()->json(['two_factor' => false, 'redirect' => $destination]) : redirect($destination);
    }
}
