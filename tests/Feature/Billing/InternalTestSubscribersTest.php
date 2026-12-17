<?php

use App\Models\Billing\Subscription;
use App\Models\User;
use App\Services\Billing\BillingAccess;
use Database\Seeders\WorkspacePermissionSeeder;
use Illuminate\Foundation\Testing\DatabaseMigrations;
use Illuminate\Support\Str;

uses(DatabaseMigrations::class);

beforeEach(function () {
    $this->withoutVite();
    (new WorkspacePermissionSeeder)->run();
    $this->owner = User::factory()->create(['platform_role' => 'super_admin']);
    $this->artisan('skybound:subscriber-tests')->assertSuccessful();
    $this->active = User::where('email', 'subscriber.active@skybound.test')->firstOrFail();
    $this->pending = User::where('email', 'subscriber.pending@skybound.test')->firstOrFail();
});

it('provisions isolated subscribers idempotently without fabricated payments or changing the owner', function () {
    $hash = $this->owner->password;
    $this->artisan('skybound:subscriber-tests')->assertSuccessful();
    $this->assertDatabaseCount('users', 3);
    $this->assertDatabaseCount('organisations', 2);
    $this->assertDatabaseCount('subscriptions', 1);
    $this->assertDatabaseCount('payment_transactions', 0);
    $this->assertDatabaseCount('invoices', 0);
    expect($this->owner->fresh()->password)->toBe($hash)->and($this->owner->fresh()->isSuperAdmin())->toBeTrue();
    expect($this->active->isSuperAdmin())->toBeFalse()->and($this->pending->isSuperAdmin())->toBeFalse();
    $this->get('/plans')->assertOk()->assertInertia(fn ($p) => $p->has('plans', 0));
});

it('routes active subscribers to their own workspace and blocks cross-organization authority', function () {
    $password = Str::random(32);
    $this->active->forceFill(['password' => $password])->save();
    $this->post('/login', ['email' => $this->active->email, 'password' => $password, 'portal' => 'subscriber'])->assertRedirect('/dashboard');
    $this->get('/dashboard')->assertOk()->assertInertia(fn ($p) => $p->where('workspace.roles.0', 'organization_admin'));
    $this->get('/customers')->assertOk();
    $this->get('/platform')->assertForbidden();
    $this->get('/super-admin')->assertForbidden();
    $this->post('/billing/organisations/9b000000-0000-4000-8000-000000000012/workspace', ['company_name' => 'forged'])->assertNotFound();
    $this->get('/billing')->assertOk()->assertInertia(fn ($p) => $p->has('organisations', 1)->where('orders.0.entitlement_source', 'internal_test'));
});

it('routes unsubscribed users to billing and denies every paid module', function () {
    $password = Str::random(32);
    $this->pending->forceFill(['password' => $password])->save();
    $this->post('/login', ['email' => $this->pending->email, 'password' => $password, 'portal' => 'subscriber'])->assertRedirect('/billing');
    foreach (['dashboard', 'customers', 'tasks', 'catalogue-template', 'agents', 'reports', 'auto-dialing'] as $page) {
        $this->get('/'.$page)->assertRedirect('/billing');
    }
    $this->get('/billing')->assertOk();
    $this->get('/plans')->assertOk();
    $this->get('/super-admin')->assertForbidden();
    $this->get('/platform')->assertForbidden();
});

it('sends unverified and suspended accounts to appropriate status pages', function () {
    $password = Str::random(32);
    $this->pending->forceFill(['password' => $password, 'email_verified_at' => null])->save();
    $this->post('/login', ['email' => $this->pending->email, 'password' => $password])->assertRedirect('/email/verify');
    $this->post('/logout');
    $this->pending->forceFill(['account_status' => 'suspended'])->save();
    $this->post('/login', ['email' => $this->pending->email, 'password' => $password])->assertRedirect('/access-restricted');
    $this->get('/access-restricted')->assertOk();
});

it('ignores internal test entitlements and refuses provisioning in production', function () {
    $org = Subscription::firstOrFail()->organisation_id;
    expect(app(BillingAccess::class)->current($org))->not->toBeNull();
    app()->instance('env', 'production');
    expect(app(BillingAccess::class)->current($org))->toBeNull();
    $this->artisan('skybound:subscriber-tests')->assertFailed();
    app()->instance('env', 'testing');
});
