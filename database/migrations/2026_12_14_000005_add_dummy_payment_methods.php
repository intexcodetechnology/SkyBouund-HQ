<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::table('payment_transactions', function (Blueprint $table) {
            $table->string('payment_method', 32)->nullable()->index();
            $table->string('bank_name', 40)->nullable();
            $table->string('simulation_scenario', 20)->nullable();
        });
        // Historical rows remain unchanged; their legacy dummy-bank label is preserved.
    }

    public function down(): void
    {
        Schema::table('payment_transactions', function (Blueprint $table) {
            $table->dropIndex(['payment_method']);
            $table->dropColumn(['payment_method', 'bank_name', 'simulation_scenario']);
        });
    }
};
