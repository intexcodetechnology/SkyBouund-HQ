<?php

use App\Http\Controllers\Billing\BillingController;
use App\Http\Controllers\Billing\PayFirstController;
use App\Http\Controllers\Billing\PlatformController;
use App\Http\Controllers\Billing\PublicController;
use App\Http\Controllers\PlatformOrganisationController;
use App\Http\Controllers\PlatformPortalController;
use App\Http\Middleware\RequireActiveAccount;
use App\Http\Middleware\RequireBillingOwner;
use App\Http\Middleware\RequirePlatformAdministrator;
use App\Http\Middleware\RequireSubscriberAccount;
use App\Http\Middleware\UseTenantWorkspace;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Route;
use Inertia\Inertia;

Route::get('/features', [PublicController::class, 'features'])->name('features');
Route::get('/plans', [PublicController::class, 'pricing'])->name('plans');
Route::get('/checkout', [PayFirstController::class, 'details']);
Route::match(['get', 'post'], '/checkout/start', [PublicController::class, 'startCheckout'])->middleware('throttle:subscription-checkout');
Route::post('/checkout', [PayFirstController::class, 'create'])->middleware('throttle:subscription-checkout');
Route::get('/checkout/{order}', [PayFirstController::class, 'show'])->whereUuid('order');
Route::post('/checkout/{order}/bank', [PayFirstController::class, 'bank'])->whereUuid('order')->middleware('throttle:dummy-bank');
Route::post('/checkout/{order}/payment', [PayFirstController::class, 'payment'])->whereUuid('order')->middleware('throttle:dummy-bank');
Route::post('/checkout/{order}/outcome', [PayFirstController::class, 'outcome'])->whereUuid('order')->middleware('throttle:dummy-bank');
Route::get('/checkout/{order}/document', [PayFirstController::class, 'document'])->whereUuid('order');
Route::get('/onboarding/{order}/{token}', [PayFirstController::class, 'onboarding'])->whereUuid('order');
Route::post('/onboarding/{order}/{token}', [PayFirstController::class, 'register'])->whereUuid('order')->middleware('throttle:paid-registration');
Route::get('/subscription/resume', fn () => Inertia::render('public/resume-registration'));
Route::post('/subscription/resume', [PayFirstController::class, 'resume'])->middleware('throttle:registration-recovery');
Route::redirect('/pricing', '/plans', 301)->name('pricing');
Route::get('/super-admin', [PlatformPortalController::class, 'overview'])->middleware(['auth', 'verified', RequireActiveAccount::class, RequirePlatformAdministrator::class]);
Route::get('/access-restricted', fn () => Inertia::render('auth/access-restricted'))->middleware('auth');
Route::post('/pricing/select', [PublicController::class, 'select'])->middleware('throttle:20,1');
Route::post('/plans/select', [PublicController::class, 'select'])->middleware('throttle:20,1')->name('plans.select');
Route::get('/terms', [PublicController::class, 'legal'])->defaults('policy', 'terms')->name('terms');
Route::get('/privacy', [PublicController::class, 'legal'])->defaults('policy', 'privacy')->name('privacy');
Route::get('/legal/{policy}', fn (Request $request, string $policy) => redirect('/'.$policy.($request->getQueryString() ? '?'.$request->getQueryString() : ''), 301))->whereIn('policy', ['terms', 'privacy']);
Route::middleware('guest')->group(function () {
    Route::get('/register', [PublicController::class, 'register'])->name('register');
    Route::post('/register', [PublicController::class, 'store'])->middleware('throttle:5,1')->name('register.store');
});
Route::middleware(['auth', 'verified', RequireActiveAccount::class])->group(function () {
    Route::middleware([RequireSubscriberAccount::class, RequireBillingOwner::class])->group(function () {
        Route::get('/billing', [BillingController::class, 'index'])->middleware(UseTenantWorkspace::class.':navigation')->name('billing');
        Route::get('/billing/checkout', [BillingController::class, 'checkout'])->middleware(UseTenantWorkspace::class.':navigation');
        Route::post('/billing/checkout', [BillingController::class, 'place'])->middleware('throttle:10,1');
        Route::get('/billing/orders/{order}', [BillingController::class, 'show'])->middleware(UseTenantWorkspace::class.':navigation')->whereUuid('order');
        Route::post('/billing/orders/{order}/payment', [BillingController::class, 'submit'])->whereUuid('order')->middleware('throttle:6,1');
        Route::post('/billing/orders/{order}/cancel', [BillingController::class, 'cancel'])->whereUuid('order');
        Route::post('/billing/orders/{order}/resume', [BillingController::class, 'resume'])->whereUuid('order');
        Route::get('/billing/transactions/{payment}', [BillingController::class, 'transaction'])->whereUuid('payment')->middleware(UseTenantWorkspace::class.':navigation');
        Route::post('/billing/organisations/{organisation}/preferences', [BillingController::class, 'preferences'])->whereUuid('organisation');
        Route::post('/billing/organisations/{organisation}/payment-methods', [BillingController::class, 'paymentMethod'])->whereUuid('organisation');
        Route::get('/billing/invoices/{invoice}', [BillingController::class, 'invoice'])->whereUuid('invoice');
        Route::post('/billing/organisations/{organisation}/workspace', [BillingController::class, 'workspace'])->whereUuid('organisation');
        Route::post('/billing/organisations/{organisation}/details', [BillingController::class, 'billingDetails'])->whereUuid('organisation');
        Route::post('/billing/organisations/{organisation}/branches', [BillingController::class, 'branch'])->whereUuid('organisation');
    });
    Route::middleware([RequirePlatformAdministrator::class, 'password.confirm'])->prefix('platform/billing')->group(function () {
        Route::redirect('/', '/platform/payments')->name('platform.billing');
        Route::post('/configuration', [PlatformController::class, 'configuration']);
        Route::post('/plans/{plan?}', [PlatformController::class, 'plan'])->whereUuid('plan');
        Route::post('/plans/{plan}/publish', [PlatformController::class, 'publishPlan'])->whereUuid('plan');
        Route::delete('/plans/{plan}',[PlatformController::class, 'destroyPlan'])->whereUuid('plan');
        Route::post('/payments/{payment}/review', [PlatformController::class, 'review'])->whereUuid('payment')->middleware('throttle:20,1');
        Route::post('/payments/{payment}/refund', [PlatformController::class, 'refund'])->whereUuid('payment');
        Route::post('/organisations/{organisation}', [PlatformController::class, 'organisation'])->whereUuid('organisation');
        Route::get('/invoices/{invoice}', [PlatformController::class, 'invoice'])->whereUuid('invoice');
    });
});

Route::middleware(['auth', 'verified', RequireActiveAccount::class, RequirePlatformAdministrator::class, 'password.confirm'])->prefix('platform')->group(function () {
    Route::get('/', [PlatformPortalController::class, 'overview'])->withoutMiddleware('password.confirm')->name('platform.dashboard');
    Route::redirect('/subscribers', '/platform/users');
    Route::get('/users', [PlatformPortalController::class, 'directory'])->defaults('section', 'Users');
    foreach (['organizations' => 'Organizations', 'plans' => 'Plans', 'payments' => 'Payments', 'invoices' => 'Invoices', 'configuration' => 'Configuration', 'audit' => 'Audit', 'subscriptions' => 'Subscriptions'] as $path => $section) {
        Route::get('/'.$path, [PlatformController::class, 'index'])->defaults('section', $section);
    }
    Route::post('/users', [PlatformPortalController::class, 'storeUser'])->middleware('throttle:20,1');
    Route::post('/users/{user}/status', [PlatformPortalController::class, 'user'])->whereNumber('user');
    Route::delete('/users/{user}', [PlatformPortalController::class, 'destroyUser'])->whereNumber('user');
    Route::post('/organizations/{organisation}/seats', [PlatformPortalController::class, 'seats'])->whereUuid('organisation');
    Route::post('/users/{user}/password-reset', [PlatformPortalController::class, 'passwordReset'])->whereNumber('user')->middleware('throttle:5,1');
    Route::post('/organizations', [PlatformOrganisationController::class, 'store']);
    Route::get('/organizations/{organisation}/structure', [PlatformOrganisationController::class, 'structure'])->whereUuid('organisation');
    Route::post('/organizations/{organisation}/groups', [PlatformOrganisationController::class, 'group'])->whereUuid('organisation');
    Route::post('/organizations/{organisation}/members', [PlatformOrganisationController::class, 'member'])->whereUuid('organisation');
    Route::post('/subscriptions/{subscription}/state', [PlatformPortalController::class, 'subscription'])->whereUuid('subscription');
});
