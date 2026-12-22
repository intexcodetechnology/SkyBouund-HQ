<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        // A note from an Admin to one of their agents about work that was missed, such as an
        // untouched calling list or an outdated product. Customer follow-ups stay in tasks.
        Schema::create('agent_reminders', function (Blueprint $table) {
            $table->uuid('id')->primary();
            $table->foreignUuid('organisation_id')->constrained()->restrictOnDelete();
            $table->uuid('branch_id');
            $table->foreignId('agent_user_id')->constrained('users')->restrictOnDelete();
            $table->foreignId('created_by')->constrained('users')->restrictOnDelete();
            $table->string('topic', 30);
            $table->string('message', 500);
            $table->date('due_on')->nullable();
            $table->string('status', 20)->default('open');
            $table->timestampTz('completed_at')->nullable();
            $table->timestampsTz();
            $table->foreign(['organisation_id', 'branch_id'])->references(['organisation_id', 'id'])->on('branches')->restrictOnDelete();
            $table->index(['organisation_id', 'branch_id', 'agent_user_id', 'status'], 'agent_reminder_scope');
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('agent_reminders');
    }
};
