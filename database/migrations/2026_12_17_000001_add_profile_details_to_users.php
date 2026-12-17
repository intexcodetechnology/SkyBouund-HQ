<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::table('users', function (Blueprint $table) {
            $table->string('job_title', 100)->nullable();
            $table->string('department', 100)->nullable();
            $table->string('phone', 30)->nullable();
            $table->string('location', 150)->nullable();
            // An uploaded photo and a ready-made avatar are mutually exclusive.
            $table->string('avatar_path')->nullable();
            $table->string('avatar_preset', 40)->nullable();
            // The current email stays active until this address is confirmed.
            $table->string('pending_email')->nullable();
        });
    }

    public function down(): void
    {
        Schema::table('users', function (Blueprint $table) {
            $table->dropColumn(['job_title', 'department', 'phone', 'location', 'avatar_path', 'avatar_preset', 'pending_email']);
        });
    }
};
