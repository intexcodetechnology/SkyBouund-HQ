<?php

use App\Models\Billing\Invoice;
use App\Models\Billing\Payment;
use App\Models\Billing\Plan;
use App\Models\Billing\Subscription;
use App\Models\User;
use App\Services\Billing\PayFirstService;
use App\Services\Billing\PlatformPresentation;
use Illuminate\Foundation\Testing\DatabaseMigrations;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;

uses(DatabaseMigrations::class);

beforeEach(function () {
    $this->withoutVite();
    config(['billing.dummy_enabled' => true]);
    DB::table('billing_settings')->insert(['id' => 1, 'configuration' => json_encode([
        'issuer_name' => 'TEST issuer', 'issuer_address' => 'TEST address', 'issuer_registration' => 'TEST',
        'invoice_prefix' => 'TEST', 'payment_instructions' => 'TEST ONLY', 'tax_mode' => 'none',
        'terms_content' => 'TEST terms', 'privacy_content' => 'TEST privacy', 'policies_approved' => true, 'policy_version' => 'test-v1',
    ]), 'next_invoice_number' => 1, 'created_at' => now(), 'updated_at' => now()]);
    $this->plan = Plan::create(['name' => 'TEST Dual Gateway Plan', 'monthly_amount' => 12345, 'yearly_amount' => 120000,
        'public_slot' => 1, 'active' => true, 'features' => ['dashboard' => true], 'limits' => ['users' => 3, 'agents' => 2, 'branches' => 2]]);
    $this->checkout = function ($cycle = 'monthly') {
        $order = app(PayFirstService::class)->create($this->plan, $cycle, ['name' => 'TEST payer', 'email' => 'dual-'.Str::random(8).'@example.test', 'company' => 'TEST workspace']);
        $this->withSession(['pay_first_checkout' => $order->id]);

        return $order;
    };
    $this->card = fn ($order, $scenario) => $this->post('/checkout/'.$order->id.'/payment', [
        'payment_method' => 'dummy_card', 'test_profile' => 'skybound_synthetic_card_v1', 'scenario' => $scenario,
    ]);
});

it('persists every card and FPX outcome without premature entitlement', function () {
    foreach (['dummy_card' => ['paid', 'declined', 'failed', 'cancelled', 'pending'], 'dummy_fpx' => ['paid', 'failed', 'cancelled', 'pending']] as $method => $scenarios) {
        foreach ($scenarios as $scenario) {
            $order = ($this->checkout)($scenario === 'paid' ? 'yearly' : 'monthly');
            if ($method === 'dummy_card') {
                ($this->card)($order, $scenario)->assertRedirect('/checkout/'.$order->id);
            } else {
                $this->post('/checkout/'.$order->id.'/payment', ['payment_method' => $method, 'bank' => 'Demo Bank D'])->assertRedirect();
                $payment = Payment::where('subscription_id', $order->id)->firstOrFail();
                $this->post('/checkout/'.$order->id.'/outcome', ['payment_id' => $payment->id, 'outcome' => $scenario])->assertRedirect();
            }
            $payment = Payment::where('subscription_id', $order->id)->firstOrFail();
            expect($payment->payment_method)->toBe($method)->and($payment->simulation_scenario)->toBe($scenario)
                ->and($payment->status)->toBe($scenario === 'declined' ? 'failed' : $scenario)
                ->and($payment->amount)->toBe($scenario === 'paid' ? 120000 : 12345)
                ->and($payment->bank_name)->toBe($method === 'dummy_fpx' ? 'Demo Bank D' : null)
                ->and($order->fresh()->status)->toBe($scenario === 'paid' ? 'pending_registration' : 'pending_payment');
            expect(Invoice::where('subscription_id', $order->id)->count())->toBe($scenario === 'paid' ? 1 : 0);
        }
    }
    $this->assertDatabaseCount('organisations', 0);
    $this->assertDatabaseCount('users', 0);
});

it('keeps paid event and card request replay idempotent with separate test documents', function () {
    $order = ($this->checkout)();
    ($this->card)($order, 'paid')->assertRedirect();
    $payment = Payment::where('subscription_id', $order->id)->firstOrFail();
    ($this->card)($order, 'paid')->assertRedirect();
    $this->post('/checkout/'.$order->id.'/outcome', ['payment_id' => $payment->id, 'outcome' => 'paid'])->assertRedirect();
    $this->assertDatabaseCount('payment_transactions', 1);
    $this->assertDatabaseCount('invoices', 1);
    $invoice = Invoice::firstOrFail();
    expect($invoice->document['payment_method'])->toBe('dummy_card')->and($invoice->document['separate_receipt'])->toBeTrue();
    $invoicePdf = $this->get('/checkout/'.$order->id.'/document?type=invoice')->assertOk()->assertHeader('Content-Type', 'application/pdf')->getContent();
    $receiptPdf = $this->get('/checkout/'.$order->id.'/document?type=receipt')->assertOk()->assertHeader('Content-Disposition', 'attachment; filename="'.$invoice->number.'-receipt.pdf"')->getContent();
    expect(hash('sha256', $invoicePdf))->not->toBe(hash('sha256', $receiptPdf));
});

it('rejects credential-shaped fields mismatched payments and amount tampering', function () {
    $order = ($this->checkout)();
    $this->post('/checkout/'.$order->id.'/payment', ['payment_method' => 'dummy_card', 'test_profile' => 'skybound_synthetic_card_v1', 'scenario' => 'paid', 'card_number' => 'FORBIDDEN-INPUT', 'cvv' => 'FORBIDDEN'])->assertStatus(422)->assertSessionMissing('_old_input');
    $this->assertDatabaseCount('payment_transactions', 0);
    $this->post('/checkout/'.$order->id.'/payment', ['payment_method' => 'dummy_fpx', 'bank' => 'Demo Bank D'])->assertRedirect();
    $payment = Payment::firstOrFail();
    $this->post('/checkout/'.$order->id.'/outcome', ['payment_id' => $payment->id, 'outcome' => 'declined'])->assertStatus(422);
    $payment->update(['amount' => 1]);
    $this->post('/checkout/'.$order->id.'/outcome', ['payment_id' => $payment->id, 'outcome' => 'paid'])->assertStatus(409);
    $other = ($this->checkout)();
    $this->post('/checkout/'.$other->id.'/outcome', ['payment_id' => $payment->id, 'outcome' => 'paid'])->assertNotFound();
    expect($payment->fresh()->status)->toBe('pending');
    $this->assertDatabaseCount('invoices', 0);
});

it('requires method bank and synthetic profile and blocks cross-account access and production simulation', function () {
    $order = ($this->checkout)();
    $this->post('/checkout/'.$order->id.'/payment', [])->assertSessionHasErrors('payment_method');
    $this->post('/checkout/'.$order->id.'/payment', ['payment_method' => 'dummy_card'])->assertSessionHasErrors(['test_profile', 'scenario']);
    $this->post('/checkout/'.$order->id.'/payment', ['payment_method' => 'dummy_fpx'])->assertSessionHasErrors('bank');
    $this->actingAs(User::factory()->create())->post('/checkout/'.$order->id.'/payment', [])->assertNotFound();
    auth()->logout();
    $this->withoutMiddleware(\Illuminate\Foundation\Http\Middleware\PreventRequestForgery::class);
    app()->instance('env', 'production');
    try {
        $this->get('/checkout/'.$order->id)->assertNotFound();
        $this->post('/checkout/'.$order->id.'/payment', [])->assertNotFound();
        $this->post('/checkout/'.$order->id.'/outcome', [])->assertNotFound();
    } finally {
        app()->instance('env', 'testing');
    }
});

it('filters saved admin transactions by method and preserves subscription billing context', function () {
    $card = ($this->checkout)(); ($this->card)($card, 'paid')->assertRedirect();
    $fpx = ($this->checkout)('yearly');
    $this->post('/checkout/'.$fpx->id.'/payment', ['payment_method' => 'dummy_fpx', 'bank' => 'Demo Bank B'])->assertRedirect();
    foreach (['dummy_card', 'dummy_fpx'] as $method) {
        $data = app(PlatformPresentation::class)->management(\Illuminate\Http\Request::create('/platform/payments', 'GET', ['method' => $method]), 'Payments');
        expect($data['total'])->toBe(1)->and($data['rows'][0]->payment_method)->toBe($method)->and($data['rows'][0]->plan)->toBe('TEST Dual Gateway Plan');
    }
});

it('records authorized test refunds once for both methods without moving money or retaining registration access', function () {
    $orders = [];
    foreach (['dummy_card', 'dummy_fpx'] as $method) {
        $order = ($this->checkout)();
        if ($method === 'dummy_card') {
            ($this->card)($order, 'paid')->assertRedirect();
        } else {
            $this->post('/checkout/'.$order->id.'/payment', ['payment_method' => 'dummy_fpx', 'bank' => 'Demo Bank C'])->assertRedirect();
            $payment = Payment::where('subscription_id', $order->id)->firstOrFail();
            $this->post('/checkout/'.$order->id.'/outcome', ['payment_id' => $payment->id, 'outcome' => 'paid'])->assertRedirect();
        }
        $orders[] = $order;
    }
    $admin = User::factory()->create(['platform_role' => 'super_admin']);
    $this->actingAs($admin)->withSession(['auth.password_confirmed_at' => time()]);
    foreach ($orders as $order) {
        $payment = Payment::where('subscription_id', $order->id)->firstOrFail();
        foreach ([1, 2] as $replay) {
            $this->post('/platform/billing/payments/'.$payment->id.'/refund', ['reason' => 'TEST refund simulation'])->assertRedirect();
        }
        expect($payment->fresh()->status)->toBe('refunded')->and($order->fresh()->status)->toBe('cancelled');
        expect(DB::table('billing_audit_logs')->where('action', 'dummy.payment_refunded')->where('entity_id', $payment->id)->count())->toBe(1);
    }
    $this->assertDatabaseCount('organisations', 0);
});
