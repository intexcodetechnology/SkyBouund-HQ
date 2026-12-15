<?php

use App\Models\Billing\Invoice;
use App\Models\Billing\Payment;
use App\Models\Billing\Plan;
use App\Models\Billing\Subscription;
use App\Models\User;
use App\Services\Billing\BillingAccess;
use App\Services\Billing\BillingConfiguration;
use App\Services\Billing\PayFirstService;
use App\Services\Billing\SubscriberBilling;
use Database\Seeders\WorkspacePermissionSeeder;
use Illuminate\Foundation\Testing\DatabaseMigrations;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;

uses(DatabaseMigrations::class);
beforeEach(function () {
    $this->withoutVite();
    config(['billing.dummy_enabled' => true, 'mail.default' => 'log']);
    $this->actor = User::factory()->create();
    $this->org = (string) Str::uuid();
    $this->branch = (string) Str::uuid();
    DB::table('organisations')->insert(['id' => $this->org, 'name' => 'TEST Billing Workspace', 'workspace_status' => 'ready']);
    DB::table('branches')->insert(['id' => $this->branch, 'organisation_id' => $this->org, 'name' => 'Headquarters']);
    DB::table('organisation_members')->insert(['organisation_id' => $this->org, 'user_id' => $this->actor->id, 'is_admin' => true, 'active' => true]);
    DB::table('branch_memberships')->insert(['organisation_id' => $this->org, 'branch_id' => $this->branch, 'user_id' => $this->actor->id, 'active' => true]);
    (new WorkspacePermissionSeeder)->run();
    setPermissionsTeamId($this->org);
    $this->actor->assignRole('organization_admin');
    setPermissionsTeamId(null);
    $configuration = ['issuer_name' => 'TEST issuer', 'issuer_address' => 'TEST address', 'issuer_registration' => 'TEST', 'invoice_prefix' => 'TEST', 'payment_instructions' => 'No real payments', 'tax_mode' => 'none', 'terms_content' => 'TEST terms', 'privacy_content' => 'TEST privacy', 'policies_approved' => true, 'policy_version' => 'test-billing-v1'];
    DB::table('billing_settings')->insert(['id' => 1, 'configuration' => json_encode($configuration), 'next_invoice_number' => 1]);
    $this->plan = Plan::create(['name' => 'TEST Billing Plan', 'public_slot' => 1, 'active' => true, 'monthly_amount' => 12345, 'yearly_amount' => 120000, 'features' => array_fill_keys(BillingConfiguration::FEATURES, true), 'limits' => ['users' => 5, 'agents' => 3, 'branches' => 2]]);
    $this->details = ['name' => $this->actor->name, 'email' => $this->actor->email, 'company' => 'TEST Original Company', 'address' => 'TEST Original Address', 'registration_number' => 'TEST-REG'];
    DB::table('workspace_settings')->insert(['organisation_id' => $this->org, 'settings' => json_encode(['company_name' => 'TEST Billing Workspace', 'billing' => $this->details])]);
    $this->order = Subscription::create(['buyer_id' => $this->actor->id, 'organisation_id' => $this->org, 'plan_id' => $this->plan->id, 'cycle' => 'monthly', 'status' => 'active', 'payment_mode' => 'dummy', 'snapshot' => ['name' => $this->plan->name, 'currency' => 'MYR', 'subtotal' => 12345, 'tax' => 0, 'total' => 12345, 'tax_mode' => 'none', 'issuer' => $configuration, 'features' => $this->plan->features, 'limits' => $this->plan->limits, 'payment_instructions' => 'TEST'], 'billing_details' => $this->details, 'period_start' => now()->subDay(), 'period_end' => now()->addMonth(), 'activated_at' => now()]);
    $this->payment = Payment::create(['subscription_id' => $this->order->id, 'provider' => 'dummy', 'payment_method' => 'dummy_card', 'status' => 'paid', 'amount' => 12345, 'currency' => 'MYR', 'submitted_reference' => 'TEST-ORIGINAL', 'verified_reference' => 'TEST-PAID-'.Str::uuid(), 'verified_at' => now()]);
    $this->invoice = Invoice::create(['number' => 'TEST-ORIGINAL-INVOICE', 'organisation_id' => $this->org, 'subscription_id' => $this->order->id, 'payment_id' => $this->payment->id, 'issued_at' => now(), 'document' => ['test_document' => true, 'billing' => $this->details, 'pricing' => $this->order->snapshot, 'cycle' => 'monthly', 'period_start' => now()->subDay()->toIso8601String(), 'period_end' => now()->addMonth()->toIso8601String(), 'payment_reference' => $this->payment->verified_reference]]);
    $this->actingAs($this->actor);
    $this->settings = fn () => app(SubscriberBilling::class)->state($this->org);
    $this->addCards = function () {
        foreach (['demo-card-a', 'demo-card-b'] as $profile) {
            $this->post('/billing/organisations/'.$this->org.'/payment-methods', ['action' => 'add', 'profile' => $profile])->assertRedirect();
        }
    };
    $this->renewal = fn () => app(PayFirstService::class)->create($this->plan, 'monthly', $this->details, $this->actor);
    $this->pay = function ($order, $extra = []) {
        return $this->post('/checkout/'.$order->id.'/payment', array_replace(['payment_method' => 'dummy_card', 'test_profile' => 'skybound_synthetic_card_v1', 'scenario' => 'paid'], $extra));
    };
});

it('paginates real transactions and protects billing profiles documents and personal billing by role and organization', function () {
    for ($i = 0; $i < 12; $i++) {
        Payment::create(['subscription_id' => $this->order->id, 'provider' => 'dummy', 'payment_method' => 'dummy_fpx', 'bank_name' => 'Demo Bank A', 'status' => 'failed', 'amount' => 12345, 'currency' => 'MYR', 'submitted_reference' => 'TEST-FAILED-'.$i, 'created_at' => now()->addSeconds($i + 1)]);
    }
    $this->get('/billing')->assertOk()->assertInertia(fn ($page) => $page->component('billing/index')->where('currentSubscription.id', $this->order->id)->has('payments', 10)->where('transactionPagination.total', 13)->where('payments.0.submitted_reference', 'TEST-FAILED-11')->where('billingState.preferences.email_receipts', true));
    $this->get('/billing?page=2')->assertInertia(fn ($page) => $page->has('payments', 3));
    $this->get('/billing/transactions/'.$this->payment->id)->assertOk()->assertInertia(fn ($page) => $page->component('billing/transaction')->where('invoice.number', 'TEST-ORIGINAL-INVOICE'));
    $other = User::factory()->create();
    $this->actingAs($other)->get('/billing/transactions/'.$this->payment->id)->assertNotFound();
    $this->get('/billing?organisation='.$this->org)->assertNotFound();
    $this->post('/billing/organisations/'.$this->org.'/preferences', ['email_receipts' => false])->assertNotFound();
    $admin = User::factory()->create(['platform_role' => 'super_admin']);
    $this->actingAs($admin)->get('/billing')->assertRedirect('/platform');
    $this->post('/billing/organisations/'.$this->org.'/preferences', ['email_receipts' => false])->assertForbidden();
});

it('persists optional receipt preferences while retaining essential payment and account notifications', function () {
    $this->post('/billing/organisations/'.$this->org.'/preferences', ['email_receipts' => false])->assertRedirect();
    $order = ($this->renewal)();
    ($this->pay)($order)->assertRedirect();
    $payment = Payment::where('subscription_id', $order->id)->firstOrFail();
    expect(DB::table('billing_email_outbox')->where('event_key', 'receipt:'.$payment->id)->exists())->toBeTrue();
    expect(DB::table('billing_email_outbox')->where('event_key', 'optional-receipt:'.$payment->id)->exists())->toBeFalse();
    expect(($this->settings)()['preferences']['email_receipts'])->toBeFalse();
    $this->post('/billing/organisations/'.$this->org.'/preferences', ['email_receipts' => true])->assertRedirect();
    $this->post('/billing/organisations/'.$this->org.'/details', [...$this->details, 'email' => 'billing-inbox@example.test'])->assertRedirect();
    $next = ($this->renewal)();
    ($this->pay)($next)->assertRedirect();
    $p = Payment::where('subscription_id', $next->id)->firstOrFail();
    $email = DB::table('billing_email_outbox')->where('event_key', 'optional-receipt:'.$p->id)->first();
    expect($email->recipient)->toBe('billing-inbox@example.test')->and(json_decode($email->payload, true)['document_type'])->toBe('receipt')->and($email->status)->toBe('pending');
    $this->get('/billing')->assertInertia(fn ($page) => $page->where('billingState.preferences.email_receipts', true));
});

it('updates future billing information without changing issued invoice snapshots', function () {
    $old = $this->invoice->fresh()->document;
    $new = [...$this->details, 'name' => 'TEST New Contact', 'company' => 'TEST New Company', 'address' => 'TEST New Address', 'email' => 'new-billing@example.test', 'phone' => '+60125550000', 'registration_number' => null, 'tax_id' => null];
    $this->post('/billing/organisations/'.$this->org.'/details', $new)->assertRedirect();
    expect($this->invoice->fresh()->document)->toBe($old)->and(($this->settings)()['profile']['phone'])->toBe('+60125550000');
    $next = ($this->renewal)();
    ($this->pay)($next)->assertRedirect();
    expect(Invoice::where('subscription_id', $next->id)->firstOrFail()->document['billing']['email'])->toBe('new-billing@example.test');
    $this->post('/billing/organisations/'.$this->org.'/details', [...$new, 'email' => 'invalid'])->assertSessionHasErrors('email');
});

it('manages only predefined fictional methods and resets backup settings when methods are removed', function () {
    ($this->addCards)();
    $state = ($this->settings)();
    expect($state['methods'])->toHaveCount(2)->and($state['default_method_id'])->toBe($state['methods'][0]['id']);
    $id = $state['methods'][1]['id'];
    $this->post('/billing/organisations/'.$this->org.'/payment-methods', ['action' => 'default', 'method_id' => $id])->assertRedirect();
    $this->post('/billing/organisations/'.$this->org.'/preferences', ['backup_methods' => true])->assertRedirect();
    expect(($this->settings)()['preferences']['backup_methods'])->toBeTrue()->and(($this->settings)()['default_method_id'])->toBe($id);
    $this->post('/billing/organisations/'.$this->org.'/payment-methods', ['action' => 'add', 'profile' => 'demo-card-a'])->assertSessionHasErrors('profile');
    $this->post('/billing/organisations/'.$this->org.'/payment-methods', ['action' => 'add', 'profile' => 'demo-card-c', 'card_number' => 'REJECTED-INPUT'])->assertStatus(422);
    $this->post('/billing/organisations/'.$this->org.'/payment-methods', ['action' => 'add', 'profile' => 'dummy_fpx'])->assertSessionHasErrors('profile');
    $this->post('/billing/organisations/'.$this->org.'/payment-methods', ['action' => 'remove', 'method_id' => $id])->assertRedirect();
    expect(($this->settings)()['preferences']['backup_methods'])->toBeFalse()->and(($this->settings)()['methods'])->toHaveCount(1)->and(($this->settings)()['profile']['company'])->toBe('TEST Original Company');
    config(['billing.dummy_enabled' => false]);
    $this->post('/billing/organisations/'.$this->org.'/payment-methods', ['action' => 'add', 'profile' => 'demo-card-c'])->assertNotFound();
});

it('cancels at the paid period end and permits resuming without deleting access or data', function () {
    $end = $this->order->period_end->toIso8601String();
    $invoice = $this->invoice->fresh()->document;
    $this->post('/billing/orders/'.$this->order->id.'/cancel')->assertRedirect();
    expect($this->order->fresh()->cancel_at_period_end)->toBeTrue()->and($this->order->fresh()->period_end->toIso8601String())->toBe($end)->and(app(BillingAccess::class)->current($this->org)?->id)->toBe($this->order->id);
    $this->get('/dashboard')->assertOk();
    $this->assertDatabaseCount('organisations', 1);
    $this->post('/billing/orders/'.$this->order->id.'/resume')->assertRedirect();
    expect($this->order->fresh()->cancel_at_period_end)->toBeFalse()->and($this->invoice->fresh()->document)->toBe($invoice);
    $this->order->update(['period_end' => now()->subDay(), 'status' => 'expired']);
    $this->post('/billing/orders/'.$this->order->id.'/resume')->assertStatus(409);
});

it('simulates authorized saved-card fallback only after failure and keeps retries idempotent', function () {
    ($this->addCards)();
    $this->post('/billing/organisations/'.$this->org.'/preferences', ['backup_methods' => true])->assertRedirect();
    $next = ($this->renewal)();
    $data = ['scenario' => 'declined', 'use_saved_methods' => true, 'backup_scenario' => 'paid'];
    ($this->pay)($next, $data)->assertRedirect();
    expect($next->fresh()->status)->toBe('active');
    $attempts = Payment::where('subscription_id', $next->id)->orderBy('id')->get();
    expect($attempts)->toHaveCount(2)->and($attempts[0]->status)->toBe('failed')->and($attempts[1]->status)->toBe('paid');
    $end = $next->fresh()->period_end->toIso8601String();
    ($this->pay)($next, $data)->assertRedirect();
    expect($next->fresh()->period_end->toIso8601String())->toBe($end)->and(Payment::where('subscription_id', $next->id)->count())->toBe(2);
    $failed = ($this->renewal)();
    ($this->pay)($failed, ['scenario' => 'failed', 'use_saved_methods' => true, 'backup_scenario' => 'failed'])->assertRedirect();
    expect($failed->fresh()->status)->toBe('pending_payment')->and($failed->fresh()->period_end)->toBeNull();
    $pending = app(PayFirstService::class)->create($this->plan, 'yearly', $this->details, $this->actor);
    ($this->pay)($pending, ['scenario' => 'pending', 'use_saved_methods' => true, 'backup_scenario' => 'paid'])->assertRedirect();
    expect(Payment::where('subscription_id',$pending->id)->count())->toBe(1)->and($pending->fresh()->status)->toBe('pending_payment');
});
