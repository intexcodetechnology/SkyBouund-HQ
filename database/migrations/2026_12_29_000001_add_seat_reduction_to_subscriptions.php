<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    /** Extra seats the Admin gives up at the next renewal. They stay usable until the paid period ends. */
    public function up(): void
    {
        Schema::table('subscriptions', fn (Blueprint $t) => $t->unsignedInteger('seat_reduction')->default(0)->after('extra_monthly_amount'));
    }

    public function down(): void
    {
        Schema::table('subscriptions', fn (Blueprint $t) => $t->dropColumn('seat_reduction'));
    }
};
