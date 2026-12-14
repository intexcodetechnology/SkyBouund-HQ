<?php

namespace App\Providers;

use App\Actions\Fortify\CreateNewUser;
use App\Actions\Fortify\ResetUserPassword;
use App\Http\Controllers\Auth\PasswordRecoveryController;
use App\Http\Responses\PasswordRecoveryLinkResponse;
use App\Http\Responses\PortalLoginResponse;
use App\Models\User;
use Illuminate\Cache\RateLimiting\Limit;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Hash;
use Illuminate\Support\Facades\RateLimiter;
use Illuminate\Support\ServiceProvider;
use Illuminate\Support\Str;
use Illuminate\Validation\Rules\Password;
use Illuminate\Validation\ValidationException;
use Inertia\Inertia;
use Laravel\Fortify\Contracts\FailedPasswordResetLinkRequestResponse;
use Laravel\Fortify\Contracts\LoginResponse;
use Laravel\Fortify\Contracts\SuccessfulPasswordResetLinkRequestResponse;
use Laravel\Fortify\Contracts\TwoFactorLoginResponse;
use Laravel\Fortify\Features;
use Laravel\Fortify\Fortify;
use Laravel\Fortify\Http\Controllers\PasswordResetLinkController;

class FortifyServiceProvider extends ServiceProvider
{
    /**
     * Register any application services.
     */
    public function register(): void
    {
        $this->app->singleton(LoginResponse::class, PortalLoginResponse::class);
        $this->app->singleton(TwoFactorLoginResponse::class, PortalLoginResponse::class);
        $this->app->bind(PasswordResetLinkController::class, PasswordRecoveryController::class);
        $this->app->bind(SuccessfulPasswordResetLinkRequestResponse::class, PasswordRecoveryLinkResponse::class);
        $this->app->bind(FailedPasswordResetLinkRequestResponse::class, PasswordRecoveryLinkResponse::class);
    }

    /**
     * Bootstrap any application services.
     */
    public function boot(): void
    {
        $this->configureActions();
        $this->configureViews();
        $this->configureRateLimiting();
    }

    /**
     * Configure Fortify actions.
     */
    private function configureActions(): void
    {
        Fortify::authenticateUsing(function (Request $request) {
            $user = User::where(Fortify::username(), $request->input(Fortify::username()))->first();
            if (! $user || ! Hash::check($request->input('password'), $user->password)) {
                return null;
            }
            if ($request->input('portal') === 'super_admin' && ! $user->isSuperAdmin()) {
                throw ValidationException::withMessages([
                    Fortify::username() => 'This portal is restricted to authorized SkyBound HQ Super Admins. Use Subscriber Login for your workspace.',
                ]);
            }

            return $user;
        });
        Fortify::resetUserPasswordsUsing(ResetUserPassword::class);
        Fortify::createUsersUsing(CreateNewUser::class);
    }

    /**
     * Configure Fortify views.
     */
    private function configureViews(): void
    {
        Fortify::loginView(fn (Request $request) => Inertia::render('auth/login', [
            'canResetPassword' => Features::enabled(Features::resetPasswords()),
            'status' => $request->session()->get('status'),
        ]));

        Fortify::resetPasswordView(fn (Request $request) => Inertia::render('auth/reset-password', [
            'email' => $request->email,
            'token' => $request->route('token'),
            'passwordRules' => Password::defaults()->toPasswordRulesString(),
            'loginUrl' => $this->recoveryLoginUrl($request),
        ]));

        Fortify::requestPasswordResetLinkView(fn (Request $request) => Inertia::render('auth/forgot-password', [
            'status' => $request->session()->get('status'),
            'loginUrl' => $this->recoveryLoginUrl($request),
        ]));

        Fortify::verifyEmailView(fn (Request $request) => Inertia::render('auth/verify-email', [
            'status' => $request->session()->get('status'),
            'deliveryStatus' => DB::connection('billing')->table('billing_email_outbox')
                ->where('event_key', 'like', 'verification:'.$request->user()->id.':%')->latest('id')->value('status'),
        ]));

        Fortify::registerView(fn () => Inertia::render('auth/register', [
            'passwordRules' => Password::defaults()->toPasswordRulesString(),
        ]));

        Fortify::confirmPasswordView(function (Request $request) {
            $intended = parse_url($request->session()->get('url.intended', ''), PHP_URL_PATH);
            if (in_array($intended, ['/super-admin', '/platform', '/dashboard'], true)) {
                $request->session()->forget('url.intended');

                return redirect($request->user()->isSuperAdmin() ? '/super-admin' : '/dashboard');
            }

            return Inertia::render('auth/confirm-password');
        });
    }

    /**
     * Configure rate limiting.
     */
    private function configureRateLimiting(): void
    {
        RateLimiter::for('password-recovery', fn (Request $request) => Limit::perMinute(5)->by($request->ip()));
        RateLimiter::for('two-factor', function (Request $request) {
            return Limit::perMinute(5)->by($request->session()->get('login.id'));
        });

        RateLimiter::for('login', function (Request $request) {
            $throttleKey = Str::transliterate(Str::lower($request->input(Fortify::username())).'|'.$request->ip());

            return Limit::perMinute(5)->by($throttleKey);
        });

        RateLimiter::for('passkeys', function (Request $request) {
            return Limit::perMinute(10)->by(
                ($request->input('credential.id') ?: $request->session()->getId()).'|'.$request->ip(),
            );
        });
    }

    private function recoveryLoginUrl(Request $request): string
    {
        $portal = $request->query('portal', $request->session()->get('password_recovery_portal', 'subscriber'));
        $portal = $portal === 'super_admin' ? 'super_admin' : 'subscriber';
        $request->session()->put('password_recovery_portal', $portal);

        return $portal === 'super_admin' ? '/super-admin/login' : '/login';
    }
}
