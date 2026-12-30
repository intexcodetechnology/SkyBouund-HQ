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
    // Customers belong to whoever adds them; agents can only work their own.
    $this->add = function (string $name = 'Example Customer', ?User $by = null): string {
        $this->actingAs($by ?? $this->manager)->post('/customers', [...$this->payload, 'display_name' => $name])->assertSessionHasNoErrors();

        return DB::table('customers')->where('display_name', $name)->value('id');
    };
    $this->outcome = function (User $user, string $customer, string $status) {
        $version = DB::table('customers')->where('id', $customer)->value('version');
        // A redirect means it saved: a customer the user may not see answers 404, which has no session errors.
        $this->actingAs($user)->patch("/customers/$customer/outcome", ['action_status' => $status, 'version' => $version])->assertRedirect()->assertSessionHasNoErrors();
        $this->travel(1)->minutes();
    };
    $this->report = fn (User $user, string $query = '') => $this->actingAs($user)->get('/reports'.$query)->assertOk()->inertiaProps();
    $this->row = fn (array $props, User $user) => collect($props['performance'])->firstWhere('id', $user->id);
});

it('counts each customer once under the last result the user set', function () {
    $customer = ($this->add)('Example Customer', $this->agent);
    ($this->outcome)($this->agent, $customer, 'interested');
    ($this->outcome)($this->agent, $customer, 'closed');
    $props = ($this->report)($this->agent);
    expect($props['performance'])->toHaveCount(1);
    $agent = ($this->row)($props, $this->agent);
    expect($agent['customers'])->toBe(1)->and($agent['results']['closed'])->toBe(1)->and($agent['results']['interested'])->toBe(0);
    // Added, then two status changes.
    expect($props['totals']['customers'])->toBe(1)->and($props['records']['total'])->toBe(3);
    expect($props['records']['data'][0])->toMatchArray(['customer' => 'Example Customer', 'from' => 'Interested', 'to' => 'Closed']);
    ($this->add)('Manager Customer');
    $manager = ($this->report)($this->manager);
    expect(($this->row)($manager, $this->manager)['results']['new'])->toBe(1)->and(($this->row)($manager, $this->agent)['results']['closed'])->toBe(1);
    expect($manager['records']['total'])->toBe(4);
});

it('records the status chosen in the full customer form, only when it changes', function () {
    $customer = ($this->add)('Example Customer', $this->agent);
    // Audit times are whole seconds; a later minute keeps "Added (New)" from tying with the change.
    $this->travel(1)->minutes();
    $this->actingAs($this->agent)->patch('/customers/'.$customer, [...$this->payload, 'ic' => '', 'action_status' => 'follow_up', 'remind_in_months' => 1, 'version' => 1])->assertRedirect()->assertSessionHasNoErrors();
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

it('shows agents only their own work, and admins the whole branch or one agent', function () {
    ($this->add)('Manager Only');
    $own = ($this->add)('Agent Customer', $this->agent);
    ($this->outcome)($this->agent, $own, 'interested');
    $customers = fn (array $props) => array_column($props['records']['data'], 'customer');

    // An agent's address can name anyone: the report stays theirs.
    foreach (['', '?agent='.$this->manager->id] as $query) {
        $props = ($this->report)($this->agent, $query);
        expect($props)->not->toHaveKeys(['managesTeam', 'agents', 'customers'])->and($props['isAdmin'])->toBeFalse()->and($props['agentOptions'])->toBe([]);
        expect(array_column($props['performance'], 'id'))->toBe([$this->agent->id]);
        expect($customers($props))->toContain('Agent Customer')->not->toContain('Manager Only');
    }
    expect($this->get('/reports/work.csv?agent='.$this->manager->id)->assertOk()->getContent())->toContain('Agent Customer')->not->toContain('Manager Only')->not->toContain('60123456789');
    expect($this->get('/reports/performance.csv')->assertOk()->getContent())->toContain('Agent One')->not->toContain('Manager');
    $this->get('/reports/work.pdf')->assertOk();

    // An Admin sees everyone, or narrows the report to one agent.
    $all = ($this->report)($this->manager);
    expect($all['isAdmin'])->toBeTrue()->and(array_column($all['performance'], 'id'))->toEqualCanonicalizing([$this->manager->id, $this->agent->id]);
    expect($customers($all))->toContain('Agent Customer')->toContain('Manager Only');
    $one = ($this->report)($this->manager, '?agent='.$this->agent->id);
    expect(array_column($one['performance'], 'id'))->toBe([$this->agent->id])->and($customers($one))->not->toContain('Manager Only');
    expect($this->get('/reports/work.csv?agent='.$this->agent->id)->assertOk()->getContent())->toContain('Agent Customer')->not->toContain('Manager Only');
    expect($this->get('/reports/performance.csv')->assertOk()->getContent())->toContain('Agent One')->toContain('Manager');
    $this->get('/reports/work.pdf')->assertOk();

    // Team reports name the agent on every record; a single agent's report does not need to.
    $heading = fn (string $query) => strtok(ltrim($this->get('/reports/work.csv'.$query)->assertOk()->getContent(), "\xEF\xBB\xBF"), "\n");
    expect($heading(''))->toBe('Date,Agent,Customer,Activity,"Previous status","New status"');
    expect($this->get('/reports/work.csv')->getContent())->toContain('"Agent One","Agent Customer"');
    expect($heading('?agent='.$this->agent->id))->toBe('Date,Customer,Activity,"Previous status","New status"');
    expect($all['team'])->toBeTrue()->and($one['team'])->toBeFalse()->and($all['records']['data'][0])->toHaveKey('agent');
    $this->actingAs($this->agent);
    expect($heading(''))->toBe('Date,Customer,Activity,"Previous status","New status"');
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
    // A member of another branch cannot be chosen at all.
    $this->actingAs($this->manager)->get('/reports?agent='.$outsider->id)->assertNotFound();
    expect($this->get('/reports/work.csv')->getContent())->not->toContain('Hidden Customer');
});

it('does not count imports as agent work and keeps records of deleted customers', function () {
    $this->actingAs($this->manager);
    $imported = app(TenantContext::class)->within($this->org, $this->branch, function () {
        setPermissionsTeamId($this->org);
        try {
            // Imported for the agent, so the customer is theirs to work.
            return app(CustomerService::class)->save(null, [...$this->payload, 'display_name' => 'Imported Customer'], $this->agent->id, 'import');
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

it('reports contact and conversion rates, the trend, the previous period and overdue follow-ups', function () {
    [$won, $missed, $later] = array_map(fn ($name) => ($this->add)($name), ['Won Customer', 'Missed Customer', 'Later Customer']);
    ($this->outcome)($this->manager, $won, 'interested');
    ($this->outcome)($this->manager, $won, 'closed');
    ($this->outcome)($this->manager, $missed, 'no_answer');
    ($this->outcome)($this->manager, $later, 'callback');
    $task = fn (string $customer, string $due, string $title, ?User $for = null) => DB::table('tasks')->insert(['id' => (string) Str::uuid(), 'organisation_id' => $this->org, 'branch_id' => $this->branch,
        'lead_id' => DB::table('leads')->where('customer_id', $customer)->value('id'), 'assigned_user_id' => ($for ?? $this->manager)->id, 'title' => $title, 'status' => 'open', 'due_on' => $due, 'created_at' => now(), 'updated_at' => now()]);
    $task($missed, '2026-12-15', 'Call again');
    $task($later, '2026-12-18', 'Call back today');

    $props = ($this->report)($this->manager);
    expect($props['summary'])->toEqual(['worked' => 3, 'contacted' => 2, 'positive' => 1, 'closed' => 1, 'contact_rate' => 66.7, 'conversion_rate' => 50.0]);
    expect($props['totals'])->toMatchArray(['overdue' => 1, 'due_today' => 1]);
    // Overdue follow-ups are listed for agents, not on the Admin's report.
    expect($props)->not->toHaveKey('overdue');
    $task($missed, '2026-12-15', 'Call again', $this->agent);
    $own = ($this->report)($this->agent);
    expect($own['overdue'])->toHaveCount(1)->and($own['overdue'][0])->toMatchArray(['customer' => 'Missed Customer', 'title' => 'Call again', 'due_on' => '2026-12-15', 'days' => 3]);
    expect($props['previous'])->toMatchArray(['period' => ['from' => '2026-11-13', 'to' => '2026-11-30'], 'worked' => 0, 'contact_rate' => null]);
    expect($props['trend']['unit'])->toBe('day')->and($props['trend']['points'])->toHaveCount(18);
    expect(end($props['trend']['points']))->toBe(['date' => '2026-12-18', 'worked' => 3, 'closed' => 1]);
    expect($props['trend']['points'][0])->toBe(['date' => '2026-12-01', 'worked' => 0, 'closed' => 0]);

    $months = ($this->report)($this->manager, '?from=2026-09-01&to=2026-12-18')['trend'];
    expect($months['unit'])->toBe('month')->and(array_column($months['points'], 'date'))->toBe(['2026-09-01', '2026-10-01', '2026-11-01', '2026-12-01']);
    expect(end($months['points'])['worked'])->toBe(3);
});

it('filters the report and its downloads to one group', function () {
    $second = ($this->member)('Agent Two', 'agent');
    $group = fn (string $org, string $branch, string $name) => tap((string) Str::uuid(), fn ($id) => DB::table('workspace_groups')->insert(['id' => $id, 'organisation_id' => $org, 'branch_id' => $branch, 'name' => $name]));
    $north = $group($this->org, $this->branch, 'North');
    $empty = $group($this->org, $this->branch, 'Empty');
    $sibling = $group($this->org, $this->sibling, 'Sibling');
    $foreign = $group($this->otherOrg, $this->foreign, 'Foreign');
    DB::table('branch_memberships')->where('user_id', $this->agent->id)->update(['group_id' => $north]);
    ($this->add)('North Customer', $this->agent);
    ($this->add)('Other Customer', $second);

    $all = ($this->report)($this->manager);
    expect($all['totals']['customers'])->toBe(2)->and(array_column($all['groupOptions'], 'name'))->toBe(['Empty', 'North']);
    $props = ($this->report)($this->manager, '?group='.$north);
    expect($props['filters']['group'])->toBe($north)->and(array_column($props['performance'], 'name'))->toBe(['Agent One'])
        ->and(array_column($props['agentOptions'], 'name'))->toBe(['Agent One'])
        ->and($props['totals']['customers'])->toBe(1)->and($props['records']['total'])->toBe(1)
        ->and(array_sum(array_column($props['trend']['points'], 'worked')))->toBe(1);
    $none = ($this->report)($this->manager, '?group='.$empty);
    expect($none['performance'])->toBe([])->and($none['records']['total'])->toBe(0);

    $csv = $this->get('/reports/work.csv?group='.$north)->assertOk()->getContent();
    expect($csv)->toContain('North Customer')->not->toContain('Other Customer');
    $this->get('/reports/work.pdf?group='.$north)->assertOk();

    // Groups of other branches and organisations cannot be read; agents keep to their own work.
    $this->get('/reports?group='.$sibling)->assertNotFound();
    $this->get('/reports?group='.$foreign)->assertNotFound();
    $own = ($this->report)($second, '?group='.$north);
    expect($own['records']['data'][0]['customer'])->toBe('Other Customer')->and($own['groupOptions'])->toBe([]);
});
