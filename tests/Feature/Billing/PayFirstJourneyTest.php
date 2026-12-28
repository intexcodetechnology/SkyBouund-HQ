<?php

use App\Models\Billing\Invoice;
use App\Models\Billing\Payment;
use App\Models\Billing\Plan;
use App\Models\Billing\Subscription;
use App\Models\User;
use App\Services\Billing\BillingConfiguration;
use App\Services\Billing\PayFirstService;
use Database\Seeders\WorkspacePermissionSeeder;
use Illuminate\Database\UniqueConstraintViolationException;
use Illuminate\Foundation\Http\Middleware\PreventRequestForgery;
use Illuminate\Foundation\Testing\DatabaseMigrations;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Notification;
use Illuminate\Support\Facades\URL;
use Illuminate\Support\Str;

uses(DatabaseMigrations::class);

beforeEach(function () {
    $this->withoutVite();
    Notification::fake();
    config(['billing.dummy_enabled' => true]);
    $this->config = ['issuer_name' => 'TEST issuer', 'issuer_address' => 'TEST address', 'issuer_registration' => 'TEST ONLY',
        'invoice_prefix' => 'TEST', 'payment_instructions' => 'No real transfers', 'tax_mode' => 'none',
        'terms_content' => 'TEST terms', 'privacy_content' => 'TEST privacy', 'policies_approved' => true, 'policy_version' => 'test-v1'];
    DB::table('billing_settings')->insert(['id' => 1, 'configuration' => json_encode($this->config), 'next_invoice_number' => 1, 'created_at' => now(), 'updated_at' => now()]);
    $this->plan = Plan::create(['name' => 'TEST Standard', 'monthly_amount' => 12345, 'yearly_amount' => 120000,
        'active' => true, 'features' => array_fill_keys(BillingConfiguration::FEATURES, true), 'limits' => ['users' => 3, 'agents' => 2, 'branches' => 2]]);
    (new WorkspacePermissionSeeder)->run();
    $this->details = ['name' => 'Test Subscriber', 'email' => 'payfirst@example.test', 'company' => 'TEST organization', 'phone' => '0123456789'];
    $this->start = function () {
        $this->post('/plans/select', ['plan_id' => $this->plan->id, 'cycle' => 'monthly'])->assertRedirect('/checkout');
        $this->post('/checkout', $this->details)->assertRedirect();

        return Subscription::latest()->firstOrFail();
    };
    $this->pay = function ($order, $outcome = 'paid') {
        $this->post('/checkout/'.$order->id.'/bank', ['bank' => 'Demo Bank A'])->assertRedirect();
        $payment = Payment::where('subscription_id', $order->id)->latest('id')->firstOrFail();
        $this->post('/checkout/'.$order->id.'/outcome', ['payment_id' => $payment->id, 'outcome' => $outcome])->assertRedirect('/checkout/'.$order->id);

        return $payment->fresh();
    };
    $this->registerPaid = function ($order) {
        $token = session('onboarding.'.$order->id);
        $path = '/onboarding/'.$order->id.'/'.$token;
        $this->get($path)->assertOk();
        $this->post($path, ['password' => 'Strong-Test!Password123', 'password_confirmation' => 'Strong-Test!Password123', 'terms' => true, 'policy_version' => 'test-v1', 'platform_role' => 'super_admin'])->assertRedirect('/email/verify');

        return User::where('email', $this->details['email'])->firstOrFail();
    };
});

it('completes payment registration verification activation and login without creating premature access', function () {
    $order = ($this->start)();
    expect($order->buyer_id)->toBeNull();
    $this->assertDatabaseCount('users', 0);
    $this->assertDatabaseCount('organisations', 0);
    $payment = ($this->pay)($order);
    expect($payment->status)->toBe('paid')->and($order->fresh()->status)->toBe('pending_registration');
    $this->assertDatabaseCount('users', 0);
    $invoice = Invoice::firstOrFail();
    expect($invoice->document['test_document'])->toBeTrue();
    $this->get('/checkout/'.$order->id.'/document')->assertOk()->assertHeader('Content-Type', 'application/pdf');
    $user = ($this->registerPaid)($order);
    $acceptance = \App\Models\Billing\Registration::where('user_id', $user->id)->firstOrFail()->legal_acceptance;
    expect($acceptance['version'])->toBe('test-v1')->and($acceptance['accepted_at'])->not->toBeEmpty();
    expect($user->isSuperAdmin())->toBeFalse()->and($order->fresh()->status)->toBe('pending_verification');
    $this->assertDatabaseCount('organisations', 0);
    $this->get('/dashboard')->assertRedirect('/email/verify');
    $verification = URL::temporarySignedRoute('verification.verify', now()->addMinutes(30), ['id' => $user->id, 'hash' => sha1($user->email)]);
    $this->get($verification)->assertRedirect('/login');
    $this->assertGuest();
    expect($order->fresh()->status)->toBe('active');
    $this->assertDatabaseCount('organisations', 1);
    $this->post('/login', ['email' => $user->email, 'password' => 'Strong-Test!Password123'])->assertRedirect('/dashboard');
    $this->get('/dashboard')->assertOk();
    $this->get('/customers')->assertOk();
    $this->get('/platform')->assertForbidden();
});

it('keeps the selected billing interval and configured price when entering checkout from plans', function () {
    foreach (['monthly' => 12345, 'yearly' => 120000] as $cycle => $amount) {
        $this->post('/plans/select', ['plan_id' => $this->plan->id, 'cycle' => $cycle])->assertRedirect('/checkout');
        $this->get('/checkout')->assertOk()->assertInertia(fn ($page) => $page->component('public/subscribe')
            ->where('cycle', $cycle)->where('plan.id', $this->plan->id)->where('plan.'.$cycle.'_amount', $amount));
        $this->get('/plans')->assertOk()->assertInertia(fn ($page) => $page->where('selectedCycle', $cycle));
    }
    $this->assertDatabaseCount('subscriptions', 0);
    $this->assertDatabaseCount('users', 0);
});

it('opens shared Get Started checkout with a backend-selected plan and the intended interval', function () {
    $this->withSession(['selected_offer' => ['plan_id' => $this->plan->id, 'cycle' => 'yearly']]);
    $this->from('/features')->post('/checkout/start')->assertRedirect('/checkout');
    $this->get('/checkout')->assertInertia(fn ($page) => $page->where('cycle', 'monthly')->where('plan.monthly_amount', 12345));
    $this->from('/plans')->post('/checkout/start', ['cycle' => 'yearly'])->assertRedirect('/checkout');
    $this->get('/checkout')->assertInertia(fn ($page) => $page->where('cycle', 'yearly')->where('plan.yearly_amount', 120000));
    $this->get('/checkout/start?cycle=monthly')->assertRedirect('/checkout');
    expect(session('selected_offer'))->toBe(['plan_id' => $this->plan->id, 'cycle' => 'monthly']);
    $this->assertDatabaseCount('subscriptions', 0);
    $this->assertDatabaseCount('users', 0);
});

it('uses an available default interval and returns clear errors without enabling unconfigured checkout', function () {
    $this->plan->update(['monthly_amount' => null]);
    $this->from('/')->post('/checkout/start')->assertRedirect('/checkout');
    expect(session('selected_offer.cycle'))->toBe('yearly');
    $this->from('/plans')->post('/checkout/start', ['cycle' => 'monthly'])->assertRedirect('/plans')->assertSessionHasErrors('checkout');
    $this->plan->update(['active' => false]);
    $this->from('/features')->post('/checkout/start')->assertRedirect('/features')->assertSessionHasErrors('checkout');
    $this->plan->update(['active' => true]);
    config(['billing.dummy_enabled' => false]);
    $this->from('/')->post('/checkout/start')->assertRedirect('/')->assertSessionHasErrors('checkout');
    $this->assertDatabaseCount('subscriptions', 0);
    $this->assertDatabaseCount('users', 0);
});

it('restores only authorized pending checkout contact details when changing billing interval', function () {
    $order = ($this->start)();
    $this->post('/plans/select', ['plan_id' => $this->plan->id, 'cycle' => 'yearly'])->assertRedirect('/checkout');
    $this->get('/checkout')->assertOk()->assertInertia(fn ($page) => $page->where('cycle', 'yearly')
        ->where('checkoutDetails.name', $this->details['name'])->where('checkoutDetails.email', $this->details['email']));
    $order->update(['checkout_expires_at' => now()->subMinute()]);
    $this->get('/checkout')->assertOk()->assertInertia(fn ($page) => $page->where('checkoutDetails', null));
    $order->update(['checkout_expires_at' => now()->addHour(), 'buyer_id' => User::factory()->create()->id]);
    $this->get('/checkout')->assertOk()->assertInertia(fn ($page) => $page->where('checkoutDetails', null));
});

it('keeps failed cancelled and pending payments inactive and allows failed or cancelled retries', function (string $outcome) {
    $order = ($this->start)();
    $payment = ($this->pay)($order, $outcome);
    expect($payment->status)->toBe($outcome)->and($order->fresh()->status)->toBe('pending_payment');
    $this->assertDatabaseCount('users', 0);
    $this->assertDatabaseCount('invoices', 0);
    if ($outcome !== 'pending') {
        $retried = ($this->pay)($order);
        expect($retried->status)->toBe('paid')->and($retried->id)->not->toBe($payment->id);
    } else {
        $this->get('/checkout/'.$order->id)->assertOk();
        expect($payment->fresh()->status)->toBe('pending');
    }
})->with(['failed', 'cancelled', 'pending']);

it('deduplicates repeated successful settlement and activation', function () {
    $order = ($this->start)();
    $payment = ($this->pay)($order);
    $this->post('/onboarding/'.$order->id.'/'.session('onboarding.'.$order->id), [
        'password' => 'short', 'password_confirmation' => 'different', 'terms' => false, 'policy_version' => 'test-v1',
    ])->assertSessionHasErrors(['password', 'terms']);
    $this->assertDatabaseCount('users', 0);
    $this->post('/checkout/'.$order->id.'/outcome', ['payment_id' => $payment->id, 'outcome' => 'paid'])->assertRedirect();
    $this->assertDatabaseCount('payment_transactions', 1);
    $this->assertDatabaseCount('invoices', 1);
    $user = ($this->registerPaid)($order);
    $user->forceFill(['email_verified_at' => now(), 'account_status' => 'active'])->save();
    app(PayFirstService::class)->activate($order);
    app(PayFirstService::class)->activate($order);
    $this->assertDatabaseCount('organisations', 1);
    $this->assertDatabaseCount('branches', 1);
    $this->assertDatabaseCount('subscriptions', 1);
});

it('recovers paid registration securely without a second charge and rejects token replay', function () {
    $order = ($this->start)();
    ($this->pay)($order);
    $oldToken = session('onboarding.'.$order->id);
    $this->flushSession();
    $this->post('/subscription/resume', ['email' => $this->details['email']])->assertRedirect()->assertSessionHas('success');
    $invitation = DB::table('billing_email_outbox')->where('event_key', 'like', 'invite:%')->latest('id')->first();
    $url = json_decode($invitation->payload, true)['action_url'];
    $this->get('/onboarding/'.$order->id.'/'.$oldToken)->assertNotFound();
    $this->get($url)->assertOk();
    $this->post($url, ['password' => 'Strong-Test!Password123', 'password_confirmation' => 'Strong-Test!Password123', 'terms' => true, 'policy_version' => 'test-v1'])->assertRedirect('/email/verify');
    $this->post('/logout');
    $this->get($url)->assertNotFound();
    $this->assertDatabaseCount('payment_transactions', 1);
    $this->assertDatabaseCount('users', 1);
});

it('rejects unauthorized checkout access forged success and direct unpaid registration', function () {
    $order = ($this->start)();
    $this->get('/checkout/'.$order->id.'?status=paid')->assertOk();
    expect($order->fresh()->status)->toBe('pending_payment');
    $this->post('/register', ['name' => 'Attacker', 'email' => 'attacker@example.test'])->assertStatus(422);
    $this->get('/onboarding/'.$order->id.'/forged')->assertNotFound();
    $this->flushSession();
    $this->get('/checkout/'.$order->id)->assertNotFound();
    $this->post('/checkout/'.$order->id.'/bank', ['bank' => 'Demo Bank A'])->assertNotFound();
    $this->assertDatabaseCount('users', 0);
});

it('disables the dummy gateway and its entitlements in production even when the setting is enabled', function () {
    $order = ($this->start)();
    $this->app->detectEnvironment(fn () => 'production');
    $this->withoutMiddleware(PreventRequestForgery::class);
    config(['billing.dummy_enabled' => true]);
    try {
        $this->get('/checkout/'.$order->id)->assertNotFound();
        $this->post('/checkout/'.$order->id.'/outcome', ['payment_id' => (string) Str::uuid(), 'outcome' => 'paid'])->assertNotFound();
        $this->post('/plans/select', ['plan_id' => $this->plan->id, 'cycle' => 'monthly'])->assertStatus(422);
    } finally {
        $this->app->detectEnvironment(fn () => 'testing');
    }
});

it('retains one public package and one administrator while preserving archived offers', function () {
    Plan::create(['name' => 'Historical offer', 'monthly_amount' => 9999, 'active' => true, 'archived_at' => now(), 'features' => ['dashboard' => true], 'limits' => ['users' => 1, 'agents' => 1, 'branches' => 1]]);
    $this->get('/plans')->assertOk()->assertInertia(fn ($p) => $p->has('plans', 1)->where('plans.0.id', $this->plan->id));
    $admin = User::factory()->create(['platform_role' => 'super_admin']);
    $this->assertDatabaseCount('subscription_plans', 2);
    expect(fn () => User::factory()->create(['platform_role' => 'super_admin']))->toThrow(UniqueConstraintViolationException::class);
    $this->actingAs($admin)->withSession(['auth.password_confirmed_at' => time()])->get('/platform/payments')->assertOk();
});

it('renews an expired subscriber in the same workspace and enforces suspension and tenant isolation', function () {
    $order = ($this->start)();
    ($this->pay)($order);
    $user = ($this->registerPaid)($order);
    $user->forceFill(['email_verified_at' => now(), 'account_status' => 'active'])->save();
    app(PayFirstService::class)->activate($order);
    $order->refresh();
    $org = $order->organisation_id;
    $order->update(['period_start' => now()->subMonths(2), 'period_end' => now()->subDay(), 'status' => 'expired']);
    $this->post('/logout');
    $this->post('/login', ['email' => $user->email, 'password' => 'Strong-Test!Password123'])->assertRedirect('/billing');
    $this->get('/dashboard')->assertRedirect('/billing');
    $this->post('/plans/select', ['plan_id' => $this->plan->id, 'cycle' => 'yearly'])->assertRedirect('/checkout');
    $this->post('/checkout', $this->details)->assertRedirect();
    $renewal = Subscription::where('id', '!=', $order->id)->firstOrFail();
    ($this->pay)($renewal);
    expect($renewal->fresh()->status)->toBe('active')->and($renewal->fresh()->organisation_id)->toBe($org);
    expect($renewal->fresh()->period_end->diffInMonths($renewal->fresh()->period_start, true))->toBeGreaterThanOrEqual(12);
    $this->assertDatabaseCount('organisations', 1);
    $this->assertDatabaseCount('users', 1);
    $this->get('/dashboard')->assertOk();
    $other = User::factory()->create();
    $this->actingAs($other)->get('/billing/orders/'.$renewal->id)->assertNotFound();
    $this->get('/checkout/'.$renewal->id)->assertNotFound();
    $admin = User::factory()->create(['platform_role' => 'super_admin']);
    $this->actingAs($admin)->withSession(['auth.password_confirmed_at' => time()]);
    $this->post('/platform/subscriptions/'.$renewal->id.'/state', ['action' => 'suspend', 'reason' => 'TEST suspension'])->assertRedirect();
    expect($renewal->fresh()->status)->toBe('suspended');
    $this->actingAs($user)->get('/dashboard')->assertRedirect('/billing');
    $this->actingAs($admin)->post('/platform/subscriptions/'.$renewal->id.'/state', ['action' => 'reactivate', 'reason' => 'TEST reactivation'])->assertRedirect();
    $this->actingAs($user)->get('/dashboard')->assertOk();
});

it('rejects expired checkout and onboarding links and queues email without claiming delivery', function () {
    $order = ($this->start)();
    $order->update(['checkout_expires_at' => now()->subMinute()]);
    $this->post('/checkout/'.$order->id.'/bank', ['bank' => 'Demo Bank A'])->assertStatus(409);
    $order->update(['checkout_expires_at' => now()->addHour()]);
    ($this->pay)($order);
    $token = session('onboarding.'.$order->id);
    $order->refresh()->update(['onboarding_expires_at' => now()->subMinute()]);
    $this->get('/onboarding/'.$order->id.'/'.$token)->assertNotFound();
    config(['mail.default' => 'log']);
    $this->artisan('billing:process')->assertSuccessful();
    expect(DB::table('billing_email_outbox')->where('status', 'sent')->count())->toBe(0);
    expect(DB::table('billing_email_outbox')->where('status', 'pending')->count())->toBeGreaterThan(0);
});

it('simulates failed and successful card renewals and a separately authorized FPX renewal without duplicating access', function () {
    $original = ($this->start)();
    ($this->pay)($original);
    $user = ($this->registerPaid)($original);
    $user->forceFill(['email_verified_at' => now(), 'account_status' => 'active'])->save();
    app(PayFirstService::class)->activate($original);
    $original->refresh()->update(['period_start' => now()->subMonths(2), 'period_end' => now()->subDay(), 'status' => 'expired']);
    $this->actingAs($user->fresh());
    $org = $original->organisation_id;
    $renewal = app(PayFirstService::class)->create($this->plan, 'monthly', $this->details, $user);
    $card = ['payment_method' => 'dummy_card', 'test_profile' => 'skybound_synthetic_card_v1', 'scenario' => 'declined'];
    $this->post('/checkout/'.$renewal->id.'/payment', $card)->assertRedirect();
    expect($renewal->fresh()->status)->toBe('pending_payment')->and($renewal->fresh()->period_end)->toBeNull();
    $this->get('/dashboard')->assertRedirect('/billing');
    $card['scenario'] = 'paid';
    $this->post('/checkout/'.$renewal->id.'/payment', $card)->assertRedirect();
    $end = $renewal->fresh()->period_end->toIso8601String();
    $this->post('/checkout/'.$renewal->id.'/payment', $card)->assertRedirect();
    expect($renewal->fresh()->status)->toBe('active')->and($renewal->fresh()->organisation_id)->toBe($org)
        ->and($renewal->fresh()->period_end->toIso8601String())->toBe($end);
    $next = app(PayFirstService::class)->create($this->plan, 'yearly', $this->details, $user);
    $this->post('/checkout/'.$next->id.'/payment', ['payment_method' => 'dummy_fpx', 'bank' => 'Demo Bank D'])->assertRedirect();
    expect($next->fresh()->status)->toBe('pending_payment');
    $attempt = Payment::where('subscription_id', $next->id)->firstOrFail();
    $this->post('/checkout/'.$next->id.'/outcome', ['payment_id' => $attempt->id, 'outcome' => 'paid'])->assertRedirect();
    $this->post('/checkout/'.$next->id.'/outcome', ['payment_id' => $attempt->id, 'outcome' => 'paid'])->assertRedirect();
    expect($next->fresh()->status)->toBe('active')->and($next->fresh()->period_start->toIso8601String())->toBe($end)
        ->and($next->fresh()->organisation_id)->toBe($org);
    $this->assertDatabaseCount('organisations', 1);
    $this->assertDatabaseCount('users', 1);
    expect(Payment::where('status', 'paid')->pluck('verified_reference')->unique()->count())->toBe(3);
});
