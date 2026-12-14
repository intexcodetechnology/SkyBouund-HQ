<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        // One official WhatsApp follow-up template per branch, edited by managers
        // and by a limited set of branch members they approve.
        Schema::create('whatsapp_templates', function (Blueprint $table) {
            $table->uuid('id')->primary();
            $table->foreignUuid('organisation_id')->constrained()->restrictOnDelete();
            $table->uuid('branch_id');
            $table->text('body');
            $table->unsignedTinyInteger('editor_limit')->default(2);
            $table->foreignId('updated_by')->nullable()->constrained('users')->nullOnDelete();
            $table->unsignedInteger('version')->default(1);
            $table->timestampsTz();
            $table->foreign(['organisation_id', 'branch_id'])->references(['organisation_id', 'id'])->on('branches')->restrictOnDelete();
            $table->unique(['organisation_id', 'branch_id'], 'whatsapp_template_branch');
            $table->unique(['organisation_id', 'branch_id', 'id'], 'whatsapp_template_scope');
        });
        Schema::create('whatsapp_template_editors', function (Blueprint $table) {
            $table->uuid('organisation_id');
            $table->uuid('branch_id');
            $table->uuid('template_id');
            $table->unsignedBigInteger('user_id');
            $table->primary(['template_id', 'user_id']);
            $table->foreign(['organisation_id', 'branch_id', 'template_id'], 'wa_editor_template_scope')->references(['organisation_id', 'branch_id', 'id'])->on('whatsapp_templates')->cascadeOnDelete();
            $table->foreign(['organisation_id', 'branch_id', 'user_id'], 'wa_editor_member_scope')->references(['organisation_id', 'branch_id', 'user_id'])->on('branch_memberships')->cascadeOnDelete();
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('whatsapp_template_editors');
        Schema::dropIfExists('whatsapp_templates');
    }
};
