<?php

namespace App\Providers;

use App\Services\Billing\BillingService;
use App\Services\Tenancy\TenantContext;
use Carbon\CarbonImmutable;
use Illuminate\Auth\Events\Verified;
use Illuminate\Auth\Notifications\ResetPassword;
use Illuminate\Auth\Notifications\VerifyEmail;
use Illuminate\Notifications\Messages\MailMessage;
use Illuminate\Support\Facades\Date;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Event;
use Illuminate\Support\ServiceProvider;
use Illuminate\Validation\Rules\Password;

class AppServiceProvider extends ServiceProvider
{
    /**
     * Register any application services.
     */
    public function register(): void
    {
        $this->app->scoped(TenantContext::class);
    }

    /**
     * Bootstrap any application services.
     */
    public function boot(): void
    {
        $this->configureDefaults();
        Event::listen(Verified::class, function ($event) {
            if ($event->user->account_status === 'pending_verification') {
                $event->user->forceFill(['account_status' => 'active'])->save();
                app(BillingService::class)->email('verified:'.$event->user->id, $event->user->email, 'Email verified', ['message' => 'Your email is verified. Continue to checkout to activate your paid workspace.']);
            }
        });
        VerifyEmail::toMailUsing(fn ($user, $url) => (new MailMessage)->subject('Verify your SkyBound HQ email')->view('billing.email', ['heading' => 'Verify your email address', 'details' => ['message' => 'Welcome to SkyBound HQ. Verify your email using this expiring secure link before continuing to checkout.', 'action_url' => $url, 'action_label' => 'Verify email']]));
        ResetPassword::toMailUsing(fn ($user, $token) => (new MailMessage)->subject('Reset your SkyBound HQ password')->view('billing.email', ['heading' => 'Reset your password', 'details' => ['message' => 'Use this expiring secure link to reset your password. If you did not request this, no action is needed.', 'action_url' => url(route('password.reset', ['token' => $token, 'email' => $user->email, 'portal' => $user->isSuperAdmin() ? 'super_admin' : 'subscriber'], false)), 'action_label' => 'Reset password']]));
    }

    /**
     * Configure default behaviors for production-ready applications.
     */
    protected function configureDefaults(): void
    {
        Date::use(CarbonImmutable::class);

        DB::prohibitDestructiveCommands(
            app()->isProduction(),
        );

        Password::defaults(fn (): ?Password => app()->isProduction()
            ? Password::min(12)
                ->mixedCase()
                ->letters()
                ->numbers()
                ->symbols()
                ->uncompromised()
            : null,
        );
    }
}
