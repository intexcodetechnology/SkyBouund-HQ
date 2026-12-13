<?php

use App\Models\User;
use Database\Seeders\WorkspacePermissionSeeder;
use Illuminate\Foundation\Testing\DatabaseMigrations;
use Illuminate\Support\Facades\DB;
use Tests\TestCase;

uses(TestCase::class, DatabaseMigrations::class);

beforeEach(function () {
    $this->withoutVite();
    (new WorkspacePermissionSeeder)->run();
    $this->artisan('skybound:subscriber-tests', ['--no-setup-links' => true])->assertSuccessful();
    $this->active = User::where('email', 'subscriber.active@skybound.test')->firstOrFail();
    $this->pending = User::where('email', 'subscriber.pending@skybound.test')->firstOrFail();
});

it('shares the same authorized workspace navigation on dashboard profile security and billing', function () {
    $this->actingAs($this->active)->withSession(['auth.password_confirmed_at' => time()]);
    $expected = null;
    $this->get('/dashboard')->assertOk()->assertInertia(function ($page) use (&$expected) {
        $expected = $page->toArray()['props']['workspace'];
        $page->where('workspace.roles.0', 'organization_admin');
    });
    foreach (['/settings/profile', '/settings/security', '/billing'] as $path) {
        $this->get($path)->assertOk()->assertInertia(fn ($page) => $page
            ->where('workspace.branch_id', $expected['branch_id'])
            ->where('workspace.permissions', $expected['permissions'])
            ->where('workspace.roles', $expected['roles']));
    }
});

it('keeps profile accessible without a subscription and never grants paid module access', function () {
    $this->actingAs($this->pending);
    $this->get('/settings/profile')->assertOk()->assertInertia(fn ($page) => $page->where('workspace', null));
    $this->get('/billing')->assertOk()->assertInertia(fn ($page) => $page->where('workspace', null));
    $this->get('/dashboard')->assertRedirect('/billing');
    $this->get('/customers')->assertRedirect('/billing');
});

it('preserves the platform navigation identity without exposing a subscriber workspace', function () {
    $owner = User::factory()->create(['platform_role' => 'super_admin']);
    $this->actingAs($owner)->withSession(['auth.password_confirmed_at' => time()]);
    foreach (['/settings/profile', '/settings/security'] as $path) {
        $this->get($path)->assertOk()->assertInertia(fn ($page) => $page
            ->where('auth.platformAdmin', true)->where('workspace', null));
    }
});

it('does not resolve another subscribers workspace from a forged active branch selection', function () {
    $other = DB::table('branch_memberships')->where('user_id', $this->pending->id)->first();
    $this->actingAs($this->active)->withSession(['active_branch_id' => $other->branch_id]);
    $this->get('/settings/profile')->assertOk()->assertInertia(fn ($page) => $page->where('workspace', null));
    $this->get('/customers')->assertForbidden();
});
