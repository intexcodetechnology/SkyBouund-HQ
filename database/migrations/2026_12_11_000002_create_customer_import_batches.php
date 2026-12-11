<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('customer_import_batches', function (Blueprint $table) {
            $table->uuid('id')->primary();
            $table->foreignUuid('organisation_id')->constrained()->restrictOnDelete();
            $table->uuid('branch_id');
            $table->foreign(['organisation_id', 'branch_id'])->references(['organisation_id', 'id'])->on('branches')->restrictOnDelete();
            $table->foreignId('user_id');
            $table->foreign('user_id', 'customer_import_batches_owner_foreign')->references('id')->on('users')->cascadeOnDelete();
            $table->string('status', 20)->default('preview');
            $table->longText('payload')->nullable();
            $table->json('report')->nullable();
            $table->json('summary')->nullable();
            $table->timestamp('expires_at');
            $table->timestamps();
            $table->index(['organisation_id', 'branch_id', 'user_id']);
            $table->index('expires_at');
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('customer_import_batches');
    }
};
