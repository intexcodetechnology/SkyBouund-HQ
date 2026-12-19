<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    /**
     * Extra paid seats that belong to one Admin, for that Admin's agents only.
     * organisations.extra_user_seats stays the total; any part not held by an Admin is shared.
     */
    public function up(): void
    {
        Schema::table('organisation_members', function (Blueprint $table) {
            $table->unsignedInteger('extra_user_seats')->default(0)->after('is_admin');
        });
    }

    public function down(): void
    {
        Schema::table('organisation_members', fn (Blueprint $table) => $table->dropColumn('extra_user_seats'));
    }
};
