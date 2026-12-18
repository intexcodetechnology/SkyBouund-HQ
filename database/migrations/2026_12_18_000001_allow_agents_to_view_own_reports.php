<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Support\Facades\DB;
use Spatie\Permission\PermissionRegistrar;

return new class extends Migration
{
    public function up(): void
    {
        // New installations have no permissions yet: WorkspacePermissionSeeder grants it there.
        $permission = DB::table('permissions')->where('name', 'reports.view')->where('guard_name', 'web')->value('id');
        if ($permission) {
            foreach ($this->agentRoles() as $role) {
                DB::table('role_has_permissions')->insertOrIgnore(['permission_id' => $permission, 'role_id' => $role]);
            }
        }
        app(PermissionRegistrar::class)->forgetCachedPermissions();
    }

    public function down(): void
    {
        DB::table('role_has_permissions')->whereIn('role_id', $this->agentRoles())
            ->whereIn('permission_id', DB::table('permissions')->where('name', 'reports.view')->pluck('id'))->delete();
        app(PermissionRegistrar::class)->forgetCachedPermissions();
    }

    /** @return array<int, int> */
    private function agentRoles(): array
    {
        return DB::table('roles')->whereNotNull('organisation_id')->whereIn('name', ['agent', 'Agent'])->pluck('id')->all();
    }
};
