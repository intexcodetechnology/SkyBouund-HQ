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

it('supports real directory sorting role filtering and account status filtering', function () {
    $this->get('/platform/users?role=subscriber&sort=name&direction=asc')->assertOk()->assertInertia(fn ($page) => $page->has('rows', 1)->where('rows.0.name', $this->subscriber->name)->where('total', 1));
    $this->get('/platform/users?role=subscriber&status=active')->assertOk()->assertInertia(fn ($page) => $page->has('rows', 1)->where('rows.0.subscription_status', 'active'));
    $this->get('/platform/users?search=absent-subscriber')->assertOk()->assertInertia(fn ($page) => $page->has('rows', 0));
});

it('sends the retired Subscribers page to Users', function () {
    $this->get('/platform/subscribers')->assertRedirect('/platform/users');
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
    $this->get('/platform/users?role=subscriber')->assertOk()->assertInertia(fn ($page) => $page->has('rows', 1)
        ->where('rows.0.subscription_id', $this->subscription->id)->where('rows.0.subscription_status', 'active')
        ->missing('rows.0.latest_payment')->missing('planOptions'));

    // A suspended plan with paid time left is still the plan shown.
    $this->subscription->update(['status' => 'suspended']);
    $this->get('/platform/users?role=subscriber')->assertInertia(fn ($page) => $page->has('rows', 1)->where('rows.0.subscription_id', $this->subscription->id)->where('rows.0.subscription_status', 'suspended'));
});

it('lists every subscription purchase as its own record labelled plan, renewal or extra seats', function () {
    $this->subscription->update(['period_end' => now()->addDays(20)]);
    $copy = fn (array $changes) => Subscription::create([...$this->subscription->only(['buyer_id', 'organisation_id', 'plan_id', 'cycle', 'payment_mode', 'snapshot', 'billing_details']), ...$changes]);
    $renewal = $copy(['status' => 'pending_payment', 'cycle' => 'yearly']);
    $renewal->forceFill(['created_at' => now()->addMinute()])->save();
    $seats = $copy(['status' => 'completed', 'purchase_type' => 'extra_users', 'parent_subscription_id' => $this->subscription->id, 'period_start' => now(), 'period_end' => now()->addMonth(),
        'snapshot' => [...$this->subscription->snapshot, 'name' => '2 additional agent slot(s)', 'total' => 24000, 'extra_users' => ['quantity' => 2]]]);
    $seats->forceFill(['created_at' => now()->addMinutes(2)])->save();
    $code = $this->subscriber->fresh()->user_code;

    $response = $this->get('/platform/subscriptions')->assertOk()->assertInertia(fn ($page) => $page->has('rows', 3)->where('total', 3)->where('stats.Total subscriptions', 3));
    $rows = collect($response->inertiaProps('rows'))->keyBy('id');
    expect($rows[$this->subscription->id]['purchase_kind'])->toBe('plan')
        ->and($rows[$this->subscription->id]['payment_status'])->toBe('paid')
        ->and((int) $rows[$this->subscription->id]['amount'])->toBe(12345)
        ->and($rows[$this->subscription->id]['user_code'])->toBe($code)
        ->and($rows[$this->subscription->id]['paid_at'])->not->toBeNull()
        ->and($rows[$renewal->id]['purchase_kind'])->toBe('renewal')
        ->and($rows[$renewal->id]['payment_status'])->toBeNull()
        ->and($rows[$seats->id]['purchase_kind'])->toBe('extra_seats')
        ->and((int) $rows[$seats->id]['extra_seats'])->toBe(2);

    foreach (['plan' => $this->subscription->id, 'renewal' => $renewal->id, 'extra_seats' => $seats->id] as $kind => $id) {
        $this->get('/platform/subscriptions?purchase='.$kind)->assertInertia(fn ($page) => $page->has('rows', 1)->where('rows.0.id', $id));
    }
    $this->get('/platform/subscriptions?payment=paid')->assertInertia(fn ($page) => $page->has('rows', 1)->where('rows.0.id', $this->subscription->id));
    $this->get('/platform/subscriptions?payment=none')->assertInertia(fn ($page) => $page->has('rows', 2));
    $this->get('/platform/subscriptions?cycle=yearly')->assertInertia(fn ($page) => $page->has('rows', 1)->where('rows.0.id', $renewal->id));
    $this->get('/platform/subscriptions?ending=30&purchase=plan')->assertInertia(fn ($page) => $page->has('rows', 1)->where('rows.0.id', $this->subscription->id));
    $this->get('/platform/subscriptions?ending=7')->assertInertia(fn ($page) => $page->has('rows', 0));
    $this->get('/platform/subscriptions?search='.$code)->assertInertia(fn ($page) => $page->has('rows', 3));
    $short = 'SUB-'.strtoupper(substr(str_replace('-', '', $renewal->id), -8));
    $this->get('/platform/subscriptions?search='.$short)->assertInertia(fn ($page) => $page->has('rows', 1)->where('rows.0.id', $renewal->id));
    $this->get('/platform/subscriptions?sort=amount&direction=desc')->assertInertia(fn ($page) => $page->where('rows.0.id', $seats->id));
    $this->get('/platform/subscriptions?purchase=duplicate')->assertSessionHasErrors('purchase');
});

it('creates an organization together with its branch and group', function () {
    $url = '/platform/organizations';
    $this->post($url, ['name' => 'TEST Empty'])->assertSessionHasErrors(['has_branch', 'group_name']);
    $this->post($url, ['name' => 'TEST Empty', 'has_branch' => '1', 'group_name' => 'TEST Group'])->assertSessionHasErrors('branch_name');
    $this->assertDatabaseMissing('organisations', ['name' => 'TEST Empty']);

    $this->post($url, ['name' => 'TEST Branched', 'has_branch' => '1', 'branch_name' => 'TEST Penang', 'group_name' => 'TEST Group'])->assertSessionHasNoErrors()->assertSessionHas('success');
    $this->post($url, ['name' => 'TEST Single', 'has_branch' => '0', 'branch_name' => 'ignored', 'group_name' => 'TEST Group'])->assertSessionHasNoErrors();
    foreach (['TEST Branched' => 'TEST Penang', 'TEST Single' => 'Headquarters'] as $name => $branch) {
        $org = DB::table('organisations')->where('name', $name)->value('id');
        $branches = DB::table('branches')->where('organisation_id', $org)->get();
        expect($branches->pluck('name')->all())->toBe([$branch]);
        $this->assertDatabaseHas('workspace_groups', ['organisation_id' => $org, 'branch_id' => $branches[0]->id, 'name' => 'TEST Group']);
    }
    $this->get($url.'?status=pending&sort=name&direction=asc')->assertInertia(fn ($page) => $page->has('rows', 2)->where('rows.0.name', 'TEST Branched'));
    $this->get($url.'?search=Single')->assertInertia(fn ($page) => $page->has('rows', 1)->where('total', 1));
});
