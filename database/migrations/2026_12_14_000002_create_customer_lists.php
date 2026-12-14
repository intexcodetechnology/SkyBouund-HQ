<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        // Each spreadsheet upload becomes its own customer list (a tab on the
        // Customer Database page). Customers without a list were added manually
        // or existed before lists were introduced.
        Schema::create('customer_lists', function (Blueprint $table) {
            $table->uuid('id')->primary();
            $table->foreignUuid('organisation_id')->constrained()->restrictOnDelete();
            $table->uuid('branch_id');
            $table->string('name', 150);
            $table->foreignId('created_by')->nullable()->constrained('users')->nullOnDelete();
            $table->timestamps();
            $table->foreign(['organisation_id', 'branch_id'])->references(['organisation_id', 'id'])->on('branches')->restrictOnDelete();
            $table->unique(['organisation_id', 'branch_id', 'id'], 'customer_list_scope');
        });
        Schema::table('customers', function (Blueprint $table) {
            $table->uuid('customer_list_id')->nullable()->after('branch_id');
            $table->foreign(['organisation_id', 'branch_id', 'customer_list_id'], 'customer_list_member_scope')->references(['organisation_id', 'branch_id', 'id'])->on('customer_lists')->restrictOnDelete();
        });
        Schema::table('customer_import_batches', function (Blueprint $table) {
            // The list the confirmed import wrote to; null until confirmation.
            $table->uuid('customer_list_id')->nullable()->after('user_id');
        });
    }

    public function down(): void
    {
        Schema::table('customer_import_batches', function (Blueprint $table) {
            $table->dropColumn('customer_list_id');
        });
        Schema::table('customers', function (Blueprint $table) {
            $table->dropForeign('customer_list_member_scope');
            $table->dropColumn('customer_list_id');
        });
        Schema::dropIfExists('customer_lists');
    }
};
