<?php

use App\Models\User;
use App\Services\CustomerService;
use App\Services\Tenancy\TenantContext;
use Database\Seeders\WorkspacePermissionSeeder;
use Illuminate\Foundation\Testing\DatabaseMigrations;
use Illuminate\Support\Carbon;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;
use Tests\Support\PaidWorkspace;

uses(DatabaseMigrations::class);

beforeEach(function () {
    $this->withoutVite();
    // 10:00 on 18 December in Malaysia.
    $this->travelTo(Carbon::parse('2026-12-18 02:00:00', 'UTC'));
    [$this->org, $this->otherOrg, $this->branch, $this->sibling, $this->foreign] = array_map(fn () => (string) Str::uuid(), range(1, 5));
    foreach ([$this->org, $this->otherOrg] as $id) {
        DB::table('organisations')->insert(['id' => $id, 'name' => 'Test organisation']);
    }
    foreach ([[$this->org, $this->branch], [$this->org, $this->sibling], [$this->otherOrg, $this->foreign]] as [$org, $branch]) {
        DB::table('branches')->insert(['id' => $branch, 'organisation_id' => $org, 'name' => 'Branch '.$branch]);
    }
    $this->member = function (string $name, string $role, ?string $branch = null): User {
        $user = User::factory()->create(['name' => $name]);
        DB::table('branch_memberships')->insert(['user_id' => $user->id, 'organisation_id' => $this->org, 'branch_id' => $branch ?? $this->branch, 'active' => true]);
        setPermissionsTeamId($this->org);
        $user->assignRole($role);
        setPermissionsTeamId(null);

        return $user;
    };
    (new WorkspacePermissionSeeder)->run();
    $this->manager = ($this->member)('Manager', 'organization_admin');
    $this->agent = ($this->member)('Agent One', 'agent');
    PaidWorkspace::create($this->org, $this->manager);
    $this->payload = ['display_name' => 'Example Customer', 'phone' => '+60123456789', 'ic' => '900101101234', 'lifecycle_status' => 'pending', 'action_status' => 'new', 'do_not_call' => false];
    $this->add = function (string $name = 'Example Customer'): string {
        $this->actingAs($this->manager)->post('/customers', [...$this->payload, 'display_name' => $name])->assertSessionHasNoErrors();

        return DB::table('customers')->where('display_name', $name)->value('id');
    };
    $this->outcome = function (User $user, string $customer, string $status) {
        $version = DB::table('customers')->where('id', $customer)->value('version');
        $this->actingAs($user)->patch("/customers/$customer/outcome", ['action_status' => $status, 'version' => $version])->assertSessionHasNoErrors();
        $this->travel(1)->minutes();
    };
    $this->report = fn (User $user, string $query = '') => $this->actingAs($user)->get('/reports'.$query)->assertOk()->inertiaProps();
    $this->row = fn (array $props, User $user) => collect($props['performance'])->firstWhere('id', $user->id);
});

it('counts each customer once under the last result the user set', function () {
    $customer = ($this->add)();
    ($this->outcome)($this->agent, $customer, 'interested');
    ($this->outcome)($this->agent, $customer, 'closed');
    $props = ($this->report)($this->agent);
    expect($props['performance'])->toHaveCount(1);
    $agent = ($this->row)($props, $this->agent);
    expect($agent['customers'])->toBe(1)->and($agent['results']['closed'])->toBe(1)->and($agent['results']['interested'])->toBe(0);
    expect($props['totals']['customers'])->toBe(1)->and($props['records']['total'])->toBe(2);
    expect($props['records']['data'][0])->toMatchArray(['customer' => 'Example Customer', 'from' => 'Interested', 'to' => 'Closed']);
    $manager = ($this->report)($this->manager);
    expect(($this->row)($manager, $this->manager)['results']['new'])->toBe(1)->and($manager['records']['total'])->toBe(1);
});

it('records the status chosen in the full customer form, only when it changes', function () {
    $customer = ($this->add)();
    $this->actingAs($this->agent)->patch('/customers/'.$customer, [...$this->payload, 'ic' => '', 'action_status' => 'follow_up', 'remind_in_months' => 1, 'version' => 1])->assertSessionHasNoErrors();
    $this->travel(1)->minutes();
    $this->patch('/customers/'.$customer, [...$this->payload, 'ic' => '', 'action_status' => 'follow_up', 'version' => 2])->assertSessionHasNoErrors();
    $props = ($this->report)($this->agent);
    expect($props['performance'])->toHaveCount(1);
    expect($props['performance'][0])->toMatchArray(['customers' => 1, 'open' => 1, 'overdue' => 0]);
    expect($props['performance'][0]['results']['follow_up'])->toBe(1);
    expect($props['records']['data'][0]['to'])->toBeNull();
    expect(collect($props['records']['data'])->pluck('activity')->all())->toContain('Follow-up created');
});

it('uses Malaysian calendar days and defaults to the current month', function () {
    DB::table('subscriptions')->update(['period_start' => '2026-11-01 00:00:00']);
    // 30 November 23:59 and 1 December 00:00 in Malaysia.
    $this->travelTo(Carbon::parse('2026-11-30 15:59:00', 'UTC'));
    ($this->add)('November Customer');
    $this->travelTo(Carbon::parse('2026-11-30 16:00:00', 'UTC'));
    ($this->add)('December Customer');
    $this->travelTo(Carbon::parse('2026-12-18 02:00:00', 'UTC'));
    $props = ($this->report)($this->manager);
    expect($props['filters'])->toMatchArray(['from' => '2026-12-01', 'to' => '2026-12-18']);
    expect(array_column($props['records']['data'], 'customer'))->toBe(['December Customer'])->and($props['totals']['customers'])->toBe(1);
    $november = ($this->report)($this->manager, '?from=2026-11-30&to=2026-11-30');
    expect(array_column($november['records']['data'], 'customer'))->toBe(['November Customer']);
});

it('shows every account only its own work, managers included', function () {
    ($this->add)('Manager Only');
    $own = ($this->add)('Agent Customer');
    ($this->outcome)($this->agent, $own, 'interested');
    foreach ([[$this->agent, 'Agent Customer', 'Manager Only', 'Agent One', 'Manager'], [$this->manager, 'Manager Only', 'Interested', 'Manager', 'Agent One']] as [$user, $mine, $hidden, $name, $other]) {
        foreach (['', '?agent='.($user->is($this->agent) ? $this->manager->id : $this->agent->id)] as $query) {
            $props = ($this->report)($user, $query);
            expect($props)->not->toHaveKeys(['managesTeam', 'agents', 'customers']);
            expect(array_column($props['performance'], 'id'))->toBe([$user->id]);
            expect(array_column($props['records']['data'], 'customer'))->toContain($mine);
        }
        expect($this->get('/reports/work.csv?agent='.$this->manager->id)->assertOk()->getContent())->toContain($mine)->not->toContain($hidden)->not->toContain('60123456789');
        expect($this->get('/reports/performance.csv')->assertOk()->getContent())->toContain($name)->not->toContain($other);
        $this->get('/reports/work.pdf')->assertOk();
    }
});

it('never reports other branches or organisations', function () {
    $outsider = ($this->member)('Sibling Agent', 'agent', $this->sibling);
    foreach ([[$this->org, $this->sibling], [$this->otherOrg, $this->foreign]] as [$org, $branch]) {
        $id = (string) Str::uuid();
        DB::table('customers')->insert(['id' => $id, 'organisation_id' => $org, 'branch_id' => $branch, 'display_name' => 'Hidden Customer', 'phone' => '+60111111111', 'created_at' => now(), 'updated_at' => now()]);
        DB::table('audit_events')->insert(['id' => (string) Str::uuid(), 'organisation_id' => $org, 'branch_id' => $branch, 'actor_user_id' => $outsider->id, 'action' => 'customer.created', 'entity_type' => 'customer', 'entity_id' => $id, 'metadata' => '{"to":"closed"}', 'created_at' => now(), 'updated_at' => now()]);
    }
    $props = ($this->report)($this->manager);
    expect($props['records']['total'])->toBe(0)->and($props['totals']['customers'])->toBe(0);
    expect(($this->report)($this->manager, '?agent='.$outsider->id)['records']['total'])->toBe(0);
    expect($this->get('/reports/work.csv')->getContent())->not->toContain('Hidden Customer');
});

it('does not count imports as agent work and keeps records of deleted customers', function () {
    $this->actingAs($this->manager);
    $imported = app(TenantContext::class)->within($this->org, $this->branch, function () {
        setPermissionsTeamId($this->org);
        try {
            return app(CustomerService::class)->save(null, [...$this->payload, 'display_name' => 'Imported Customer'], $this->manager->id, 'import');
        } finally {
            setPermissionsTeamId(null);
        }
    });
    expect(($this->report)($this->manager)['records']['total'])->toBe(0);
    ($this->outcome)($this->agent, $imported->id, 'interested');
    $this->actingAs($this->manager)->delete('/customers/'.$imported->id, ['version' => 2])->assertSessionHasNoErrors();
    $props = ($this->report)($this->agent);
    expect($props['records']['data'][0])->toMatchArray(['customer' => 'Deleted customer', 'deleted' => true, 'to' => 'Interested']);
});

it('recognises imports recorded before activity had a source', function () {
    $record = fn (string $action, string $at) => DB::table('audit_events')->insert(['id' => (string) Str::uuid(), 'organisation_id' => $this->org, 'branch_id' => $this->branch, 'actor_user_id' => $this->manager->id, 'action' => $action, 'entity_type' => 'customer', 'entity_id' => (string) Str::uuid(), 'metadata' => '{"fields":["display_name"]}', 'created_at' => $at, 'updated_at' => $at]);
    $record('customer.created', '2026-12-10 04:00:00'); // Added by hand.
    $record('customer.created', '2026-12-11 04:00:00'); // Imported.
    $record('customer_import.completed', '2026-12-11 04:00:02');
    $record('customer.updated', '2026-12-11 04:05:00'); // Edited by hand afterwards.
    $activities = array_column(($this->report)($this->manager)['records']['data'], 'activity');
    expect($activities)->toBe(['Customer updated', 'Customer added']);
});

it('exports safe files and records each download', function () {
    ($this->add)('=Example formula');
    $csv = $this->get('/reports/work.csv')->assertOk()->assertHeader('Content-Type', 'text/csv; charset=UTF-8')->getContent();
    expect($csv)->toContain("'=Example formula")->toContain('2026-12-18 10:00')->not->toContain('900101101234');
    $pdf = $this->get('/reports/work.pdf')->assertOk()->assertHeader('Content-Type', 'application/pdf');
    expect($pdf->getContent())->toStartWith('%PDF');
    expect($pdf->headers->get('Content-Disposition'))->toContain('skybound-work-2026-12-01-to-2026-12-18.pdf');
    expect(DB::table('audit_events')->where('action', 'report.exported')->count())->toBe(2);
});

it('blocks every report when the plan does not include reports', function () {
    $snapshot = json_decode(DB::table('subscriptions')->where('organisation_id', $this->org)->value('snapshot'), true);
    $snapshot['features']['reports'] = false;
    DB::table('subscriptions')->where('organisation_id', $this->org)->update(['snapshot' => json_encode($snapshot)]);
    $this->actingAs($this->manager);
    foreach (['', '/work.csv', '/performance.csv', '/work.pdf'] as $path) {
        $this->get('/reports'.$path)->assertForbidden();
    }
});

it('gives existing agent roles access to their own report', function () {
    $migration = require database_path('migrations/2026_12_18_000001_allow_agents_to_view_own_reports.php');
    $migration->down();
    $this->actingAs($this->agent->fresh())->get('/reports')->assertForbidden();
    $migration->up();
    $this->actingAs($this->agent->fresh())->get('/reports')->assertOk();
});
