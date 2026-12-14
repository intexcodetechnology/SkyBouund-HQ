<?php

namespace App\Http\Responses;

use App\Models\Billing\Subscription;
use Illuminate\Support\Facades\Auth;
use Laravel\Fortify\Contracts\VerifyEmailResponse;

final class VerifiedSubscriberResponse implements VerifyEmailResponse
{
    public function toResponse($request)
    {
        $paidOnboarding = Subscription::where('buyer_id', $request->user()->id)->where('payment_mode', 'dummy')->where('status', 'active')->whereNotNull('registration_id')->exists();
        if ($paidOnboarding) {
            Auth::guard('web')->logout();
            $request->session()->invalidate();
            $request->session()->regenerateToken();

            return redirect('/login')->with('success', 'Email verified. Your subscription is active. Sign in to your workspace.');
        }

        return $request->wantsJson() ? response()->json(null, 204) : redirect('/dashboard?verified=1');
    }
}
