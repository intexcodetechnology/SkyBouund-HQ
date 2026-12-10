<?php

use App\Http\Responses\PortalLoginResponse;
use App\Models\User;
use Database\Seeders\WorkspacePermissionSeeder;
use Illuminate\Foundation\Testing\DatabaseMigrations;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;

uses(DatabaseMigrations::class);

beforeEach(function () {
    $this->withoutVite();
    $this->owner = User::factory()->withTwoFactor()->create(['platform_role' => 'super_admin', 'platform_admin' => true]);
    $this->subscriber = User::factory()->withTwoFactor()->create();
});

it('gives the owner a paid-exempt portal without granting customer CRM access', function () {
    $this->actingAs($this->owner)->withSession(['auth.password_confirmed_at' => time()]);
    $this->get('/platform')->assertOk();
    $this->get('/dashboard')->assertRedirect('/platform');
    $this->get('/billing')->assertRedirect('/platform');
    $this->get('/billing/checkout')->assertRedirect('/platform');
    $this->get('/customers')->assertForbidden();
    foreach (['plans', 'organizations', 'payments', 'subscriptions', 'invoices', 'configuration', 'audit', 'users', 'subscribers'] as $page) {
        $this->get('/platform/'.$page)->assertOk();
    }
    $this->assertDatabaseCount('subscriptions', 0);
    $this->assertDatabaseCount('payment_transactions', 0);
    $this->assertDatabaseHas('billing_audit_logs', ['actor_id' => $this->owner->id, 'action' => 'platform.overview_viewed']);
});

it('rejects subscriber and legacy-flag-only accounts from platform routes', function () {
    $this->subscriber->forceFill(['platform_admin' => true])->save();
    $org = (string) Str::uuid();
    DB::table('organisations')->insert(['id' => $org, 'name' => 'TEST tenant']);
    (new WorkspacePermissionSeeder)->run();
    setPermissionsTeamId($org);
    $this->subscriber->assignRole('organization_admin');
    setPermissionsTeamId(null);
    $this->actingAs($this->subscriber)->withSession(['auth.password_confirmed_at' => time()]);
    foreach (['', '/users', '/subscribers', '/plans', '/payments', '/configuration', '/audit'] as $path) {
        $this->get('/platform'.$path)->assertForbidden();
    }
    $this->post('/platform/users/'.$this->owner->id.'/status', ['status' => 'suspended', 'reason' => 'attempt'])->assertForbidden();
    expect($this->subscriber->fresh()->isSuperAdmin())->toBeFalse();
});

it('upgrades only an explicitly selected existing user and retains credentials and identity', function () {
    $id = $this->subscriber->id;
    $hash = $this->subscriber->password;
    $email = $this->subscriber->email;
    $this->artisan('billing:platform-admin', ['email' => $email])->assertSuccessful();
    $this->subscriber->refresh();
    expect($this->subscriber->id)->toBe($id)->and($this->subscriber->password)->toBe($hash)->and($this->subscriber->email)->toBe($email)->and($this->subscriber->platform_role)->toBe('super_admin');
    $this->assertDatabaseCount('users', 2);
    $this->assertDatabaseHas('billing_audit_logs', ['action' => 'super_admin.granted_by_cli', 'entity_id' => (string) $id]);
});

it('routes logins by authority and prevents self escalation through account status endpoints', function () {
    $response = new PortalLoginResponse;
    $loginRequest = Request::create('/login', 'POST');
    $loginRequest->setLaravelSession(app('session')->driver());
    $loginRequest->setUserResolver(fn () => $this->owner);
    $loginRequest->session()->put('url.intended', '/billing/checkout');
    expect($response->toResponse($loginRequest)->getTargetUrl())->toBe(url('/super-admin'));
    $loginRequest->setUserResolver(fn () => $this->subscriber);
    $loginRequest->session()->put('url.intended', '/platform');
    expect($response->toResponse($loginRequest)->getTargetUrl())->toBe(url('/billing'));
    $this->actingAs($this->owner)->withSession(['auth.password_confirmed_at' => time()]);
    $this->post('/platform/users/'.$this->owner->id.'/status', ['status' => 'suspended', 'reason' => 'attempt'])->assertForbidden();
    $this->post('/platform/users/'.$this->subscriber->id.'/status', ['status' => 'suspended', 'reason' => 'TEST suspension', 'platform_role' => 'super_admin'])->assertRedirect();
    expect($this->subscriber->fresh()->account_status)->toBe('suspended')->and($this->subscriber->fresh()->isSuperAdmin())->toBeFalse();
    $this->assertDatabaseHas('billing_audit_logs', ['action' => 'platform.user_status_changed', 'actor_id' => $this->owner->id]);
});
