<?php

use App\Models\Billing\Invoice;
use App\Models\Billing\Payment;
use App\Models\Billing\Plan;
use App\Models\Billing\Registration;
use App\Models\Billing\Subscription;
use App\Models\User;
use Illuminate\Foundation\Testing\DatabaseMigrations;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;

uses(DatabaseMigrations::class);

beforeEach(function () {
    $this->withoutVite();
    $this->owner = User::factory()->create(['platform_role' => 'super_admin']);
    $this->subscriber = User::factory()->create(['name' => 'Presentation Subscriber']);
    $this->org = (string) Str::uuid();
    $this->branch = (string) Str::uuid();
    DB::table('organisations')->insert(['id' => $this->org, 'name' => 'TEST Presentation Workspace', 'workspace_status' => 'ready', 'created_at' => now(), 'updated_at' => now()]);
    DB::table('branches')->insert(['id' => $this->branch, 'organisation_id' => $this->org, 'name' => 'Headquarters', 'created_at' => now(), 'updated_at' => now()]);
    $this->plan = Plan::create(['name' => 'TEST Presentation Plan', 'public_slot' => 1, 'active' => false, 'features' => ['dashboard' => true], 'limits' => ['users' => 2, 'agents' => 1, 'branches' => 1]]);
    $reg = Registration::create(['user_id' => $this->subscriber->id, 'plan_id' => $this->plan->id, 'cycle' => 'monthly', 'company_name' => 'TEST Presentation Workspace', 'organisation_id' => $this->org, 'legal_acceptance' => []]);
    $snapshot = ['name' => $this->plan->name, 'currency' => 'MYR', 'total' => 12345, 'subtotal' => 12345, 'tax' => 0, 'tax_mode' => 'none', 'features' => ['dashboard' => true], 'limits' => ['users' => 2, 'agents' => 1, 'branches' => 1], 'issuer' => ['issuer_name' => 'TEST issuer', 'issuer_address' => 'TEST address', 'issuer_registration' => 'TEST ONLY']];
    $billing = ['name' => $this->subscriber->name, 'company' => 'TEST Presentation Workspace', 'email' => $this->subscriber->email, 'address' => '', 'registration_number' => ''];
    $this->subscription = Subscription::create(['buyer_id' => $this->subscriber->id, 'registration_id' => $reg->id, 'organisation_id' => $this->org, 'plan_id' => $this->plan->id, 'cycle' => 'monthly', 'status' => 'active', 'payment_mode' => 'dummy', 'snapshot' => $snapshot, 'billing_details' => $billing, 'period_start' => now()->subDay(), 'period_end' => now()->addMonth()]);
    $this->payment = Payment::create(['subscription_id' => $this->subscription->id, 'provider' => 'dummy', 'status' => 'paid', 'amount' => 12345, 'currency' => 'MYR', 'submitted_reference' => 'TEST-PRESENTATION-REF', 'verified_reference' => 'TEST-PRESENTATION-SETTLED', 'verified_at' => now()]);
    $this->invoice = Invoice::create(['number' => 'TEST-PRESENTATION-INVOICE', 'organisation_id' => $this->org, 'subscription_id' => $this->subscription->id, 'payment_id' => $this->payment->id, 'issued_at' => now(), 'document' => ['test_document' => true, 'billing' => $billing, 'pricing' => $snapshot, 'cycle' => 'monthly', 'period_start' => '', 'period_end' => '', 'payment_reference' => 'TEST-PRESENTATION-SETTLED']]);
    $this->actingAs($this->owner)->withSession(['auth.password_confirmed_at' => time()]);
});

it('masks sensitive CRM and billing metadata before it reaches the browser', function () {
    DB::table('audit_events')->insert(['id' => (string) Str::uuid(), 'organisation_id' => $this->org, 'branch_id' => $this->branch, 'actor_user_id' => $this->subscriber->id, 'action' => 'customer.updated', 'entity_type' => 'customer', 'entity_id' => (string) Str::uuid(), 'metadata' => json_encode(['password' => 'never-show-this-secret', 'icNumber' => '901010101234', 'nested' => ['access_token' => 'private-access-token'], 'count' => 3]), 'created_at' => now(), 'updated_at' => now()]);
    $this->get('/platform/audit?event=customer.updated')->assertOk()->assertDontSee('never-show-this-secret')->assertDontSee('901010101234')->assertDontSee('private-access-token')->assertInertia(fn ($page) => $page
        ->component('platform/billing')->has('rows', 1)->where('rows.0.source', 'crm')
        ->where('rows.0.metadata.password', '[redacted]')->where('rows.0.metadata.icNumber', '[redacted]')->where('rows.0.metadata.nested.access_token', '[redacted]')->where('rows.0.metadata.count', 3));
});

it('paginates tied audit timestamps across both sources without duplicate or missing events', function () {
    $time = now()->subMinute()->startOfSecond();
    foreach (range(1, 35) as $i) {
        DB::table('billing_audit_logs')->insert(['actor_id' => $this->owner->id, 'organisation_id' => $this->org, 'action' => 'customer.updated', 'entity_id' => 'billing-'.$i, 'metadata' => '{}', 'created_at' => $time]);
    }
    DB::table('audit_events')->insert(['id' => (string) Str::uuid(), 'organisation_id' => $this->org, 'branch_id' => $this->branch, 'actor_user_id' => $this->subscriber->id, 'action' => 'customer.updated', 'entity_type' => 'customer', 'entity_id' => 'crm-event', 'metadata' => '{}', 'created_at' => $time, 'updated_at' => $time]);
    $response = $this->get('/platform/audit?event=customer.updated')->assertOk()->assertInertia(fn ($page) => $page->has('rows', 30)->where('total', 36));
    $first = collect($response->inertiaProps('rows'))->pluck('entity_id')->all();
    $cursor = $response->inertiaProps('nextCursor');
    expect($cursor)->toBeString();
    $response = $this->get('/platform/audit?event=customer.updated&cursor='.urlencode($cursor))->assertOk()->assertInertia(fn ($page) => $page->has('rows', 6)->where('nextCursor', null));
    $second = collect($response->inertiaProps('rows'))->pluck('entity_id')->all();
    expect(array_intersect($first, $second))->toBe([])->and(count(array_unique([...$first, ...$second])))->toBe(36);
});

it('supports real directory sorting role filtering and subscription status filtering', function () {
    $this->get('/platform/users?role=subscriber&sort=name&direction=asc')->assertOk()->assertInertia(fn ($page) => $page->has('rows', 1)->where('rows.0.name', $this->subscriber->name)->where('total', 1));
    $this->get('/platform/subscribers?status=active')->assertOk()->assertInertia(fn ($page) => $page->has('rows', 1)->where('rows.0.subscription_status', 'active'));
    $this->get('/platform/subscribers?search=absent-subscriber')->assertOk()->assertInertia(fn ($page) => $page->has('rows', 0));
});

it('renders management records with working filters and does not modify financial state', function () {
    foreach (['organizations', 'subscriptions', 'payments', 'invoices', 'plans', 'configuration'] as $path) {
        $this->get('/platform/'.$path)->assertOk();
    }
    $this->get('/platform/payments?mode=dummy&status=paid&search=TEST-PRESENTATION')->assertInertia(fn ($page) => $page->has('rows', 1)->where('rows.0.provider', 'dummy')->where('rows.0.amount', 12345));
    $this->get('/platform/payments?mode=live')->assertInertia(fn ($page) => $page->has('rows', 0));
    $this->get('/platform/invoices?search=TEST-PRESENTATION-INVOICE')->assertInertia(fn ($page) => $page->has('rows', 1)->where('rows.0.number', 'TEST-PRESENTATION-INVOICE'));
    $this->get('/platform/billing/invoices/'.$this->invoice->id.'?view=1')->assertOk()->assertHeader('Content-Disposition', 'inline; filename="TEST-PRESENTATION-INVOICE.pdf"');
    expect($this->payment->fresh()->status)->toBe('paid')->and($this->subscription->fresh()->status)->toBe('active');
});

it('uses actual overview trends and never includes simulated receipts in real funds', function () {
    $this->get('/platform')->assertOk()->assertInertia(fn ($page) => $page->where('metrics.subscribers', 1)->where('metrics.users', 2)->where('metrics.revenue_minor', 0)->where('metrics.test_receipts_minor', 12345)->has('trends', 6));
});

it('rejects malformed filters and withholds secret configuration values', function () {
    DB::table('billing_settings')->insert(['id' => 1, 'configuration' => json_encode(['issuer_name' => 'TEST issuer', 'gateway_secret' => 'never-expose-gateway-secret']), 'created_at' => now(), 'updated_at' => now()]);
    $this->get('/platform/configuration')->assertOk()->assertDontSee('never-expose-gateway-secret');
    $cursor = base64_encode(json_encode(['time' => [], 'source' => 'crm', 'id' => 'bad']));
    $this->get('/platform/audit?cursor='.urlencode($cursor))->assertStatus(422);
    $this->get('/platform/payments?sort=unsafe-column')->assertSessionHasErrors('sort');
    $this->get('/platform/audit?from=2026-12-15&to=2026-12-01')->assertSessionHasErrors('to');
    $this->actingAs($this->subscriber);
    foreach (['audit', 'payments', 'invoices', 'plans', 'configuration', 'users', 'organizations', 'subscriptions'] as $path) {
        $this->get('/platform/'.$path)->assertForbidden();
    }
});

it('shows the plan in use even when a renewal checkout or extra-agent order is newer', function () {
    $copy = fn (array $changes) => Subscription::create([...$this->subscription->only(['buyer_id', 'organisation_id', 'plan_id', 'cycle', 'payment_mode', 'snapshot', 'billing_details']), ...$changes]);
    $copy(['status' => 'pending_payment', 'cycle' => 'yearly'])->forceFill(['created_at' => now()->addMinute()])->save();
    $copy(['status' => 'completed', 'purchase_type' => 'extra_users', 'parent_subscription_id' => $this->subscription->id, 'period_start' => now(), 'period_end' => now()->addMonth()])->forceFill(['created_at' => now()->addMinutes(2)])->save();
    $this->get('/platform/subscribers')->assertOk()->assertInertia(fn ($page) => $page->has('rows', 1)
        ->where('rows.0.subscription_id', $this->subscription->id)->where('rows.0.subscription_status', 'active')->where('rows.0.cycle', 'monthly')
        ->where('rows.0.plan', 'TEST Presentation Plan')->where('rows.0.price', 12345)->where('rows.0.is_test', 1)->where('rows.0.subscription_paid', 1)
        ->where('rows.0.latest_payment.amount', 12345)->where('rows.0.latest_payment.invoice_number', 'TEST-PRESENTATION-INVOICE')->has('rows.0.seats.used')
        ->where('stats.Active subscriptions', 1)->where('stats.Awaiting payment or setup', 0));
    $this->get('/platform/users?role=subscriber')->assertInertia(fn ($page) => $page->where('rows.0.subscription_status', 'active')->missing('rows.0.phone')->missing('rows.0.latest_payment')->where('planOptions', []));

    // A suspended plan with paid time left is still the plan to manage.
    $this->subscription->update(['status' => 'suspended']);
    $this->get('/platform/subscribers?status=suspended')->assertInertia(fn ($page) => $page->has('rows', 1)->where('rows.0.subscription_id', $this->subscription->id));
});

it('filters subscribers by plan, cycle, mode and end date', function () {
    $other = Plan::create(['name' => 'TEST Other Plan', 'active' => false, 'features' => [], 'limits' => ['users' => 1, 'agents' => 0, 'branches' => 1]]);
    $rows = fn (string $query, int $count) => $this->get('/platform/subscribers?'.$query)->assertOk()->assertInertia(fn ($page) => $page->has('rows', $count)->where('total', $count));
    $rows('plan='.$this->plan->id, 1);
    $rows('plan='.$other->id, 0);
    $rows('cycle=monthly', 1);
    $rows('cycle=yearly', 0);
    $rows('mode=dummy', 1);
    $rows('mode=live', 0);
    $this->subscription->update(['period_end' => now()->addDays(10)]);
    $rows('ending=7', 0);
    $rows('ending=30', 1);
    $this->get('/platform/subscribers')->assertInertia(fn ($page) => $page->where('stats.Ending in 30 days', 1)->has('planOptions', 2));

    // A paid renewal means the account is not about to lapse.
    Subscription::create([...$this->subscription->only(['buyer_id', 'organisation_id', 'plan_id', 'cycle', 'payment_mode', 'snapshot', 'billing_details']),
        'status' => 'active', 'period_start' => $this->subscription->fresh()->period_end, 'period_end' => now()->addDays(40)]);
    $rows('ending=30', 0);
    $this->get('/platform/subscribers')->assertInertia(fn ($page) => $page->where('stats.Ending in 30 days', 0)->where('rows.0.subscription_id', $this->subscription->id)->where('rows.0.renewed_until', fn ($value) => $value !== null));
    $this->get('/platform/subscribers?ending=14')->assertSessionHasErrors('ending');
});

it('lists subscribers ending soonest first and counts buyers without an account', function () {
    $ended = User::factory()->create(['name' => 'Aaa Ended Subscriber']);
    $waiting = User::factory()->create(['name' => 'Aab Waiting Subscriber']);
    foreach ([$ended, $waiting] as $user) {
        Registration::create(['user_id' => $user->id, 'plan_id' => $this->plan->id, 'cycle' => 'monthly', 'company_name' => $user->name, 'legal_acceptance' => []]);
    }
    $order = $this->subscription->only(['plan_id', 'cycle', 'payment_mode', 'snapshot', 'billing_details']);
    Subscription::create([...$order, 'buyer_id' => $ended->id, 'status' => 'expired', 'period_start' => now()->subMonths(2), 'period_end' => now()->subMonth()]);
    Subscription::create([...$order, 'buyer_id' => null, 'status' => 'pending_registration']);
    $this->get('/platform/subscribers?sort=period_end&direction=asc')->assertOk()->assertInertia(fn ($page) => $page->has('rows', 3)
        ->where('rows.0.name', $this->subscriber->name)
        ->where('stats.Total Subscribers', 3)->where('stats.Awaiting payment or setup', 1)->where('stats.Expired or cancelled', 1)->where('awaitingRegistration', 1));
    $this->actingAs($this->subscriber)->get('/platform/subscribers')->assertForbidden();
});
