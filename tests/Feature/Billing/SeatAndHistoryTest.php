<?php

use App\Models\Billing\Payment;
use App\Models\Billing\Plan;
use App\Models\Billing\Subscription;
use App\Models\User;
use App\Services\Billing\AgentCapacity;
use App\Services\Billing\BillingAccess;
use App\Services\Billing\PayFirstService;
use Database\Seeders\DemoAccountSeeder;
use Database\Seeders\SubscriberBillingSeeder;
use Illuminate\Foundation\Testing\DatabaseMigrations;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Hash;
use Illuminate\Support\Facades\Notification;
use Illuminate\Support\Str;

uses(DatabaseMigrations::class);
beforeEach(function () {
    $this->withoutVite();
    Notification::fake();
    config(['billing.dummy_enabled' => true, 'mail.default' => 'array']);
    DB::table('billing_settings')->insert(['id' => 1, 'configuration' => json_encode(['issuer_name' => 'TEST issuer', 'issuer_address' => 'TEST', 'issuer_registration' => 'TEST', 'invoice_prefix' => 'TEST', 'payment_instructions' => 'TEST', 'tax_mode' => 'none', 'terms_content' => 'TEST', 'privacy_content' => 'TEST', 'policies_approved' => true, 'policy_version' => 'test']), 'next_invoice_number' => 1]);
    $this->seed(DemoAccountSeeder::class);
    $this->seed(SubscriberBillingSeeder::class);
    $this->org = DemoAccountSeeder::ORGANISATION;
    $this->admin = User::where('email', DemoAccountSeeder::ADMIN)->sole();
    $this->user = User::where('email', SubscriberBillingSeeder::USER)->sole();
    $this->current = fn () => app(BillingAccess::class)->current($this->org);
    $this->pay = function (Subscription $order) {
        $service = app(PayFirstService::class);

        return $service->settle($order, $service->attempt($order, null, 'dummy_card')->id, 'paid');
    };
    $this->renew = fn () => app(PayFirstService::class)->create(Plan::findOrFail(($this->current)()->plan_id), 'monthly', ['name' => 'A', 'email' => $this->admin->email, 'company' => 'C'], $this->admin);
    $this->seats = fn (string $action, int $quantity) => $this->post('/billing/organisations/'.$this->org.'/seats', compact('action', 'quantity'));
});

it('seeds a paid test subscription and a user under the existing Admin only once', function () {
    $password = $this->admin->password;
    $this->seed(SubscriberBillingSeeder::class);
    expect(User::where('email', SubscriberBillingSeeder::USER)->count())->toBe(1)
        ->and(Hash::check('Skybound@2026', $this->user->password))->toBeTrue()
        ->and($this->admin->fresh()->password)->toBe($password)
        ->and($this->user->portalRole())->toBe('agent')
        ->and(($this->current)()->entitlement_source)->toBe('paid')
        ->and(Payment::where('status', 'paid')->count())->toBe(3)
        ->and(DB::table('branch_memberships')->where('user_id', $this->user->id)->value('manager_user_id'))->toBe($this->admin->id);
});

it('gives users the same profile, security and appearance pages but no billing', function () {
    $this->post('/login', ['email' => SubscriberBillingSeeder::USER, 'password' => 'Skybound@2026'])->assertRedirect();
    $this->assertAuthenticatedAs($this->user);
    $this->get('/settings/profile')->assertOk()->assertInertia(fn ($p) => $p->where('auth.portalRole', 'agent'));
    $this->withSession(['auth.password_confirmed_at' => time()])->get('/settings/security')->assertOk();
    $this->get('/settings/appearance')->assertOk();
    $this->patch('/settings/profile', ['name' => 'User One', 'email' => $this->user->email])->assertSessionHasNoErrors();
    expect($this->user->fresh()->name)->toBe('User One');
    $payment = Payment::firstOrFail();
    foreach (['/billing', '/billing/history.pdf', '/billing/transactions/'.$payment->id] as $url) {
        $this->get($url)->assertForbidden();
    }
    ($this->seats)('add', 1)->assertForbidden();
    $this->post('/billing/orders/'.$payment->subscription_id.'/cancel')->assertForbidden();
    $this->delete('/agents/'.$this->admin->id)->assertForbidden();
});

it('adds seats through checkout and removes only free extra seats at the next renewal', function () {
    $this->actingAs($this->admin);
    ($this->seats)('reduce', 1)->assertSessionHasErrors('quantity');
    ($this->seats)('add', 2)->assertRedirect();
    ($this->pay)(Subscription::where('purchase_type', 'extra_users')->sole());
    $this->get('/billing')->assertInertia(fn ($p) => $p->where('seatPlan.extra', 2)->where('seatPlan.included', 5)->where('seatPlan.removable', 2)->where('capacityUsage.purchased', 7)->where('seatPlan.renewal_amount', 84000));
    ($this->seats)('reduce', 3)->assertSessionHasErrors('quantity');
    $stale = ($this->renew)();
    ($this->seats)('reduce', 1)->assertSessionHasNoErrors();
    expect($stale->fresh()->status)->toBe('cancelled')
        ->and(app(AgentCapacity::class)->usage(($this->current)(), $this->admin->id)['purchased'])->toBe(7);
    $this->get('/billing')->assertInertia(fn ($p) => $p->where('seatPlan.reduction', 1)->where('seatPlan.renewal_amount', 72000)->where('seatPlan.renewal_users', 6));

    $next = ($this->renew)();
    expect($next->snapshot['subtotal'])->toBe(72000)->and($next->snapshot['limits']['users'])->toBe(6);
    ($this->pay)($next);
    ($this->seats)('reduce', 0)->assertStatus(409);

    // The seat carried into the renewal can still be given up later.
    $this->travelTo($next->fresh()->period_start->addDay());
    $this->get('/billing')->assertInertia(fn ($p) => $p->where('seatPlan.extra', 1)->where('seatPlan.included', 5)->where('seatPlan.reduction', 0));
    ($this->seats)('reduce', 1)->assertSessionHasNoErrors();
    expect(($this->renew)()->snapshot)->toMatchArray(['subtotal' => 60000, 'extra_seats' => ['quantity' => 0, 'monthly_amount' => 0]]);
});

it('does not remove a seat that is in use', function () {
    $this->actingAs($this->admin);
    ($this->seats)('add', 1);
    ($this->pay)(Subscription::where('purchase_type', 'extra_users')->sole());
    foreach (['a', 'b', 'c'] as $name) {
        $this->post('/agents', ['email' => $name.'@example.test'])->assertSessionHasNoErrors();
    }
    ($this->seats)('reduce', 1)->assertSessionHasErrors('quantity');
    $this->delete('/agents/'.User::where('email', 'c@example.test')->value('id'))->assertSessionHasNoErrors();
    ($this->seats)('reduce', 1)->assertSessionHasNoErrors();
});

it('filters billing history the same way on the page and in the PDF', function () {
    $this->actingAs($this->admin);
    ($this->seats)('add', 1);
    ($this->pay)(Subscription::where('purchase_type', 'extra_users')->sole());
    $today = now('Asia/Kuala_Lumpur')->toDateString();
    foreach (['' => 4, 'type=extra_users' => 1, 'type=subscription' => 3, 'status=failed' => 0, 'from='.$today => 2, 'to='.now('Asia/Kuala_Lumpur')->subDay()->toDateString() => 2] as $query => $total) {
        $this->get('/billing?'.$query)->assertOk()->assertInertia(fn ($p) => $p->where('transactionPagination.total', $total));
        $pdf = $this->get('/billing/history.pdf?'.$query)->assertOk()->assertHeader('Content-Type', 'application/pdf');
        expect($pdf->getContent())->toStartWith('%PDF');
    }
    expect(DB::table('billing_audit_logs')->where('action', 'billing.history_exported')->count())->toBe(6);
    $this->get('/billing/history.pdf?from=2026-02-02&to=2026-02-01')->assertSessionHasErrors('to');
    $this->get('/billing/history.pdf?status=unknown')->assertSessionHasErrors('status');
    $this->get('/billing/history.pdf?organisation='.Str::uuid())->assertNotFound();
});

it('counts history days in the workspace time zone', function () {
    $this->actingAs($this->admin);
    // 1 February 00:30 in Kuala Lumpur is still 31 January in UTC.
    Payment::query()->latest('verified_at')->first()->update(['verified_at' => '2025-01-31 16:30:00']);
    $this->get('/billing?from=2025-02-01&to=2025-02-01')->assertInertia(fn ($p) => $p->where('transactionPagination.total', 1));
    $this->get('/billing?from=2025-01-31&to=2025-01-31')->assertInertia(fn ($p) => $p->where('transactionPagination.total', 0));
});

it('lets the Admin edit and remove a user without touching other teams', function () {
    $this->actingAs($this->admin)->get('/billing')->assertInertia(fn ($p) => $p->has('team', 2)->where('team.1.email', SubscriberBillingSeeder::USER));
    $this->patch('/agents/'.$this->user->id, ['name' => 'User One', 'phone' => '+60123456789', 'job_title' => 'Caller', 'manager_user_id' => $this->admin->id])->assertSessionHasNoErrors();
    expect($this->user->fresh()->only('name', 'phone', 'job_title'))->toBe(['name' => 'User One', 'phone' => '+60123456789', 'job_title' => 'Caller']);
    $this->patch('/agents/'.$this->user->id, ['name' => 'User One'])->assertSessionHasNoErrors();
    expect($this->user->fresh()->phone)->toBe('+60123456789');

    $report = User::where('email', DemoAccountSeeder::AGENT)->sole();
    DB::table('branch_memberships')->where('user_id', $report->id)->update(['manager_user_id' => $this->user->id]);
    $branch = DB::table('branch_memberships')->where('user_id', $this->user->id)->value('branch_id');
    $customer = (string) Str::uuid();
    DB::table('customers')->insert(['id' => $customer, 'organisation_id' => $this->org, 'branch_id' => $branch, 'display_name' => 'Customer', 'phone' => '+60111111111', 'lifecycle_status' => 'pending', 'version' => 1, 'assigned_user_id' => $this->user->id]);
    $before = app(AgentCapacity::class)->usage(($this->current)(), $this->admin->id)['available'];
    $this->delete('/agents/'.$this->user->id)->assertSessionHasNoErrors();
    expect($this->user->fresh()->account_status)->toBe('deleted')
        ->and(app(AgentCapacity::class)->usage(($this->current)(), $this->admin->id)['available'])->toBe($before + 1)
        ->and(DB::table('customers')->where('id', $customer)->value('assigned_user_id'))->toBe($this->admin->id)
        ->and(DB::table('branch_memberships')->where('user_id', $report->id)->value('manager_user_id'))->toBe($this->admin->id);
    $this->delete('/agents/'.$this->user->id)->assertNotFound();

    // A user of another workspace, and the Admin's own account, cannot be removed.
    $this->delete('/agents/'.User::factory()->create(['agent_code' => 'AG-OTHER'])->id)->assertNotFound();
    $this->delete('/agents/'.$this->admin->id)->assertNotFound();
});
