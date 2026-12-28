<?php

use App\Models\Billing\Payment;
use App\Models\Billing\Plan;
use App\Models\Billing\Registration;
use App\Models\Billing\Subscription;
use App\Models\User;
use App\Services\Billing\AgentCapacity;
use App\Services\Billing\PlatformPresentation;
use Database\Seeders\WorkspacePermissionSeeder;
use Illuminate\Foundation\Testing\DatabaseMigrations;
use Illuminate\Support\Facades\DB;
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
    $this->get('/platform/users?role=manager')->assertOk()->assertInertia(fn ($page) => $page->has('rows', 0));
    $this->get('/platform/users?role=unknown')->assertSessionHasErrors('role');
    $this->get('/platform/users')->assertOk()->assertInertia(fn ($page) => $page->component('super-admin/users')
        ->where('stats.Total admins', 2)->where('stats.Total agents', 1)->missing('stats.Total Users')
        ->where('workspaces.0.id', $this->org)->where('workspaces.0.branches.0.id', $this->branch)
        ->where('workspaces.0.seats.plan_users', 4)->where('workspaces.0.seats.used', 3)->where('workspaces.0.seats.limit', 4));
    $this->get('/platform/users?role=agent')->assertInertia(fn ($page) => $page->has('rows', 1)->where('rows.0.name', 'TEST Agent')
        ->where('rows.0.workspace_role', 'agent')->where('rows.0.company_name', 'TEST Users Workspace'));
    $this->get('/platform/subscribers')->assertRedirect('/platform/users');
});

it('no longer offers adding admins, creating organizations or assigning members', function () {
    $this->post('/platform/users')->assertStatus(405);
    $this->post('/platform/organizations')->assertStatus(405);
    foreach (['groups', 'members'] as $path) {
        $this->post('/platform/organizations/'.$this->org.'/'.$path)->assertNotFound();
    }
    $this->get('/platform/organizations/'.$this->org.'/structure')->assertNotFound();
});

it('grants extra seats to an admin and only by the super admin', function () {
    // Extra seats belong to an Admin and are for their agents.
    $url = '/platform/organizations/'.$this->org.'/seats';
    $this->post($url, ['extra_user_seats' => 1, 'reason' => 'TEST'])->assertSessionHasErrors('admin_user_id');
    $this->post($url, ['admin_user_id' => $this->agent->id, 'extra_user_seats' => 1, 'reason' => 'TEST'])->assertSessionHasErrors('admin_user_id');
    $this->post($url, ['admin_user_id' => $this->subscriber->id, 'extra_user_seats' => -1, 'reason' => 'TEST'])->assertSessionHasErrors('extra_user_seats');
    $this->post($url, ['admin_user_id' => $this->subscriber->id, 'extra_user_seats' => 1, 'reason' => 'TEST paid for 1 extra'])->assertSessionHasNoErrors()->assertSessionHas('success');
    $this->assertDatabaseHas('organisation_members', ['user_id' => $this->subscriber->id, 'extra_user_seats' => 1, 'is_admin' => false]);
    $this->assertDatabaseHas('billing_audit_logs', ['action' => 'platform.extra_seats_changed', 'entity_id' => $this->org]);
    $this->actingAs($this->subscriber);
    $this->post('/platform/organizations/'.$this->org.'/seats', ['extra_user_seats' => 50, 'reason' => 'TEST'])->assertForbidden();
});

it('keeps extra seats for the agents of the admin who holds them', function () {
    $second = ($this->member)(User::factory()->create(['name' => 'TEST Second Admin']), 'branch_admin');
    $report = fn (User $agent, ?User $admin) => DB::table('branch_memberships')->where('user_id', $agent->id)->update(['manager_user_id' => $admin?->id]);
    $extra = ($this->member)(User::factory()->create(), 'agent');
    $report($this->agent, $second);
    $report($extra, $second);
    $capacity = app(AgentCapacity::class);
    $subscription = Subscription::where('organisation_id', $this->org)->firstOrFail();
    $available = fn (User $admin) => $capacity->usage($subscription, $admin->id)['available'];
    // All 4 plan seats are taken: 2 admins and 2 agents.
    expect($available($this->subscriber))->toBe(0)->and($available($second))->toBe(0);
    $url = '/platform/organizations/'.$this->org.'/seats';
    $this->post($url, ['admin_user_id' => $this->subscriber->id, 'extra_user_seats' => 2, 'reason' => 'TEST'])->assertSessionHasNoErrors();
    expect($available($this->subscriber))->toBe(2)->and($available($second))->toBe(0)->and($available($this->agent))->toBe(0);
    $own = ($this->member)(User::factory()->create(), 'agent');
    $nested = ($this->member)(User::factory()->create(), 'agent');
    $report($own, $this->subscriber);
    $report($nested, $own);
    expect($available($this->subscriber))->toBe(0)->and($capacity->overflow($capacity->seats($this->org, $subscription)))->toBe(0);
    // Seats in use cannot be taken away.
    $this->post($url, ['admin_user_id' => $this->subscriber->id, 'extra_user_seats' => 1, 'reason' => 'TEST'])->assertSessionHasErrors('extra_user_seats');
    expect((int) DB::table('organisations')->where('id', $this->org)->value('extra_user_seats'))->toBe(2);
    $this->get('/platform/users')->assertInertia(fn ($page) => $page->where('workspaces.0.seats.used', 6)->where('workspaces.0.seats.limit', 6)->where('workspaces.0.seats.shared_used', 4)->has('workspaces.0.seats.admins', 2));
    // Deleting the Admin keeps the paid seats as shared seats, so the workspace is not locked out.
    $this->delete('/platform/users/'.$second->id, ['reason' => 'TEST'])->assertSessionHasNoErrors();
    expect($capacity->overflow($capacity->seats($this->org, $subscription)))->toBe(0);
});

it('shows and filters agents by the admin they work under', function () {
    $second = ($this->member)(User::factory()->create(['name' => 'TEST Second Admin']), 'branch_admin');
    $nested = ($this->member)(User::factory()->create(['name' => 'TEST Nested Agent']), 'agent');
    $loose = ($this->member)(User::factory()->create(['name' => 'TEST Loose Agent']), 'agent');
    $report = fn (User $agent, User $to) => DB::table('branch_memberships')->where('user_id', $agent->id)->update(['manager_user_id' => $to->id]);
    $report($this->agent, $this->subscriber);
    $report($nested, $this->agent);
    $rows = fn (string $query) => collect($this->get('/platform/users'.$query)->assertOk()->inertiaProps()['rows'])->keyBy('id');
    $all = $rows('');
    expect($all[$this->subscriber->id]['agent_count'])->toBe(2)->and($all[$second->id]['agent_count'])->toBe(0);
    expect($all[$this->agent->id]['reports_to'])->toBe(['name' => 'TEST Workspace Owner', 'admin' => 'TEST Workspace Owner']);
    expect($all[$nested->id]['reports_to'])->toBe(['name' => 'TEST Agent', 'admin' => 'TEST Workspace Owner']);
    expect($all[$loose->id]['reports_to'])->toBe(['name' => null, 'admin' => null])->and($all[$this->owner->id]['agent_count'])->toBeNull();
    expect($rows('?admin='.$this->subscriber->id)->keys()->sort()->values()->all())->toBe([$this->agent->id, $nested->id]);
    expect($rows('?search=Nested&admin='.$this->subscriber->id)->keys()->all())->toBe([$nested->id]);
    expect($rows('?admin='.$second->id))->toBeEmpty()->and($rows('?admin='.$this->agent->id))->toBeEmpty();
    $this->get('/platform/users?admin=abc')->assertSessionHasErrors('admin');
    // Deleted agents leave the count, and agents of a deleted Admin have nobody above them.
    $this->delete('/platform/users/'.$nested->id, ['reason' => 'TEST'])->assertSessionHasNoErrors();
    $report($this->agent, $second);
    expect($rows('')[$second->id]['agent_count'])->toBe(1);
    $this->delete('/platform/users/'.$second->id, ['reason' => 'TEST'])->assertSessionHasNoErrors();
    expect($rows('')[$this->agent->id]['reports_to'])->toBe(['name' => null, 'admin' => null]);
});

it('filters users by organization, branch and group', function () {
    $east = (string) Str::uuid();
    $sales = (string) Str::uuid();
    DB::table('branches')->insert(['id' => $east, 'organisation_id' => $this->org, 'name' => 'East', 'created_at' => now(), 'updated_at' => now()]);
    DB::table('workspace_groups')->insert(['id' => $sales, 'organisation_id' => $this->org, 'branch_id' => $this->branch, 'name' => 'Sales', 'created_at' => now(), 'updated_at' => now()]);
    DB::table('branch_memberships')->where('user_id', $this->agent->id)->update(['group_id' => $sales]);
    $rows = fn (string $query) => collect($this->get('/platform/users'.$query)->assertOk()->inertiaProps()['rows'])->pluck('id')->sort()->values()->all();
    expect($rows('?organization='.$this->org))->toBe([$this->subscriber->id, $this->agent->id]);
    expect($rows('?organization='.Str::uuid()))->toBeEmpty();
    expect($rows('?organization='.$this->org.'&branch='.$this->branch))->toBe([$this->subscriber->id, $this->agent->id]);
    expect($rows('?organization='.$this->org.'&branch='.$east))->toBeEmpty();
    expect($rows('?organization='.$this->org.'&group='.$sales))->toBe([$this->agent->id]);
    $this->get('/platform/users?group=abc')->assertSessionHasErrors('group');
    $this->get('/platform/users')->assertInertia(fn ($page) => $page->where('workspaces.0.branches.1.groups.0.id', $sales));
    expect(collect(app(PlatformPresentation::class)->seats($this->org)['admins'])->firstWhere('id', $this->subscriber->id)['branches'])
        ->toBe([['branch_id' => $this->branch, 'group_id' => null]]);
});

it('keeps extra seats granted before admins were chosen as shared seats', function () {
    DB::table('organisations')->where('id', $this->org)->update(['extra_user_seats' => 2]);
    expect(app(PlatformPresentation::class)->seats($this->org))->toMatchArray(['limit' => 6, 'shared_limit' => 6, 'unassigned' => 2]);
    $url = '/platform/organizations/'.$this->org.'/seats';
    $this->post($url, ['extra_user_seats' => 3, 'reason' => 'TEST'])->assertSessionHasErrors('admin_user_id');
    $this->post($url, ['extra_user_seats' => 0, 'reason' => 'TEST'])->assertSessionHasNoErrors();
    $this->post($url, ['admin_user_id' => $this->subscriber->id, 'extra_user_seats' => 2, 'reason' => 'TEST'])->assertSessionHasNoErrors();
    expect(app(PlatformPresentation::class)->seats($this->org))->toMatchArray(['limit' => 6, 'shared_limit' => 4, 'unassigned' => 0, 'extra' => 2]);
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

it('deletes an organization, ends its access and keeps its billing history', function () {
    $url = '/platform/organizations/'.$this->org;
    $this->delete($url)->assertSessionHasErrors('reason');
    $subscription = Subscription::where('organisation_id', $this->org)->firstOrFail();
    $payment = Payment::create(['subscription_id' => $subscription->id, 'provider' => 'manual', 'status' => 'pending', 'amount' => 100, 'currency' => 'MYR', 'submitted_reference' => 'TEST-PENDING']);
    $this->delete($url, ['reason' => 'TEST'])->assertSessionHasErrors('reason');
    expect($subscription->fresh()->status)->toBe('active');
    $payment->update(['status' => 'paid']);

    $this->delete($url, ['reason' => 'TEST closed'])->assertSessionHasNoErrors()->assertSessionHas('success');
    expect($subscription->fresh()->status)->toBe('cancelled')->and($payment->fresh()->status)->toBe('paid');
    $this->assertDatabaseHas('organisations', ['id' => $this->org, 'workspace_status' => 'deleted']);
    $this->assertDatabaseMissing('branch_memberships', ['organisation_id' => $this->org, 'active' => true]);
    $this->assertDatabaseHas('billing_audit_logs', ['action' => 'platform.organisation_deleted', 'entity_id' => $this->org]);
    $this->get('/platform/organizations')->assertInertia(fn ($page) => $page->has('rows', 0)->where('stats.Total organizations', 0));
    $this->get('/platform/users')->assertOk()->assertInertia(fn ($page) => $page->has('workspaces', 0));

    // It cannot be deleted twice, reopened or given seats, and its owner's account can now be deleted.
    $this->delete($url, ['reason' => 'TEST'])->assertNotFound();
    $this->post('/platform/billing/organisations/'.$this->org, ['status' => 'ready', 'reason' => 'TEST'])->assertNotFound();
    $this->post($url.'/seats', ['extra_user_seats' => 0, 'reason' => 'TEST'])->assertNotFound();
    $this->actingAs($this->subscriber)->get('/dashboard')->assertRedirect('/billing/checkout');
    expect($this->get('/billing/checkout')->status())->toBeLessThan(500)->and($this->get('/billing')->status())->toBeLessThan(500);
    $this->actingAs($this->agent)->get('/dashboard')->assertForbidden();
    $this->delete($url, ['reason' => 'attempt'])->assertForbidden();
    $this->actingAs($this->owner)->delete('/platform/users/'.$this->subscriber->id, ['reason' => 'TEST'])->assertSessionHasNoErrors();
    expect($this->subscriber->fresh()->account_status)->toBe('deleted');
});

it('protects the super admin, workspace owner and accounts without a workspace role', function () {
    $this->delete('/platform/users/'.$this->owner->id, ['reason' => 'attempt'])->assertForbidden();
    $this->delete('/platform/users/'.$this->subscriber->id, ['reason' => 'attempt'])->assertSessionHasErrors('reason');
    $this->delete('/platform/users/'.User::factory()->create()->id, ['reason' => 'attempt'])->assertStatus(422);
    $this->delete('/platform/users/'.$this->agent->id)->assertSessionHasErrors('reason');
    expect($this->subscriber->fresh()->account_status)->toBe('active')->and($this->agent->fresh()->account_status)->toBe('active');
    $this->actingAs($this->agent)->delete('/platform/users/'.$this->subscriber->id, ['reason' => 'attempt'])->assertForbidden();
});
