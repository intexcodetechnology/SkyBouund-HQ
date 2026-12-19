<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Carbon;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('user_code_sequences', function (Blueprint $t) {
            $t->char('prefix', 2);
            $t->unsignedSmallInteger('year');
            $t->unsignedInteger('last_number');
            $t->primary(['prefix', 'year']);
        });
        Schema::table('users', fn (Blueprint $t) => $t->string('user_code', 24)->nullable()->unique());

        // Existing accounts keep their primary key and agent_code; each receives a User ID in registration order.
        $numbers = [];
        $adminMembers = DB::table('organisation_members')->where('is_admin', true)->where('active', true)->pluck('user_id')->flip();
        $roles = DB::table('model_has_roles as m')->join('roles as r', 'r.id', '=', 'm.role_id')->where('m.model_type', 'App\\Models\\User')->get(['m.model_id', 'r.name'])->groupBy('model_id');
        DB::table('users')->select('id', 'platform_role', 'agent_code', 'created_at')->orderBy('id')->each(function ($user) use (&$numbers, $adminMembers, $roles) {
            $names = $roles->get($user->id, collect())->pluck('name');
            $prefix = match (true) {
                $user->platform_role === 'super_admin' => 'SA',
                $adminMembers->has($user->id), $names->intersect(['organization_admin', 'System Admin', 'HQ Admin', 'branch_admin', 'Branch Manager', 'manager'])->isNotEmpty() => 'AD',
                $user->agent_code !== null, $names->intersect(['agent', 'Agent'])->isNotEmpty() => 'AG',
                default => 'AD',
            };
            $year = ($user->created_at ? Carbon::parse($user->created_at, 'UTC') : Carbon::now())->setTimezone('Asia/Kuala_Lumpur')->year;
            $number = $numbers[$prefix][$year] = ($numbers[$prefix][$year] ?? 0) + 1;
            DB::table('users')->where('id', $user->id)->update(['user_code' => sprintf('%s-%02d-%04d', $prefix, $year % 100, $number)]);
        });
        foreach ($numbers as $prefix => $years) {
            foreach ($years as $year => $number) {
                DB::table('user_code_sequences')->insert(['prefix' => $prefix, 'year' => $year, 'last_number' => $number]);
            }
        }
    }

    public function down(): void
    {
        if (! app()->runningUnitTests()) {
            throw new RuntimeException('Forward-only migration: preserve issued User IDs and their running numbers.');
        }
        Schema::table('users', function (Blueprint $t) {
            $t->dropUnique(['user_code']);
            $t->dropColumn('user_code');
        });
        Schema::dropIfExists('user_code_sequences');
    }
};
