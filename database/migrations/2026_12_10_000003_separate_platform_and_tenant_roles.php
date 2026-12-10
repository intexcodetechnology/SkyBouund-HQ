<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;
use Spatie\Permission\PermissionRegistrar;

return new class extends Migration
{
    public function up(): void
    {
        Schema::table('users', fn (Blueprint $table) => $table->string('platform_role', 32)->nullable()->index());
        // No user receives platform authority in a migration, even if an old flag is true.
        // Preserve legacy roles/assignments as compatibility records; add canonical tenant roles.
        foreach (DB::table('roles')->whereNotNull('organisation_id')->whereIn('name', ['System Admin', 'HQ Admin', 'Branch Manager', 'Agent'])->get() as $old) {
            $name = match ($old->name) {
                'System Admin', 'HQ Admin' => 'organization_admin',
                'Branch Manager' => 'branch_admin',
                'Agent' => 'agent',
                default => throw new LogicException('Unexpected legacy role during canonical role migration.'),
            };
            DB::table('roles')->insertOrIgnore(['organisation_id' => $old->organisation_id, 'name' => $name, 'guard_name' => $old->guard_name, 'created_at' => now(), 'updated_at' => now()]);
            $id = DB::table('roles')->where('organisation_id', $old->organisation_id)->where('name', $name)->where('guard_name', $old->guard_name)->value('id');
            foreach (DB::table('role_has_permissions')->where('role_id', $old->id)->get() as $permission) {
                DB::table('role_has_permissions')->insertOrIgnore(['role_id' => $id, 'permission_id' => $permission->permission_id]);
            }
            foreach (DB::table('model_has_roles')->where('role_id', $old->id)->get() as $assignment) {
                DB::table('model_has_roles')->insertOrIgnore(['role_id' => $id, 'model_type' => $assignment->model_type, 'model_id' => $assignment->model_id, 'organisation_id' => $assignment->organisation_id]);
            }
        }
        app(PermissionRegistrar::class)->forgetCachedPermissions();
    }

    public function down(): void
    {
        // Canonical tenant permissions are retained; no membership or role history is deleted.
        Schema::table('users', fn (Blueprint $table) => $table->dropColumn('platform_role'));
    }
};
