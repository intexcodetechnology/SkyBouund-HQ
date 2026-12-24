<?php

namespace Database\Seeders;

use App\Models\Billing\Plan;
use App\Models\Billing\Subscription;
use App\Models\User;
use App\Services\UserCodeGenerator;
use Illuminate\Database\Seeder;
use Illuminate\Support\Facades\DB;
use RuntimeException;

/**
 * Shared local login accounts, so every team member signs in with the same credentials.
 * Run explicitly: php artisan db:seed --class=DemoAccountSeeder. Never part of DatabaseSeeder.
 */
final class DemoAccountSeeder extends Seeder
{
    public const PASSWORD = 'Skybound@2026';

    public const SUPER_ADMIN = 'super.admin@skybound.test';

    public const ADMIN = 'admin@skybound.test';

    public const AGENT = 'agent@skybound.test';

    /** Used only when the Admin does not yet own a workspace. */
    public const ORGANISATION = '5eed0000-0000-4000-8000-000000000001';

    public const BRANCH = '5eed0000-0000-4000-8000-000000000002';

    private const AGENT_PERMISSIONS = ['dashboard.view', 'customers.view', 'customers.create', 'customers.update', 'tasks.view', 'products.view', 'products.manage', 'reports.view'];

    public function run(): void
    {
        // Known passwords are acceptable only on developer machines.
        if (! app()->environment('local', 'testing')) {
            $this->command?->warn('Skipping demo accounts outside local/testing.');

            return;
        }

        $this->call([WorkspacePermissionSeeder::class, SubscriptionPlanSeeder::class]);

        DB::connection('billing')->transaction(function () {
            $this->superAdmin();
            $admin = $this->admin();
            $org = $this->workspace($admin);
            $this->subscription($admin, $org);
            $this->agent($admin, $org);
        }, 3);

        $this->command?->info('Demo accounts ready ('.self::SUPER_ADMIN.', '.self::ADMIN.', '.self::AGENT.'), password '.self::PASSWORD.'.');
    }

    /** Only one Super Admin may exist, so an existing one is renamed rather than duplicated. */
    private function superAdmin(): void
    {
        $user = User::on('billing')->where('platform_role', 'super_admin')->lockForUpdate()->first();
        if ($user && $user->email !== self::SUPER_ADMIN && User::on('billing')->where('email', self::SUPER_ADMIN)->exists()) {
            throw new RuntimeException(self::SUPER_ADMIN.' belongs to a non-Super Admin account. No changes applied.');
        }
        $user ??= User::on('billing')->make(['email' => self::SUPER_ADMIN]);
        $this->credentials($user, 'Super Admin')->forceFill(['email' => self::SUPER_ADMIN, 'platform_role' => 'super_admin', 'platform_admin' => true])->save();
        if (! $user->user_code) {
            app(UserCodeGenerator::class)->syncRole($user, 'super_admin');
        }
    }

    private function admin(): User
    {
        $user = User::on('billing')->where('email', self::ADMIN)->lockForUpdate()->first() ?? User::on('billing')->make(['email' => self::ADMIN]);
        $this->credentials($user, 'Admin')->save();
        if (! $user->user_code) {
            app(UserCodeGenerator::class)->syncRole($user, 'admin');
        }

        return $user;
    }

    /** Reuses the workspace the Admin already administers; otherwise creates the demo workspace. */
    private function workspace(User $admin): string
    {
        $db = DB::connection('billing');
        $org = $db->table('organisation_members')->where('user_id', $admin->id)->where('is_admin', true)->where('active', true)->value('organisation_id');
        if ($org) {
            return $org;
        }
        $org = self::ORGANISATION;
        if (! $db->table('organisations')->where('id', $org)->exists()) {
            $db->table('organisations')->insert(['id' => $org, 'name' => 'SkyBound Demo Workspace', 'workspace_status' => 'ready', 'created_at' => now(), 'updated_at' => now()]);
            $db->table('branches')->insert(['id' => self::BRANCH, 'organisation_id' => $org, 'name' => 'Headquarters', 'created_at' => now(), 'updated_at' => now()]);
            $db->table('workspace_settings')->insert(['organisation_id' => $org, 'settings' => json_encode(['company_name' => 'SkyBound Demo Workspace']), 'created_at' => now(), 'updated_at' => now()]);
        }
        $db->table('organisation_members')->updateOrInsert(['organisation_id' => $org, 'user_id' => $admin->id], ['is_admin' => true, 'active' => true, 'created_at' => now(), 'updated_at' => now()]);
        $db->table('branch_memberships')->updateOrInsert(['organisation_id' => $org, 'branch_id' => $this->branch($org), 'user_id' => $admin->id], ['active' => true, 'created_at' => now(), 'updated_at' => now()]);
        $this->assignRole($admin, $org, 'organization_admin', $db->table('permissions')->where('guard_name', 'web')->pluck('name')->all());

        return $org;
    }

    /** Internal test entitlement: no payment, invoice or public offer is involved. */
    private function subscription(User $admin, string $org): void
    {
        $plan = Plan::findOrFail(SubscriptionPlanSeeder::PACKAGES[5]);
        // The demo Admin is on the real 5 Users package and sees its price (RM 600 / month), but is never charged.
        $snapshot = ['name' => $plan->name, 'currency' => 'MYR', 'subtotal' => (int) $plan->monthly_amount, 'tax' => 0, 'total' => (int) $plan->monthly_amount, 'features' => $plan->features, 'limits' => $plan->limits, 'payment_instructions' => 'Internal development entitlement. No payment is due.'];
        $active = Subscription::where('organisation_id', $org)->where('purchase_type', 'subscription')->where('status', 'active')->where('period_end', '>', now())->first();
        if ($active) {
            // Older demo data used the hidden "INTERNAL TEST" plan; move it to the 5 Users package.
            if ($active->entitlement_source === 'internal_test' && $active->plan_id !== $plan->id) {
                $active->update(['plan_id' => $plan->id, 'snapshot' => $snapshot]);
            }

            return;
        }
        Subscription::create([
            'buyer_id' => $admin->id, 'organisation_id' => $org, 'plan_id' => $plan->id, 'cycle' => 'monthly', 'status' => 'active', 'entitlement_source' => 'internal_test',
            'period_start' => now(), 'period_end' => now()->addYear(), 'activated_at' => now(),
            'snapshot' => $snapshot,
            'billing_details' => ['company' => 'SkyBound Demo Workspace', 'email' => self::ADMIN, 'address' => '', 'registration_number' => ''],
        ]);
    }

    private function agent(User $admin, string $org): void
    {
        $db = DB::connection('billing');
        $user = User::on('billing')->where('email', self::AGENT)->lockForUpdate()->first() ?? User::on('billing')->make(['email' => self::AGENT]);
        $this->credentials($user, 'Agent')->save();
        if (! $user->agent_code) {
            $code = app(UserCodeGenerator::class)->next('agent', 'billing');
            $user->forceFill(['user_code' => $code, 'agent_code' => $code])->save();
        }
        $db->table('organisation_members')->updateOrInsert(['organisation_id' => $org, 'user_id' => $user->id], ['is_admin' => false, 'active' => true, 'created_at' => now(), 'updated_at' => now()]);
        if (! $db->table('branch_memberships')->where('organisation_id', $org)->where('user_id', $user->id)->exists()) {
            $db->table('branch_memberships')->insert(['organisation_id' => $org, 'branch_id' => $this->branch($org), 'user_id' => $user->id, 'active' => true, 'manager_user_id' => $admin->id, 'created_at' => now(), 'updated_at' => now()]);
        }
        $this->assignRole($user, $org, 'agent', self::AGENT_PERMISSIONS);
    }

    /** Verified, active and signed in with the shared password, without a forced password change. */
    private function credentials(User $user, string $name): User
    {
        $user->forceFill(['name' => $name, 'password' => self::PASSWORD, 'email_verified_at' => $user->email_verified_at ?? now(), 'account_status' => 'active', 'password_change_required' => false]);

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
