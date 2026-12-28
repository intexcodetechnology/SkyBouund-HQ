<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    /**
     * Plans are listed cheapest first, so the display order is no longer needed. A plan without a
     * display order was off the catalogue (internal, dummy or replaced offers); it is archived and
     * unpublished so it stays hidden. Archiving keeps its subscriptions, history and renewals intact.
     */
    public function up(): void
    {
        DB::table('subscription_plans')->whereNull('public_slot')->whereNull('archived_at')
            ->update(['archived_at' => now(), 'published' => false]);
        Schema::table('subscription_plans', function (Blueprint $t) {
            $t->dropIndex(['public_slot']);
            $t->dropColumn('public_slot');
        });
    }

    public function down(): void
    {
        Schema::table('subscription_plans', function (Blueprint $t) {
            $t->unsignedSmallInteger('public_slot')->nullable()->index()->after('active');
        });
        // Number the catalogue plans in their price order. Plans archived by up() cannot be told apart and stay archived.
        $slot = 0;
        foreach (DB::table('subscription_plans')->whereNull('archived_at')
            ->orderByRaw('COALESCE(monthly_amount, yearly_amount / 12) IS NULL')->orderByRaw('COALESCE(monthly_amount, yearly_amount / 12)')
            ->orderBy('name')->orderBy('id')->pluck('id') as $id) {
            DB::table('subscription_plans')->where('id', $id)->update(['public_slot' => ++$slot]);
        }
    }
};
