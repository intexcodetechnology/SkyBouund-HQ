<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    /**
     * public_slot becomes the catalogue display order: any number of listed plans, any user count.
     * archived_at retires a plan that has orders, keeping its history and foreign keys intact.
     */
    public function up(): void
    {
        Schema::table('subscription_plans', function (Blueprint $t) {
            $t->dropUnique(['public_slot']);
        });
        Schema::table('subscription_plans', function (Blueprint $t) {
            $t->unsignedSmallInteger('public_slot')->nullable()->change();
            $t->index('public_slot');
            $t->timestamp('archived_at')->nullable()->index();
        });
    }

    public function down(): void
    {
        // The old unique 1–3 slots cannot hold every listed plan: unlist the rest before restoring them.
        DB::table('subscription_plans')->whereNotNull('archived_at')->orWhere('public_slot', '>', 3)->update(['public_slot' => null]);
        foreach (DB::table('subscription_plans')->whereNotNull('public_slot')->orderBy('public_slot')->orderBy('name')->get(['id', 'public_slot'])->groupBy('public_slot') as $plans) {
            DB::table('subscription_plans')->whereIn('id', $plans->skip(1)->pluck('id'))->update(['public_slot' => null]);
        }
        Schema::table('subscription_plans', function (Blueprint $t) {
            $t->dropIndex(['public_slot']);
            $t->dropIndex(['archived_at']);
            $t->dropColumn('archived_at');
        });
        Schema::table('subscription_plans', function (Blueprint $t) {
            $t->unsignedTinyInteger('public_slot')->nullable()->change();
            $t->unique('public_slot');
        });
    }
};
