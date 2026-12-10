<?php

use App\Models\User;
use Database\Seeders\WorkspacePermissionSeeder;
use Illuminate\Foundation\Testing\DatabaseMigrations;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;
use Laravel\Fortify\Features;
use Tests\Support\PaidWorkspace;

uses(DatabaseMigrations::class);

beforeEach(function () {
    $this->withoutVite();
});

it('logs previously enrolled owners and subscribers in without a second-step challenge', function () {
    expect(Features::enabled(Features::twoFactorAuthentication()))->toBeFalse();
    $owner = User::factory()->withTwoFactor()->create(['platform_role' => 'super_admin']);
    $this->post('/login', ['email' => $owner->email, 'password' => 'password'])->assertRedirect('/super-admin')->assertSessionMissing('login.id');
    $this->assertAuthenticatedAs($owner);
    $this->get('/super-admin')->assertOk();
    $this->get('/platform')->assertOk();
    $this->post('/logout');
    $subscriber = User::factory()->withTwoFactor()->create();
    $this->post('/login', ['email' => $subscriber->email, 'password' => 'password'])->assertRedirect('/billing')->assertSessionMissing('login.id');
    $this->assertAuthenticatedAs($subscriber);
});

it('allows an owner without enrollment into its portal and removes challenge and enrollment endpoints', function () {
    $owner = User::factory()->create(['platform_role' => 'super_admin']);
    $this->actingAs($owner)->withSession(['auth.password_confirmed_at' => time()])->get('/platform')->assertOk();
    $this->get('/settings/security')->assertOk()->assertDontSee('Two-factor authentication');
    $this->get('/two-factor-challenge')->assertNotFound();
    $this->post('/user/two-factor-authentication')->assertNotFound();
    $this->get('/user/two-factor-secret-key')->assertNotFound();
    $this->assertDatabaseCount('subscriptions', 0);
});

it('lets existing owner sessions leave a stale dashboard password prompt', function () {
    $owner = User::factory()->create(['platform_role' => 'super_admin']);
    $this->actingAs($owner);
    $this->get('/super-admin')->assertOk();
    $this->get('/platform')->assertOk();
    $this->withSession(['url.intended' => url('/super-admin')])->get('/user/confirm-password')->assertRedirect('/super-admin');
});

it('allows paid organization administrators without two-step setup into their existing workspace', function () {
    $user = User::factory()->create();
    $org = (string) Str::uuid();
    $branch = (string) Str::uuid();
    DB::table('organisations')->insert(['id' => $org, 'name' => 'TEST ONLY organization']);
    DB::table('branches')->insert(['id' => $branch, 'organisation_id' => $org, 'name' => 'Headquarters']);
    DB::table('branch_memberships')->insert(['organisation_id' => $org, 'branch_id' => $branch, 'user_id' => $user->id, 'active' => true]);
    (new WorkspacePermissionSeeder)->run();
    setPermissionsTeamId($org);
    $user->assignRole('organization_admin');
    setPermissionsTeamId(null);
    PaidWorkspace::create($org, $user);
    $this->actingAs($user)->get('/dashboard')->assertOk();
    expect($user->two_factor_secret)->toBeNull();
});
