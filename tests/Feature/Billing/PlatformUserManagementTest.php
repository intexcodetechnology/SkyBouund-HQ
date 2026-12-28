<?php

use App\Models\Billing\Plan;
use App\Models\Billing\Registration;
use App\Models\Billing\Subscription;
use App\Models\User;
use App\Services\Billing\AgentCapacity;
use App\Services\Billing\PlatformPresentation;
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
    $this->get('/platform/subscribers')->assertRedirect('/platform/users');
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

it('adds an admin to a group of the chosen branch only', function () {
    Notification::fake();
    $branch = (string) Str::uuid();
    DB::table('branches')->insert(['id' => $branch, 'organisation_id' => $this->org, 'name' => 'TEST Second Branch', 'created_at' => now(), 'updated_at' => now()]);
    [$group, $other] = [(string) Str::uuid(), (string) Str::uuid()];
    foreach ([$group => $this->branch, $other => $branch] as $id => $of) {
        DB::table('workspace_groups')->insert(['id' => $id, 'organisation_id' => $this->org, 'branch_id' => $of, 'name' => 'TEST Group', 'created_at' => now(), 'updated_at' => now()]);
    }
    $this->get('/platform/users')->assertInertia(fn ($page) => $page->where('workspaces.0.branches.0.groups', [['id' => $group, 'name' => 'TEST Group']]));
    $new = ['name' => 'TEST Grouped', 'email' => 'grouped@example.test', 'workspace' => 'existing', 'organisation_id' => $this->org, 'branch_id' => $this->branch, 'password' => 'Str0ng-Password!', 'password_confirmation' => 'Str0ng-Password!'];
    $this->post('/platform/users', [...$new, 'group_id' => $other])->assertSessionHasErrors('group_id');
    $this->assertDatabaseMissing('users', ['email' => 'grouped@example.test']);
    $this->post('/platform/users', [...$new, 'group_id' => $group])->assertSessionHasNoErrors();
    $this->assertDatabaseHas('branch_memberships', ['user_id' => User::where('email', 'grouped@example.test')->value('id'), 'branch_id' => $this->branch, 'group_id' => $group]);
});

it('rejects invalid additions and enforces the plan user limit plus extra seats', function () {
    $valid = ['name' => 'TEST Admin', 'email' => 'admin@example.test', 'organisation_id' => $this->org, 'branch_id' => $this->branch, 'password' => 'Str0ng-Password!', 'password_confirmation' => 'Str0ng-Password!'];
    $this->post('/platform/users', [...$valid, 'email' => $this->agent->email])->assertSessionHasErrors('email');
    $this->post('/platform/users', [...$valid, 'branch_id' => (string) Str::uuid()])->assertSessionHasErrors('branch_id');
    ($this->member)(User::factory()->create(), 'agent');
    ($this->member)(User::factory()->create(), 'agent');
    $this->post('/platform/users', $valid)->assertSessionHasErrors('organisation_id');
    $this->assertDatabaseMissing('users', ['email' => 'admin@example.test']);
    // Extra seats belong to an Admin and are for their agents, so they never make room for another Admin.
    $url = '/platform/organizations/'.$this->org.'/seats';
    $this->post($url, ['extra_user_seats' => 1, 'reason' => 'TEST'])->assertSessionHasErrors('admin_user_id');
    $this->post($url, ['admin_user_id' => $this->agent->id, 'extra_user_seats' => 1, 'reason' => 'TEST'])->assertSessionHasErrors('admin_user_id');
    $this->post($url, ['admin_user_id' => $this->subscriber->id, 'extra_user_seats' => -1, 'reason' => 'TEST'])->assertSessionHasErrors('extra_user_seats');
    $this->post($url, ['admin_user_id' => $this->subscriber->id, 'extra_user_seats' => 1, 'reason' => 'TEST paid for 1 extra'])->assertSessionHasNoErrors()->assertSessionHas('success');
    $this->assertDatabaseHas('organisation_members', ['user_id' => $this->subscriber->id, 'extra_user_seats' => 1, 'is_admin' => false]);
    $this->assertDatabaseHas('billing_audit_logs', ['action' => 'platform.extra_seats_changed', 'entity_id' => $this->org]);
    $this->post('/platform/users', $valid)->assertSessionHasErrors('organisation_id');
    $this->actingAs($this->subscriber);
    $this->post('/platform/users', $valid)->assertForbidden();
    $this->post('/platform/organizations/'.$this->org.'/seats', ['extra_user_seats' => 50, 'reason' => 'TEST'])->assertForbidden();
});

describe('plans chosen while adding an admin', function () {
    beforeEach(function () {
        DB::table('billing_settings')->insert(['id' => 1, 'configuration' => json_encode([
            'issuer_name' => 'TEST issuer', 'issuer_address' => 'TEST address', 'issuer_registration' => 'TEST',
            'invoice_prefix' => 'TEST', 'payment_instructions' => 'TEST ONLY', 'tax_mode' => 'none',
            'terms_content' => 'TEST terms', 'privacy_content' => 'TEST privacy', 'policies_approved' => true, 'policy_version' => 'test-v1',
        ]), 'next_invoice_number' => 1, 'created_at' => now(), 'updated_at' => now()]);
        $this->paidPlan = Plan::create(['name' => 'TEST Ten Users', 'public_slot' => 2, 'active' => true, 'monthly_amount' => 120000, 'features' => ['dashboard' => true], 'limits' => ['users' => 10, 'agents' => 9, 'branches' => 1]]);
        $this->admin = ['name' => 'TEST Payer', 'email' => 'payer@example.test', 'password' => 'Str0ng-Password!', 'password_confirmation' => 'Str0ng-Password!'];
        $this->payment = ['plan_id' => $this->paidPlan->id, 'cycle' => 'monthly', 'amount' => 120000, 'reference' => 'TEST-REF-1'];
        $this->existing = ['workspace' => 'existing', 'organisation_id' => $this->org, 'branch_id' => $this->branch];
        Notification::fake();
    });

    it('creates a new organization on the paid plan with its seats', function () {
        $this->post('/platform/users', [...$this->admin, ...$this->payment, 'workspace' => 'new', 'company_name' => 'TEST New Company'])->assertSessionHasNoErrors()->assertSessionHas('success');
        $user = User::where('email', 'payer@example.test')->firstOrFail();
        $subscription = Subscription::where('buyer_id', $user->id)->firstOrFail();
        expect($subscription->status)->toBe('active')->and($user->portalRole())->toBe('admin');
        expect(app(PlatformPresentation::class)->seats($subscription->organisation_id))->toMatchArray(['plan' => 'TEST Ten Users', 'limit' => 10, 'used' => 1]);
        $this->assertDatabaseHas('organisations', ['id' => $subscription->organisation_id, 'name' => 'TEST New Company', 'workspace_status' => 'ready']);
        $this->assertDatabaseHas('payment_transactions', ['subscription_id' => $subscription->id, 'status' => 'paid', 'amount' => 120000, 'verified_reference' => 'TEST-REF-1', 'provider' => 'manual']);
        $this->assertDatabaseHas('invoices', ['subscription_id' => $subscription->id]);
        Notification::assertSentTo($user, VerifyEmail::class);
        $this->get('/platform/users')->assertInertia(fn ($page) => $page->where('billingReady', true)->has('plans', 1)->where('plans.0.totals.monthly', 120000)->where('plans.0.limits.users', 10));
    });

    it('moves an existing full organization to a different paid plan', function () {
        ($this->member)(User::factory()->create(), 'branch_admin');
        ($this->member)(User::factory()->create(), 'agent');
        $this->post('/platform/users', [...$this->admin, ...$this->existing])->assertSessionHasErrors('organisation_id');
        $old = Subscription::where('organisation_id', $this->org)->firstOrFail();
        $this->post('/platform/users', [...$this->admin, ...$this->existing, ...$this->payment])->assertSessionHasNoErrors();
        expect($old->fresh()->status)->toBe('cancelled');
        expect(app(PlatformPresentation::class)->seats($this->org))->toMatchArray(['plan_id' => $this->paidPlan->id, 'limit' => 10, 'used' => 5]);
        // Another Admin joins on the same plan without a second payment.
        $this->post('/platform/users', [...$this->admin, ...$this->existing, 'email' => 'second@example.test'])->assertSessionHasNoErrors();
        expect(app(PlatformPresentation::class)->seats($this->org)['used'])->toBe(6)->and(Subscription::where('organisation_id', $this->org)->count())->toBe(2);
        $this->post('/platform/users', [...$this->admin, ...$this->existing, ...$this->payment, 'email' => 'third@example.test', 'reference' => 'TEST-REF-2'])->assertSessionHasErrors('plan_id');
    });

    it('saves nothing when the plan or payment is invalid', function () {
        $new = [...$this->admin, ...$this->payment, 'workspace' => 'new', 'company_name' => 'TEST New Company'];
        $this->post('/platform/users', [...$new, 'plan_id' => ''])->assertSessionHasErrors('plan_id');
        $this->post('/platform/users', [...$new, 'plan_id' => (string) Str::uuid()])->assertSessionHasErrors('plan_id');
        $this->post('/platform/users', [...$new, 'reference' => ''])->assertSessionHasErrors('reference');
        $this->post('/platform/users', [...$new, 'amount' => 1])->assertSessionHasErrors('plan_id');
        $this->post('/platform/users', [...$new, 'cycle' => 'yearly'])->assertSessionHasErrors('plan_id');
        $small = Plan::create(['name' => 'TEST Tiny', 'active' => true, 'monthly_amount' => 100, 'features' => ['dashboard' => true], 'limits' => ['users' => 2, 'agents' => 1, 'branches' => 1]]);
        $this->post('/platform/users', [...$this->admin, ...$this->existing, ...$this->payment, 'plan_id' => $small->id, 'amount' => 100])->assertSessionHasErrors('plan_id');
        DB::table('billing_settings')->update(['configuration' => '{}']);
        $this->post('/platform/users', $new)->assertSessionHasErrors('plan_id');
        $this->assertDatabaseMissing('users', ['email' => 'payer@example.test']);
        $this->assertDatabaseMissing('organisations', ['name' => 'TEST New Company']);
        $this->assertDatabaseCount('payment_transactions', 0);
        expect(Subscription::where('organisation_id', $this->org)->value('status'))->toBe('active');
    });

    it('rejects a payment reference that was already used', function () {
        $new = [...$this->admin, ...$this->payment, 'workspace' => 'new', 'company_name' => 'TEST New Company'];
        $this->post('/platform/users', $new)->assertSessionHasNoErrors();
        $this->post('/platform/users', [...$new, 'email' => 'other@example.test'])->assertSessionHasErrors('reference');
        $this->assertDatabaseMissing('users', ['email' => 'other@example.test']);
    });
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
    // Their agents cannot move to an Admin without a seat, and seats in use cannot be taken away.
    $this->post('/platform/organizations/'.$this->org.'/members', ['user_id' => $own->id, 'branch_id' => $this->branch, 'manager_user_id' => $second->id])->assertSessionHasErrors('manager_user_id');
    expect(DB::table('branch_memberships')->where('user_id', $own->id)->value('manager_user_id'))->toBe($this->subscriber->id);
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

it('filters users by organization, branch and group, and adds an Admin to a group', function () {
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

    Notification::fake();
    $admin = ['name' => 'TEST Group Admin', 'email' => 'group-admin@example.test', 'password' => 'Str0ng-Password!', 'password_confirmation' => 'Str0ng-Password!',
        'workspace' => 'existing', 'organisation_id' => $this->org];
    $this->post('/platform/users', [...$admin, 'branch_id' => $east, 'group_id' => $sales])->assertSessionHasErrors('group_id');
    $this->post('/platform/users', [...$admin, 'branch_id' => $this->branch, 'group_id' => $sales])->assertSessionHasNoErrors();
    $id = User::where('email', 'group-admin@example.test')->value('id');
    expect(DB::table('branch_memberships')->where('user_id', $id)->value('group_id'))->toBe($sales);
    expect(collect(app(PlatformPresentation::class)->seats($this->org)['admins'])->firstWhere('id', $id)['branches'])
        ->toBe([['branch_id' => $this->branch, 'group_id' => $sales]]);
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

it('protects the super admin, workspace owner and accounts without a workspace role', function () {
    $this->delete('/platform/users/'.$this->owner->id, ['reason' => 'attempt'])->assertForbidden();
    $this->delete('/platform/users/'.$this->subscriber->id, ['reason' => 'attempt'])->assertSessionHasErrors('reason');
    $this->delete('/platform/users/'.User::factory()->create()->id, ['reason' => 'attempt'])->assertStatus(422);
    $this->delete('/platform/users/'.$this->agent->id)->assertSessionHasErrors('reason');
    expect($this->subscriber->fresh()->account_status)->toBe('active')->and($this->agent->fresh()->account_status)->toBe('active');
    $this->actingAs($this->agent)->delete('/platform/users/'.$this->subscriber->id, ['reason' => 'attempt'])->assertForbidden();
});
