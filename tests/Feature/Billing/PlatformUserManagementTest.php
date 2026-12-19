<?php

use App\Models\Billing\Plan;
use App\Models\Billing\Registration;
use App\Models\Billing\Subscription;
use App\Models\User;
use Database\Seeders\WorkspacePermissionSeeder;
use Illuminate\Auth\Notifications\VerifyEmail;
use Illuminate\Foundation\Testing\DatabaseMigrations;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Notification;
use Illuminate\Support\Str;

uses(DatabaseMigrations::class);

beforeEach(function () {
    $this->withoutVite();
    $this->owner = User::factory()->create(['platform_role' => 'super_admin']);
    $this->subscriber = User::factory()->create(['name' => 'TEST Workspace Owner']);
    $this->org = (string) Str::uuid();
    $this->branch = (string) Str::uuid();
    DB::table('organisations')->insert(['id' => $this->org, 'name' => 'TEST Users Workspace', 'workspace_status' => 'ready', 'created_at' => now(), 'updated_at' => now()]);
    DB::table('branches')->insert(['id' => $this->branch, 'organisation_id' => $this->org, 'name' => 'Headquarters', 'created_at' => now(), 'updated_at' => now()]);
    $plan = Plan::create(['name' => 'TEST Users Plan', 'public_slot' => 1, 'active' => false, 'features' => ['dashboard' => true], 'limits' => ['users' => 4, 'agents' => 2, 'branches' => 1]]);
    $reg = Registration::create(['user_id' => $this->subscriber->id, 'plan_id' => $plan->id, 'cycle' => 'monthly', 'company_name' => 'TEST Users Workspace', 'organisation_id' => $this->org, 'legal_acceptance' => []]);
    Subscription::create(['buyer_id' => $this->subscriber->id, 'registration_id' => $reg->id, 'organisation_id' => $this->org, 'plan_id' => $plan->id, 'cycle' => 'monthly', 'status' => 'active', 'payment_mode' => 'dummy', 'entitlement_source' => 'internal_test',
        'snapshot' => ['name' => $plan->name, 'features' => ['dashboard' => true], 'limits' => ['users' => 4, 'agents' => 2, 'branches' => 1]], 'billing_details' => [], 'period_start' => now()->subDay(), 'period_end' => now()->addMonth()]);
    (new WorkspacePermissionSeeder)->run();
    $this->member = function (User $user, string $role) {
        DB::table('branch_memberships')->insert(['organisation_id' => $this->org, 'branch_id' => $this->branch, 'user_id' => $user->id, 'active' => true, 'created_at' => now(), 'updated_at' => now()]);
        setPermissionsTeamId($this->org);
        $user->assignRole($role);
        setPermissionsTeamId(null);

        return $user;
    };
    ($this->member)($this->subscriber, 'organization_admin');
    $this->agent = ($this->member)(User::factory()->create(['name' => 'TEST Agent']), 'agent');
    $this->actingAs($this->owner)->withSession(['auth.password_confirmed_at' => time()]);
});

it('shows total admin and total agent cards with workspace roles', function () {
    ($this->member)(User::factory()->create(), 'branch_admin');
    $this->get('/platform/users?role=admin')->assertOk()->assertInertia(fn ($page) => $page->has('rows', 2)->where('rows.0.workspace_role', 'admin')->where('rows.1.workspace_role', 'admin'));
    $this->get('/platform/users?role=manager')->assertSessionHasErrors('role');
    $this->get('/platform/users')->assertOk()->assertInertia(fn ($page) => $page
        ->where('stats.Total admins', 2)->where('stats.Total agents', 1)->missing('stats.Total Users')
        ->where('workspaces.0.id', $this->org)->where('workspaces.0.branches.0.id', $this->branch)
        ->where('workspaces.0.seats.plan_users', 4)->where('workspaces.0.seats.used', 3)->where('workspaces.0.seats.limit', 4));
    $this->get('/platform/users?role=agent')->assertInertia(fn ($page) => $page->has('rows', 1)->where('rows.0.name', 'TEST Agent')
        ->where('rows.0.workspace_role', 'agent')->where('rows.0.company_name', 'TEST Users Workspace'));
    $this->get('/platform/subscribers')->assertInertia(fn ($page) => $page->has('stats.Total Subscribers')->where('workspaces', []));
});

it('lets the super admin add an admin to a workspace branch', function () {
    Notification::fake();
    $this->post('/platform/users', ['name' => 'TEST New Admin', 'email' => 'new-admin@example.test', 'organisation_id' => $this->org, 'branch_id' => $this->branch,
        'password' => 'Str0ng-Password!', 'password_confirmation' => 'Str0ng-Password!'])->assertRedirect()->assertSessionHas('success');
    $user = User::where('email', 'new-admin@example.test')->firstOrFail();
    setPermissionsTeamId($this->org);
    expect($user->hasRole('organization_admin'))->toBeTrue()->and($user->hasVerifiedEmail())->toBeFalse();
    setPermissionsTeamId(null);
    $this->assertDatabaseHas('branch_memberships', ['user_id' => $user->id, 'branch_id' => $this->branch, 'active' => true]);
    $this->assertDatabaseHas('billing_audit_logs', ['action' => 'platform.user_created', 'entity_id' => (string) $user->id]);
    Notification::assertSentTo($user, VerifyEmail::class);
    $this->get('/platform/users?search=new-admin')->assertInertia(fn ($page) => $page->has('rows', 1)->where('rows.0.workspace_role', 'admin'));
});

it('rejects invalid additions and enforces the plan user limit plus extra seats', function () {
    $valid = ['name' => 'TEST Admin', 'email' => 'admin@example.test', 'organisation_id' => $this->org, 'branch_id' => $this->branch, 'password' => 'Str0ng-Password!', 'password_confirmation' => 'Str0ng-Password!'];
    $this->post('/platform/users', [...$valid, 'email' => $this->agent->email])->assertSessionHasErrors('email');
    $this->post('/platform/users', [...$valid, 'branch_id' => (string) Str::uuid()])->assertSessionHasErrors('branch_id');
    ($this->member)(User::factory()->create(), 'agent');
    ($this->member)(User::factory()->create(), 'agent');
    $this->post('/platform/users', $valid)->assertSessionHasErrors('organisation_id');
    $this->assertDatabaseMissing('users', ['email' => 'admin@example.test']);
    // The workspace pays for one more account: the Super Admin grants an extra seat.
    $this->post('/platform/organizations/'.$this->org.'/seats', ['extra_user_seats' => 1, 'reason' => 'TEST paid for 1 extra'])->assertRedirect()->assertSessionHas('success');
    $this->assertDatabaseHas('billing_audit_logs', ['action' => 'platform.extra_seats_changed', 'entity_id' => $this->org]);
    $this->post('/platform/users', $valid)->assertSessionHasNoErrors();
    $this->assertDatabaseHas('users', ['email' => 'admin@example.test']);
    $this->post('/platform/users', [...$valid, 'email' => 'second@example.test'])->assertSessionHasErrors('organisation_id');
    // Seats cannot drop below the accounts already in use.
    $this->post('/platform/organizations/'.$this->org.'/seats', ['extra_user_seats' => 0, 'reason' => 'TEST'])->assertSessionHasErrors('extra_user_seats');
    $this->post('/platform/organizations/'.$this->org.'/seats', ['extra_user_seats' => -1, 'reason' => 'TEST'])->assertSessionHasErrors('extra_user_seats');
    $this->actingAs($this->subscriber);
    $this->post('/platform/users', $valid)->assertForbidden();
    $this->post('/platform/organizations/'.$this->org.'/seats', ['extra_user_seats' => 50, 'reason' => 'TEST'])->assertForbidden();
});

it('deletes an agent account without losing its history', function () {
    $email = $this->agent->email;
    $this->delete('/platform/users/'.$this->agent->id, ['reason' => 'TEST left the company'])->assertRedirect()->assertSessionHas('success');
    $agent = $this->agent->fresh();
    expect($agent->account_status)->toBe('deleted')->and($agent->email)->not->toBe($email);
    $this->assertDatabaseHas('branch_memberships', ['user_id' => $agent->id, 'active' => false]);
    $this->assertDatabaseMissing('model_has_roles', ['model_id' => $agent->id]);
    $this->assertDatabaseHas('billing_audit_logs', ['action' => 'platform.user_deleted', 'entity_id' => (string) $agent->id]);
    $this->get('/platform/users')->assertInertia(fn ($page) => $page->where('stats.Total agents', 0)->where('total', 2));
    // Their address can be used again, and an old session no longer works.
    expect(User::where('email', $email)->exists())->toBeFalse();
    $this->actingAs($agent)->get('/settings/profile')->assertRedirect('/login');
    $this->assertGuest();
});

it('protects the super admin, workspace owner and accounts without a workspace role', function () {
    $this->delete('/platform/users/'.$this->owner->id, ['reason' => 'attempt'])->assertForbidden();
    $this->delete('/platform/users/'.$this->subscriber->id, ['reason' => 'attempt'])->assertSessionHasErrors('reason');
    $this->delete('/platform/users/'.User::factory()->create()->id, ['reason' => 'attempt'])->assertStatus(422);
    $this->delete('/platform/users/'.$this->agent->id)->assertSessionHasErrors('reason');
    expect($this->subscriber->fresh()->account_status)->toBe('active')->and($this->agent->fresh()->account_status)->toBe('active');
    $this->actingAs($this->agent)->delete('/platform/users/'.$this->subscriber->id, ['reason' => 'attempt'])->assertForbidden();
});
