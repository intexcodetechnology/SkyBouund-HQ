<?php

namespace App\Models;

use App\Models\Billing\Subscription;
use App\Services\Billing\BillingAccess;
use App\Services\Billing\BillingService;
use App\Services\UserCodeGenerator;
use Database\Factories\UserFactory;
use Illuminate\Contracts\Auth\MustVerifyEmail;
use Illuminate\Database\Eloquent\Attributes\Fillable;
use Illuminate\Database\Eloquent\Attributes\Hidden;
use Illuminate\Database\Eloquent\Casts\Attribute;
use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Foundation\Auth\User as Authenticatable;
use Illuminate\Notifications\Notifiable;
use Illuminate\Support\Carbon;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\URL;
use Laravel\Fortify\Contracts\PasskeyUser;
use Laravel\Fortify\PasskeyAuthenticatable;
use Laravel\Fortify\TwoFactorAuthenticatable;

/**
 * @property int $id
 * @property string|null $user_code Formatted User ID such as AG-26-0001
 * @property string $name
 * @property string $email
 * @property Carbon|null $email_verified_at
 * @property string $password
 * @property string|null $two_factor_secret
 * @property string|null $two_factor_recovery_codes
 * @property Carbon|null $two_factor_confirmed_at
 * @property string|null $job_title
 * @property string|null $department
 * @property string|null $phone
 * @property string|null $location
 * @property string|null $avatar_path
 * @property string|null $avatar_preset
 * @property string|null $pending_email
 * @property string|null $remember_token
 * @property string|null $active_device_key Matches the session of the one device allowed to stay signed in
 * @property Carbon|null $created_at
 * @property Carbon|null $updated_at
 */
#[Fillable(['name', 'email', 'password', 'job_title', 'department', 'phone', 'location'])]
#[Hidden(['password', 'two_factor_secret', 'two_factor_recovery_codes', 'remember_token', 'active_device_key', 'avatar_path', 'profile_photo_path'])]
class User extends Authenticatable implements MustVerifyEmail, PasskeyUser
{
    /** Ready-made avatars in public/avatars, as file name => label. */
    public const AVATAR_PRESETS = [
        'person-1' => 'Short dark hair', 'person-2' => 'Long dark hair', 'person-3' => 'Gold hijab', 'person-4' => 'Beard',
        'person-5' => 'Bun', 'person-6' => 'Glasses', 'person-7' => 'Songkok', 'person-8' => 'Teal hijab',
        'plane' => 'Plane', 'headset' => 'Headset', 'mountain' => 'Mountain', 'star' => 'Star',
    ];

    protected $appends = ['account_role', 'avatar'];

    protected $attributes = ['account_status' => 'active', 'platform_admin' => false, 'platform_role' => null];

    /** @use HasFactory<UserFactory> */
    use HasFactory, Notifiable, PasskeyAuthenticatable, \Spatie\Permission\Traits\HasRoles, TwoFactorAuthenticatable;

    protected static function booted(): void
    {
        // Accounts created without a role are workspace subscribers, i.e. administrators.
        static::creating(function (User $user) {
            $role = $user->isSuperAdmin() ? 'super_admin' : ($user->agent_code ? 'agent' : 'admin');
            $user->user_code ??= app(UserCodeGenerator::class)->next($role, $user->getConnectionName());
        });
    }

    public function isSuperAdmin(): bool
    {
        return $this->platform_role === 'super_admin';
    }

    public function portalRole(): string
    {
        if ($this->isSuperAdmin()) {
            return 'super_admin';
        }
        if (app(BillingAccess::class)->organisationIds($this)) {
            return 'admin';
        }
        $roles = DB::connection('billing')->table('model_has_roles as m')->join('roles as r', 'r.id', '=', 'm.role_id')->where('m.model_id', $this->id)->where('m.model_type', $this->getMorphClass())->pluck('r.name');
        if ($roles->contains('branch_admin')) {
            return 'admin';
        }
        if ($roles->contains('manager')) {
            return 'manager';
        }

        return $this->agent_code || $roles->contains('agent') ? 'agent' : 'admin';
    }

    protected function accountRole(): Attribute
    {
        return Attribute::get(fn () => $this->isSuperAdmin() ? 'super_admin' : 'subscriber');
    }

    /** @return Attribute<string|null, never> */
    protected function avatar(): Attribute
    {
        return Attribute::get(function () {
            if ($path = $this->attributes['avatar_path'] ?? null) {
                // The version changes with each upload so browsers drop the cached photo.
                return '/settings/profile/avatar?v='.substr(md5($path), 0, 8);
            }
            $preset = $this->attributes['avatar_preset'] ?? null;

            return isset(self::AVATAR_PRESETS[$preset]) ? "/avatars/{$preset}.svg" : null;
        });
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
            'password_change_required' => 'boolean',
            'password' => 'hashed',
            'platform_admin' => 'boolean',
            'two_factor_confirmed_at' => 'datetime',
        ];
    }
}
