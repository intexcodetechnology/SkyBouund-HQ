<?php

use App\Models\User;
use App\Services\UserCodeGenerator;
use Illuminate\Foundation\Testing\DatabaseMigrations;
use Illuminate\Support\Carbon;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;
use Symfony\Component\Process\Process;

uses(DatabaseMigrations::class);

it('numbers each role independently and ignores user-supplied IDs', function () {
    $this->travelTo(Carbon::parse('2026-06-01 12:00', 'UTC'));
    $super = User::factory()->create(['platform_role' => 'super_admin']);
    $admins = User::factory()->count(2)->create();
    $agents = User::factory()->count(2)->sequence(['agent_code' => 'TEST-1'], ['agent_code' => 'TEST-2'])->create();
    $mass = User::create(['name' => 'TEST', 'email' => 'mass@example.test', 'password' => 'x', 'user_code' => 'SA-26-9999']);

    expect($super->user_code)->toBe('SA-26-0001');
    expect($admins->pluck('user_code')->all())->toBe(['AD-26-0001', 'AD-26-0002']);
    expect($agents->pluck('user_code')->all())->toBe(['AG-26-0001', 'AG-26-0002']);
    expect($mass->user_code)->toBe('AD-26-0003');
    expect(app(UserCodeGenerator::class)->next('super_admin'))->toBe('SA-26-0002');
});

it('never reuses the ID of a deleted user', function () {
    $this->travelTo(Carbon::parse('2026-06-01 12:00', 'UTC'));
    User::factory()->create()->delete();
    expect(User::factory()->create()->user_code)->toBe('AD-26-0002');
});

it('restarts every role at 0001 when the Malaysian year changes', function () {
    $next = fn () => array_map(fn ($role) => app(UserCodeGenerator::class)->next($role), ['super_admin', 'admin', 'agent']);
    $this->travelTo(Carbon::parse('2026-12-31 23:59:59', 'Asia/Kuala_Lumpur'));
    expect($next())->toBe(['SA-26-0001', 'AD-26-0001', 'AG-26-0001']);
    expect($next())->toBe(['SA-26-0002', 'AD-26-0002', 'AG-26-0002']);
    $this->travelTo(Carbon::parse('2027-01-01 00:00:00', 'Asia/Kuala_Lumpur'));
    expect($next())->toBe(['SA-27-0001', 'AD-27-0001', 'AG-27-0001']);
});

it('issues unique gapless IDs to simultaneous processes', function () {
    $processes = [];
    foreach (range(1, 6) as $worker) {
        // The Super Admin slot is unique by design, so its counter is exercised without creating accounts.
        $code = "foreach (range(1, 5) as \$i) { App\\Models\\User::factory()->create(['email' => 'admin-{$worker}-'.\$i.'@example.test']); App\\Models\\User::factory()->create(['email' => 'agent-{$worker}-'.\$i.'@example.test', 'agent_code' => 'T-{$worker}-'.\$i]); echo app(App\\Services\\UserCodeGenerator::class)->next('super_admin').PHP_EOL; }";
        $processes[] = $process = new Process([PHP_BINARY, 'artisan', 'tinker', '--execute='.$code], base_path(), timeout: 120);
        $process->start();
    }
    $super = [];
    foreach ($processes as $process) {
        $process->wait();
        expect($process->isSuccessful())->toBeTrue($process->getErrorOutput().$process->getOutput());
        preg_match_all('/SA-\d\d-\d{4}/', $process->getOutput(), $matches);
        $super = [...$super, ...$matches[0]];
    }
    sort($super);
    $year = now('Asia/Kuala_Lumpur')->format('y');
    $expected = fn (string $prefix) => array_map(fn ($n) => sprintf('%s-%s-%04d', $prefix, $year, $n), range(1, 30));
    expect($super)->toBe($expected('SA'));
    foreach (['AD', 'AG'] as $prefix) {
        expect(User::where('user_code', 'like', $prefix.'-%')->orderBy('user_code')->pluck('user_code')->all())->toBe($expected($prefix));
    }
});

it('issues a matching ID when a role is explicitly changed', function () {
    $year = now('Asia/Kuala_Lumpur')->format('y');
    $user = User::factory()->create();
    $id = $user->id;
    $this->artisan('billing:platform-admin', ['email' => $user->email])->assertSuccessful();
    expect($user->fresh()->user_code)->toBe("SA-{$year}-0001");
    $this->artisan('billing:platform-admin', ['email' => $user->email])->assertSuccessful();
    expect($user->fresh()->user_code)->toBe("SA-{$year}-0001");
    expect($user->fresh()->id)->toBe($id);

    $member = User::factory()->create();
    $org = (string) Str::uuid();
    $branch = (string) Str::uuid();
    DB::table('organisations')->insert(['id' => $org, 'name' => 'TEST']);
    DB::table('branches')->insert(['id' => $branch, 'organisation_id' => $org, 'name' => 'HQ']);
    DB::table('branch_memberships')->insert(['organisation_id' => $org, 'branch_id' => $branch, 'user_id' => $member->id, 'active' => true]);
    $this->artisan('skybound:grant-role', ['email' => $member->email, 'organisation' => $org, 'role' => 'Agent'])->assertSuccessful();
    expect($member->fresh()->user_code)->toBe("AG-{$year}-0001");
});

it('gives existing accounts an ID without changing their keys or agent codes', function () {
    $migration = require database_path('migrations/2026_12_20_000001_add_role_based_user_codes.php');
    $migration->down();
    $row = fn (string $email, array $extra = []) => DB::table('users')->insertGetId(['name' => 'TEST', 'email' => $email, 'password' => 'x', 'created_at' => '2025-12-31 15:00:00', ...$extra]);
    $super = $row('s@example.test', ['platform_role' => 'super_admin']);
    $first = $row('a1@example.test');
    $agent = $row('g@example.test', ['agent_code' => 'AG-LEGACY']);
    // 17:00 UTC is already 2026 in Malaysia.
    $second = $row('a2@example.test', ['created_at' => '2025-12-31 17:00:00']);
    $migration->up();

    expect(DB::table('users')->orderBy('id')->pluck('user_code', 'id')->all())->toBe([$super => 'SA-25-0001', $first => 'AD-25-0001', $agent => 'AG-25-0001', $second => 'AD-26-0001']);
    expect(DB::table('users')->where('id', $agent)->value('agent_code'))->toBe('AG-LEGACY');
    $this->travelTo(Carbon::parse('2026-06-01', 'UTC'));
    expect(User::factory()->create()->user_code)->toBe('AD-26-0002');
});
