<?php

namespace App\Models;

use App\Models\Billing\Subscription;
use App\Services\Billing\BillingService;
use Database\Factories\UserFactory;
use Illuminate\Contracts\Auth\MustVerifyEmail;
use Illuminate\Database\Eloquent\Attributes\Fillable;
use Illuminate\Database\Eloquent\Attributes\Hidden;
use Illuminate\Database\Eloquent\Casts\Attribute;
use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Foundation\Auth\User as Authenticatable;
use Illuminate\Notifications\Notifiable;
use Illuminate\Support\Carbon;
use Illuminate\Support\Facades\URL;
use Laravel\Fortify\Contracts\PasskeyUser;
use Laravel\Fortify\PasskeyAuthenticatable;
use Laravel\Fortify\TwoFactorAuthenticatable;

/**
 * @property int $id
 * @property string $name
 * @property string $email
 * @property Carbon|null $email_verified_at
 * @property string $password
 * @property string|null $two_factor_secret
 * @property string|null $two_factor_recovery_codes
 * @property Carbon|null $two_factor_confirmed_at
 * @property string|null $remember_token
 * @property Carbon|null $created_at
 * @property Carbon|null $updated_at
 */
#[Fillable(['name', 'email', 'password'])]
#[Hidden(['password', 'two_factor_secret', 'two_factor_recovery_codes', 'remember_token', 'profile_photo_path'])]
class User extends Authenticatable implements MustVerifyEmail, PasskeyUser
{
    protected $appends = ['account_role', 'avatar'];

    protected $attributes = ['account_status' => 'active', 'platform_admin' => false, 'platform_role' => null];

    /** @use HasFactory<UserFactory> */
    use HasFactory, Notifiable, PasskeyAuthenticatable, \Spatie\Permission\Traits\HasRoles, TwoFactorAuthenticatable;

    public function isSuperAdmin(): bool
    {
        return $this->platform_role === 'super_admin';
    }

    protected function accountRole(): Attribute
    {
        return Attribute::get(fn () => $this->isSuperAdmin() ? 'super_admin' : 'subscriber');
    }

    protected function avatar(): Attribute
    {
        return Attribute::get(fn () => $this->profile_photo_path
            ? route('profile.photo.show', ['user' => $this->id, 'v' => substr(hash('sha256', $this->profile_photo_path), 0, 16)], false)
            : null);
    }

    public function sendEmailVerificationNotification(): void
    {
        if (Subscription::where('buyer_id', $this->id)->where('payment_mode', 'dummy')->where('status', 'pending_verification')->exists()) {
            $url = URL::temporarySignedRoute('verification.verify', now()->addMinutes(60), ['id' => $this->id, 'hash' => sha1($this->getEmailForVerification())]);
            app(BillingService::class)->email('verification:'.$this->id.':'.hash('sha256', $url), $this->email, 'Verify your SkyBound HQ email', ['message' => 'Verify your email to activate your paid test subscription. This link expires in 60 minutes.', 'action_url' => $url, 'action_label' => 'Verify email']);

            return;
        }
        parent::sendEmailVerificationNotification();
    }

    /**
     * Get the attributes that should be cast.
     *
     * @return array<string, string>
     */
    protected function casts(): array
    {
        return [
            'email_verified_at' => 'datetime',
            'last_login_at' => 'datetime',
            'password' => 'hashed',
            'platform_admin' => 'boolean',
            'two_factor_confirmed_at' => 'datetime',
        ];
    }
}
