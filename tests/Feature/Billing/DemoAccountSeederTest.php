<?php

use App\Models\User;
use App\Services\Billing\BillingAccess;
use Database\Seeders\DemoAccountSeeder;
use Illuminate\Foundation\Testing\DatabaseMigrations;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Hash;

uses(DatabaseMigrations::class);

it('creates the shared Super Admin, Admin and Agent logins and is idempotent', function () {
    $this->seed(DemoAccountSeeder::class);
    $this->seed(DemoAccountSeeder::class);

    expect(User::count())->toBe(3);
    foreach ([DemoAccountSeeder::SUPER_ADMIN, DemoAccountSeeder::ADMIN, DemoAccountSeeder::AGENT] as $email) {
        $user = User::where('email', $email)->sole();
        expect(Hash::check(DemoAccountSeeder::PASSWORD, $user->password))->toBeTrue()
            ->and($user->hasVerifiedEmail())->toBeTrue()
            ->and($user->password_change_required)->toBeFalsy();
    }
    $super = User::where('email', DemoAccountSeeder::SUPER_ADMIN)->sole();
    $admin = User::where('email', DemoAccountSeeder::ADMIN)->sole();
    $agent = User::where('email', DemoAccountSeeder::AGENT)->sole();
    expect($super->isSuperAdmin())->toBeTrue()->and($super->user_code)->toStartWith('SA-')
        ->and($admin->isSuperAdmin())->toBeFalse()->and($admin->user_code)->toStartWith('AD-')
        ->and($agent->agent_code)->toStartWith('AG-');

    $org = DemoAccountSeeder::ORGANISATION;
    expect(DB::table('organisation_members')->where(['organisation_id' => $org, 'user_id' => $admin->id, 'is_admin' => true])->exists())->toBeTrue()
        ->and(DB::table('branch_memberships')->where(['organisation_id' => $org, 'user_id' => $agent->id, 'manager_user_id' => $admin->id])->count())->toBe(1)
        ->and(DB::table('subscriptions')->where('organisation_id', $org)->count())->toBe(1)
        ->and(app(BillingAccess::class)->current($org))->not->toBeNull();
});

it('renames the existing Super Admin instead of adding a second one', function () {
    $owner = User::factory()->create(['email' => 'admin@skybound.test']);
    $owner->forceFill(['platform_role' => 'super_admin', 'platform_admin' => true])->save();

    $this->seed(DemoAccountSeeder::class);

    expect(User::where('platform_role', 'super_admin')->count())->toBe(1)
        ->and($owner->fresh()->email)->toBe(DemoAccountSeeder::SUPER_ADMIN)
        ->and(User::where('email', DemoAccountSeeder::ADMIN)->sole()->isSuperAdmin())->toBeFalse();
});

it('never creates known-password accounts outside local or testing', function () {
    $this->app->instance('env', 'production');
    try {
        (new DemoAccountSeeder)->run();
        expect(User::count())->toBe(0);
    } finally {
        $this->app->instance('env', 'testing');
    }
});
