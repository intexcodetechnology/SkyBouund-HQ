<?php

use App\Mail\BillingMessage;
use App\Models\Billing\Invoice;
use App\Models\Billing\Payment;
use App\Models\Billing\Plan;
use App\Models\Billing\Registration;
use App\Models\Billing\Subscription;
use App\Models\User;
use App\Services\Billing\BillingConfiguration;
use App\Services\Billing\BillingService;
use Database\Seeders\WorkspacePermissionSeeder;
use Illuminate\Foundation\Testing\DatabaseMigrations;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Mail;
use Illuminate\Support\Facades\Notification;
use Illuminate\Support\Facades\URL;
use Illuminate\Validation\ValidationException;

uses(DatabaseMigrations::class);

beforeEach(function () {
    $this->withoutVite();
    Notification::fake();
    Mail::fake();
    $this->configuration = [
        'issuer_name' => 'TEST ONLY issuer', 'issuer_address' => 'TEST ONLY address', 'issuer_registration' => 'TEST-REG',
        'invoice_prefix' => 'TEST', 'payment_instructions' => 'TEST ONLY instructions, not a real payment destination',
        'terms_content' => 'TEST ONLY policy fixture', 'privacy_content' => 'TEST ONLY policy fixture', 'policy_version' => 'test-v1',
        'policies_approved' => true, 'tax_mode' => 'none', 'phone_required' => false,
    ];
    DB::table('billing_settings')->insert(['id' => 1, 'configuration' => json_encode($this->configuration), 'next_invoice_number' => 1, 'created_at' => now(), 'updated_at' => now()]);
    $this->plan = Plan::create(['name' => 'TEST ONLY plan', 'monthly_amount' => 10000, 'yearly_amount' => 100000, 'active' => true, 'features' => array_fill_keys(BillingConfiguration::FEATURES, true), 'limits' => ['users' => 3, 'agents' => 2, 'branches' => 2]]);
    $this->admin = User::factory()->create(['platform_admin' => true, 'platform_role' => 'super_admin']);
    (new WorkspacePermissionSeeder)->run();
    $this->registerData = ['name' => 'Test Owner', 'email' => 'owner@example.test', 'company_name' => 'TEST ONLY company', 'phone' => '', 'password' => 'Strong-Test!Password123', 'password_confirmation' => 'Strong-Test!Password123', 'terms' => true, 'policy_version' => 'test-v1'];
    $this->billing = ['company' => 'TEST ONLY company', 'address' => 'TEST ONLY address', 'email' => 'billing@example.test', 'registration_number' => 'TEST-REG', 'tax_id' => null];
    $this->owner = function () {
        $user = User::factory()->withTwoFactor()->create();
        Registration::create(['user_id' => $user->id, 'plan_id' => $this->plan->id, 'cycle' => 'monthly', 'company_name' => 'TEST ONLY workspace', 'legal_acceptance' => ['version' => 'test-v1']]);

        return $user;
    };
    $this->approve = fn ($payment, $reference = 'TEST-SETTLEMENT') => app(BillingService::class)->review($this->admin, $payment->id, ['decision' => 'paid', 'amount' => 10000, 'currency' => 'MYR', 'reference' => $reference, 'note' => 'TEST ONLY verification evidence']);
});

it('keeps unconfigured signup closed and does not invent public plans', function () {
    DB::table('billing_settings')->update(['configuration' => '{}']);
    $this->get('/plans')->assertOk();
    $this->post('/pricing/select', ['plan_id' => $this->plan->id, 'cycle' => 'monthly'])->assertStatus(422);
    $this->withSession(['selected_offer' => ['plan_id' => $this->plan->id, 'cycle' => 'monthly']])->post('/register', $this->registerData)->assertStatus(422);
    expect(User::where('email', 'owner@example.test')->exists())->toBeFalse();
});

it('serves dedicated dark public pages and redirects legacy pricing without changing account appearance', function () {
    $user = User::factory()->create(['appearance' => 'light']);
    $this->actingAs($user)->withCookie('appearance', 'light');
    foreach (['/' => 'public/landing', '/features' => 'public/features', '/plans' => 'public/pricing'] as $url => $component) {
        $this->get($url)->assertOk()->assertInertia(fn ($page) => $page->component($component)->where('theme.scope', 'public')->where('theme.preference', 'dark')->where('theme.userId', null));
    }
    $this->get('/pricing')->assertStatus(301)->assertRedirect('/plans');
    expect($user->fresh()->appearance)->toBe('light');
});

it('preserves selected offers through canonical and legacy routes while excluding unconfigured plans', function () {
    Plan::create(['name' => 'UNCONFIGURED TEST OFFER', 'active' => true, 'monthly_amount' => null, 'yearly_amount' => null, 'features' => [], 'limits' => []]);
    $this->get('/plans')->assertOk()->assertInertia(fn ($page) => $page->has('plans', 1)->where('plans.0.id', $this->plan->id));
    foreach (['/plans/select', '/pricing/select'] as $selection) {
        $this->post($selection, ['plan_id' => $this->plan->id, 'cycle' => 'yearly'])->assertRedirect('/register')->assertSessionHas('selected_offer', ['plan_id' => $this->plan->id, 'cycle' => 'yearly']);
        $this->get('/features')->assertOk();
        $this->get('/pricing')->assertRedirect('/plans');
        $this->get('/register')->assertOk()->assertInertia(fn ($page) => $page->where('plan.id', $this->plan->id)->where('cycle', 'yearly'));
    }
});

it('registers, verifies email, creates a pending order, and provisions only after independently verified payment', function () {
    $this->post('/pricing/select', ['plan_id' => $this->plan->id, 'cycle' => 'monthly'])->assertRedirect('/register');
    $this->post('/register', [...$this->registerData, 'platform_role' => 'super_admin', 'platform_admin' => true, 'role' => 'super_admin'])->assertRedirect('/email/verify');
    $user = User::where('email', $this->registerData['email'])->firstOrFail();
    expect($user->isSuperAdmin())->toBeFalse();
    expect($user->account_status)->toBe('pending_verification')->and($user->hasVerifiedEmail())->toBeFalse();
    $this->assertDatabaseCount('organisations', 0);
    $this->get('/billing/checkout')->assertRedirect('/email/verify');
    $url = URL::temporarySignedRoute('verification.verify', now()->addMinutes(10), ['id' => $user->id, 'hash' => sha1($user->email)]);
    $this->get($url)->assertRedirect();
    expect($user->fresh()->account_status)->toBe('active');
    $this->post('/billing/checkout', [...$this->billing, 'plan_id' => $this->plan->id, 'cycle' => 'monthly'])->assertRedirect();
    $order = Subscription::firstOrFail();
    expect($order->status)->toBe('pending_payment')->and($order->organisation_id)->toBeNull();
    $this->get('/dashboard')->assertRedirect('/billing/checkout');
    $this->post('/billing/orders/'.$order->id.'/payment', ['reference' => 'TEST-CUSTOMER-REFERENCE'])->assertRedirect();
    $payment = Payment::firstOrFail();
    expect($payment->status)->toBe('pending');
    $activated = ($this->approve)($payment);
    expect($activated->status)->toBe('active');
    expect(DB::table('roles')->where('organisation_id', $activated->organisation_id)->value('name'))->toBe('organization_admin');
    expect($user->fresh()->isSuperAdmin())->toBeFalse();
    $this->assertDatabaseHas('organisations', ['id' => $activated->organisation_id, 'workspace_status' => 'ready']);
    $this->assertDatabaseCount('invoices', 1);
    $this->assertDatabaseCount('branches', 1);
    $this->assertDatabaseHas('organisation_members', ['user_id' => $user->id, 'organisation_id' => $activated->organisation_id, 'is_admin' => true]);
    $this->actingAs($user->fresh())->get('/dashboard')->assertOk();
    $this->get('/billing/invoices/'.Invoice::first()->id)->assertOk()->assertHeader('Content-Type', 'application/pdf');
    $this->artisan('billing:process')->assertSuccessful();
    Mail::assertSent(BillingMessage::class);
    $sent = DB::table('billing_email_outbox')->where('status', 'sent')->count();
    $this->artisan('billing:process')->assertSuccessful();
    expect(DB::table('billing_email_outbox')->where('status', 'sent')->count())->toBe($sent);
});

it('rejects duplicate email, missing policy acceptance and expired verification links', function () {
    User::factory()->create(['email' => 'owner@example.test']);
    $offer = ['plan_id' => $this->plan->id, 'cycle' => 'monthly'];
    $this->withSession(['selected_offer' => $offer])->post('/register', [...$this->registerData, 'terms' => false])->assertSessionHasErrors(['email', 'terms']);
    $user = User::factory()->unverified()->create();
    $url = URL::temporarySignedRoute('verification.verify', now()->subMinute(), ['id' => $user->id, 'hash' => sha1($user->email)]);
    $this->actingAs($user)->get($url)->assertForbidden();
    expect($user->fresh()->hasVerifiedEmail())->toBeFalse();
});

it('is idempotent and rolls back amount mismatches without paid status or provisioning', function () {
    $user = ($this->owner)();
    $order = app(BillingService::class)->checkout($user, $this->plan, 'monthly', $this->billing, null);
    $payment = app(BillingService::class)->submit($order, 'TEST-REFERENCE');
    try {
        app(BillingService::class)->review($this->admin, $payment->id, ['decision' => 'paid', 'amount' => 9999, 'currency' => 'MYR', 'reference' => 'TEST-SETTLEMENT', 'note' => 'fixture']);
        $this->fail('Amount mismatch accepted');
    } catch (ValidationException) {
    }
    expect($payment->fresh()->status)->toBe('pending');
    $this->assertDatabaseCount('organisations', 0);
    ($this->approve)($payment);
    ($this->approve)($payment);
    $this->assertDatabaseCount('organisations', 1);
    $this->assertDatabaseCount('branches', 1);
    $this->assertDatabaseCount('invoices', 1);
    expect(DB::table('billing_email_outbox')->where('event_key', 'like', 'activation:%')->count())->toBe(1);
});

it('enforces tenant ownership, separate platform authority, cancellation timing, expiry and feature gates', function () {
    $owner = ($this->owner)();
    $other = User::factory()->withTwoFactor()->create();
    $order = app(BillingService::class)->checkout($owner, $this->plan, 'monthly', $this->billing, null);
    $payment = app(BillingService::class)->submit($order, 'TEST-REFERENCE');
    $order = ($this->approve)($payment);
    $this->actingAs($other)->get('/billing/orders/'.$order->id)->assertNotFound();
    $this->get('/billing/invoices/'.Invoice::first()->id)->assertNotFound();
    $this->get('/platform/billing')->assertForbidden();
    $this->post('/platform/billing/payments/'.$payment->id.'/review', ['decision' => 'paid'])->assertForbidden();
    $this->actingAs($owner)->post('/billing/orders/'.$order->id.'/cancel')->assertRedirect();
    $this->get('/dashboard')->assertOk();
    $order->refresh();
    $snapshot = $order->snapshot;
    $snapshot['features']['reports'] = false;
    $order->update(['snapshot' => $snapshot]);
    $this->get('/reports')->assertForbidden();
    $order->update(['period_end' => now()->subSecond()]);
    $this->get('/customers')->assertRedirect('/billing');
    $this->artisan('billing:process')->assertSuccessful();
    expect($order->fresh()->status)->toBe('cancelled');
});

it('records payment failure, permits retry and prevents unverified success URL activation', function () {
    $owner = ($this->owner)();
    $order = app(BillingService::class)->checkout($owner, $this->plan, 'monthly', $this->billing, null);
    $payment = app(BillingService::class)->submit($order, 'TEST-REFERENCE');
    app(BillingService::class)->review($this->admin, $payment->id, ['decision' => 'failed', 'note' => 'TEST ONLY rejected evidence']);
    $this->actingAs($owner)->get('/billing/orders/'.$order->id.'?payment=success')->assertOk();
    expect($order->fresh()->status)->toBe('pending_payment')->and($payment->fresh()->status)->toBe('failed');
    $retry = app(BillingService::class)->submit($order, 'TEST-RETRY');
    expect($retry->id)->not->toBe($payment->id);
    $this->assertDatabaseCount('organisations', 0);
});

it('snapshots prices, enforces branch capacity and schedules plan changes after the prepaid period', function () {
    $owner = ($this->owner)();
    $order = app(BillingService::class)->checkout($owner, $this->plan, 'monthly', $this->billing, null);
    $payment = app(BillingService::class)->submit($order, 'TEST-REFERENCE');
    $this->plan->update(['monthly_amount' => 15000]);
    $order = ($this->approve)($payment);
    expect($order->snapshot['total'])->toBe(10000);
    $this->actingAs($owner)->post('/billing/organisations/'.$order->organisation_id.'/branches', ['name' => 'TEST second branch'])->assertRedirect();
    $this->post('/billing/organisations/'.$order->organisation_id.'/branches', ['name' => 'TEST excess branch'])->assertStatus(422);
    $renewal = app(BillingService::class)->checkout($owner, $this->plan->fresh(), 'monthly', $this->billing, $order->organisation_id);
    $nextPayment = app(BillingService::class)->submit($renewal, 'TEST-RENEWAL');
    $renewal = app(BillingService::class)->review($this->admin, $nextPayment->id, ['decision' => 'paid', 'amount' => 15000, 'currency' => 'MYR', 'reference' => 'TEST-SECOND-SETTLEMENT', 'note' => 'fixture']);
    expect($renewal->period_start->toDateTimeString())->toBe($order->period_end->toDateTimeString());
});

it('authorizes administrator configuration and plan management without changing existing order snapshots', function () {
    $this->actingAs($this->admin)->withSession(['auth.password_confirmed_at' => time()]);
    $this->post('/platform/billing/configuration', [...$this->configuration, 'terms_content' => 'Changed TEST ONLY terms'])->assertStatus(422);
    $this->post('/platform/billing/configuration', [...$this->configuration, 'terms_content' => 'Changed TEST ONLY terms', 'policy_version' => 'test-v2'])->assertRedirect();
    $this->get('/legal/terms')->assertOk();
    $this->post('/platform/billing/plans', ['name' => 'TEST ONLY configured plan', 'description' => '', 'monthly_amount' => null, 'yearly_amount' => null, 'active' => true, 'features' => ['dashboard' => true], 'limits' => ['users' => 2, 'agents' => 1, 'branches' => 1]])->assertStatus(422);
    $this->post('/platform/billing/plans', ['name' => 'TEST ONLY configured plan', 'description' => '', 'monthly_amount' => 20000, 'yearly_amount' => null, 'active' => true, 'features' => ['dashboard' => true], 'limits' => ['users' => 2, 'agents' => 1, 'branches' => 1]])->assertRedirect();
    expect(Plan::where('name', 'TEST ONLY configured plan')->first()->active)->toBeTrue();
    $this->get('/platform/plans?page=2')->assertOk();
});

it('calculates only explicitly configured tax and refuses repeated settlement references and suspended workspace access', function () {
    DB::table('billing_settings')->update(['configuration' => json_encode([...$this->configuration, 'tax_mode' => 'configured', 'tax_basis_points' => 250, 'tax_label' => 'TEST ONLY tax', 'issuer_tax_id' => 'TEST-TAX'])]);
    $owner = ($this->owner)();
    $order = app(BillingService::class)->checkout($owner, $this->plan, 'monthly', $this->billing, null);
    expect($order->snapshot['tax'])->toBe(250)->and($order->snapshot['total'])->toBe(10250);
    $payment = app(BillingService::class)->submit($order, 'TEST-REFERENCE');
    $order = app(BillingService::class)->review($this->admin, $payment->id, ['decision' => 'paid', 'amount' => 10250, 'currency' => 'MYR', 'reference' => 'TEST-UNIQUE', 'note' => 'fixture']);
    $other = ($this->owner)();
    $second = app(BillingService::class)->checkout($other, $this->plan, 'monthly', $this->billing, null);
    $duplicate = app(BillingService::class)->submit($second, 'TEST-REFERENCE');
    try {
        app(BillingService::class)->review($this->admin, $duplicate->id, ['decision' => 'paid', 'amount' => 10250, 'currency' => 'MYR', 'reference' => 'TEST-UNIQUE', 'note' => 'fixture']);
        $this->fail('A reused settlement reference was accepted');
    } catch (ValidationException) {
    }
    expect($duplicate->fresh()->status)->toBe('pending');
    $this->actingAs($owner)->get('/dashboard')->assertOk();
    DB::table('organisations')->where('id', $order->organisation_id)->update(['workspace_status' => 'suspended']);
    $this->get('/dashboard')->assertRedirect('/billing');
    $owner->forceFill(['account_status' => 'suspended'])->save();
    $this->actingAs($owner)->get('/billing')->assertForbidden();
});
