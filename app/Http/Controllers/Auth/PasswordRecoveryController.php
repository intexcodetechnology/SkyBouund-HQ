<?php

namespace App\Http\Controllers\Auth;

use App\Http\Responses\PasswordRecoveryLinkResponse;
use Illuminate\Contracts\Support\Responsable;
use Illuminate\Support\Facades\Log;
use Laravel\Fortify\Http\Controllers\PasswordResetLinkController;
use Laravel\Fortify\Http\Requests\SendPasswordResetLinkRequest;
use Throwable;

final class PasswordRecoveryController extends PasswordResetLinkController
{
    public function __construct()
    {
        $this->middleware('throttle:password-recovery')->only('store');
    }

    public function store(SendPasswordResetLinkRequest $request): Responsable
    {
        try {
            return parent::store($request);
        } catch (Throwable $exception) {
            // Never expose account existence through a delivery failure or log reset credentials.
            Log::warning('Password recovery delivery failed.', ['exception_type' => $exception::class]);

            return new PasswordRecoveryLinkResponse;
        }
    }
}
