<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::table('product_models', fn (Blueprint $table) => $table->unsignedSmallInteger('contract_months')->nullable());
    }

    public function down(): void
    {
        Schema::table('product_models', fn (Blueprint $table) => $table->dropColumn('contract_months'));
    }
};
