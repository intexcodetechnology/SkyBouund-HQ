<?php

namespace App\Auth;

use Illuminate\Auth\SessionGuard;
use Illuminate\Contracts\Auth\Authenticatable;

/**
 * Issues a new "Remember me" token on every remembered login, so the cookie kept by
 * an earlier device can no longer sign that device back in.
 */
final class SingleDeviceGuard extends SessionGuard
{
    protected function ensureRememberTokenIsSet(Authenticatable $user): void
    {
        $this->cycleRememberToken($user);
    }
}
