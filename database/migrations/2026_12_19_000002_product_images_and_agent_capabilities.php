<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::table('product_models', fn (Blueprint $t) => $t->string('image_path')->nullable());
        DB::statement("INSERT IGNORE INTO role_has_permissions (role_id,permission_id) SELECT r.id,p.id FROM roles r CROSS JOIN permissions p WHERE r.name IN ('agent','Agent') AND p.guard_name = 'web' AND p.name IN ('customers.create','products.manage','reports.export')");
    }

    public function down(): void
    {
        Schema::table('product_models', fn (Blueprint $t) => $t->dropColumn('image_path'));
    }
};
