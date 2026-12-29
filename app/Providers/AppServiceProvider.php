<?php

namespace App\Providers;

use App\Http\Responses\VerifiedSubscriberResponse;
use App\Models\Billing\Subscription;
use App\Services\Billing\BillingAccess;
use App\Services\Billing\BillingService;
use App\Services\Billing\DummyPaymentProvider;
use App\Services\Billing\PayFirstService;
use App\Services\Billing\PaymentProvider;
use App\Services\Tenancy\TenantContext;
use Carbon\CarbonImmutable;
use Illuminate\Auth\Events\Failed;
use Illuminate\Auth\Events\Login;
use Illuminate\Auth\Events\Verified;
use Illuminate\Auth\Notifications\ResetPassword;
use Illuminate\Auth\Notifications\VerifyEmail;
use Illuminate\Cache\RateLimiting\Limit;
use Illuminate\Notifications\Messages\MailMessage;
use Illuminate\Support\Facades\Date;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Event;
use Illuminate\Support\Facades\RateLimiter;
use Illuminate\Support\Facades\URL;
use Illuminate\Support\ServiceProvider;
use Illuminate\Validation\Rules\Password;
use Laravel\Fortify\Contracts\VerifyEmailResponse;

class AppServiceProvider extends ServiceProvider
{
    /** How long an agent's invitation verification link works: 3 days. */
    private const AGENT_VERIFY_MINUTES = 4320;

    /**
     * Register any application services.
     */
    public function register(): void
    {
        $this->app->singleton(VerifyEmailResponse::class, VerifiedSubscriberResponse::class);
        $this->app->scoped(TenantContext::class);
        $this->app->bind(PaymentProvider::class, DummyPaymentProvider::class);
    }

    /**
     * Bootstrap any application services.
     */
    public function boot(): void
    {
        $this->configureDefaults();
        foreach (['subscription-checkout' => 10, 'dummy-bank' => 20, 'checkout-leave' => 60, 'paid-registration' => 5, 'registration-recovery' => 3] as $name => $limit) {
            RateLimiter::for($name, fn ($request) => Limit::perMinute($limit)->by($request->ip()));
        }
        Event::listen(Login::class, function (Login $event) {
            $event->user->forceFill(['last_login_at' => Date::now()])->saveQuietly();
            app(BillingAccess::class)->audit($event->user->id, 'auth.login_succeeded');
        });
        Event::listen(Failed::class, function ($event) {
            app(BillingAccess::class)->audit($event->user?->id, 'auth.login_failed');
        });
        Event::listen(Verified::class, function ($event) {
            if ($event->user->account_status === 'pending_verification') {
                $event->user->forceFill(['account_status' => 'active'])->save();
                app(BillingService::class)->email('verified:'.$event->user->id, $event->user->email, 'Email verified', ['message' => 'Your email is verified. Continue to checkout to activate your paid workspace.']);
            }
            foreach (Subscription::where('buyer_id', $event->user->id)->where('payment_mode', 'dummy')->where('status', 'pending_verification')->get() as $order) {
                app(PayFirstService::class)->activate($order);
            }
        });
        // Agents are invited by their Admin and may not open the email straight away, so their link lasts longer.
        VerifyEmail::createUrlUsing(fn ($user) => URL::temporarySignedRoute('verification.verify', now()->addMinutes($user->agent_code ? self::AGENT_VERIFY_MINUTES : (int) config('auth.verification.expire', 60)), [
            'id' => $user->getKey(), 'hash' => sha1($user->getEmailForVerification()),
        ]));
        VerifyEmail::toMailUsing(fn ($user, $url) => $user->agent_code
            ? (new MailMessage)->subject('Verify your SkyBound HQ agent account')->view('billing.email', ['heading' => 'Welcome to SkyBound HQ', 'details' => [
                'message' => "Hi {$user->name}, your workspace Admin created an agent account for you (Agent ID {$user->agent_code}). Verify your email with the button below, then sign in with this email and the temporary password your Admin gave you. You will be asked to choose a new password. This link expires in ".(self::AGENT_VERIFY_MINUTES / 1440).' days.',
                'action_url' => $url, 'action_label' => 'Verify email']])
            : (new MailMessage)->subject('Verify your SkyBound HQ email')->view('billing.email', ['heading' => 'Verify your email address', 'details' => ['message' => 'Welcome to SkyBound HQ. Verify your email using this expiring secure link before continuing to checkout.', 'action_url' => $url, 'action_label' => 'Verify email']]));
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
