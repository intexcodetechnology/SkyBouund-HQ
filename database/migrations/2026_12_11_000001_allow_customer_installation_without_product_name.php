<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::table('customer_products', fn (Blueprint $table) => $table->string('legacy_product_name')->nullable()->change());
    }

    public function down(): void
    {
        // Preserve date-only installations when restoring the former NOT NULL column.
        DB::table('customer_products')->whereNull('legacy_product_name')->update(['legacy_product_name' => '']);
        Schema::table('customer_products', fn (Blueprint $table) => $table->string('legacy_product_name')->nullable(false)->change());
    }
};
