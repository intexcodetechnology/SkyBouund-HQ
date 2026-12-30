<?php

namespace Database\Seeders\Concerns;

use App\Models\User;
use App\Services\UserCodeGenerator;
use Database\Seeders\DemoAccountSeeder;
use Illuminate\Support\Facades\DB;

/** Local login accounts with the shared password. Callers must refuse to run outside local/testing. */
trait ProvisionsDemoAccounts
{
    private const AGENT_PERMISSIONS = ['dashboard.view', 'customers.view', 'customers.create', 'customers.update', 'tasks.view', 'products.view', 'products.manage', 'reports.view'];

    /** A user under this Admin, in the Admin's first branch. */
    private function agent(User $admin, string $org, string $email, string $name): User
    {
        $db = DB::connection('billing');
        $user = User::on('billing')->where('email', $email)->lockForUpdate()->first() ?? User::on('billing')->make(['email' => $email]);
        $this->credentials($user, $name)->save();
        if (! $user->agent_code) {
            $code = app(UserCodeGenerator::class)->next('agent', 'billing');
            $user->forceFill(['user_code' => $code, 'agent_code' => $code])->save();
        }
        $db->table('organisation_members')->updateOrInsert(['organisation_id' => $org, 'user_id' => $user->id], ['is_admin' => false, 'active' => true, 'created_at' => now(), 'updated_at' => now()]);
        if (! $db->table('branch_memberships')->where('organisation_id', $org)->where('user_id', $user->id)->exists()) {
            $db->table('branch_memberships')->insert(['organisation_id' => $org, 'branch_id' => $this->branch($org), 'user_id' => $user->id, 'active' => true, 'manager_user_id' => $admin->id, 'created_at' => now(), 'updated_at' => now()]);
        }
        $this->assignRole($user, $org, 'agent', self::AGENT_PERMISSIONS);

        return $user;
    }

    /** Verified, active and signed in with the shared password, without a forced password change. */
    private function credentials(User $user, string $name): User
    {
        $user->forceFill(['name' => $name, 'password' => DemoAccountSeeder::PASSWORD, 'email_verified_at' => $user->email_verified_at ?? now(), 'account_status' => 'active', 'password_change_required' => false]);

        return $user;
    }

    private function branch(string $org): string
    {
        return DB::connection('billing')->table('branches')->where('organisation_id', $org)->orderBy('created_at')->value('id');
    }

    /** @param  list<string>  $permissions */
    private function assignRole(User $user, string $org, string $name, array $permissions): void
    {
        $db = DB::connection('billing');
        $role = $db->table('roles')->where('organisation_id', $org)->where('name', $name)->where('guard_name', 'web')->value('id')
            ?? $db->table('roles')->insertGetId(['organisation_id' => $org, 'name' => $name, 'guard_name' => 'web', 'created_at' => now(), 'updated_at' => now()]);
        foreach ($db->table('permissions')->where('guard_name', 'web')->whereIn('name', $permissions)->pluck('id') as $permission) {
            $db->table('role_has_permissions')->insertOrIgnore(['role_id' => $role, 'permission_id' => $permission]);
        }
        $db->table('model_has_roles')->insertOrIgnore(['organisation_id' => $org, 'role_id' => $role, 'model_type' => $user->getMorphClass(), 'model_id' => $user->id]);
    }
}
