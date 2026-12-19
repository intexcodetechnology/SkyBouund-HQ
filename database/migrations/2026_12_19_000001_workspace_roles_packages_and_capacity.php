<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::table('users', function (Blueprint $t) {
            $t->boolean('password_change_required')->default(false);
            $t->string('agent_code', 48)->nullable()->unique();
        });
        Schema::table('customers', fn (Blueprint $t) => $t->foreignId('assigned_user_id')->nullable()->constrained('users')->restrictOnDelete());
        DB::statement("UPDATE customers c JOIN (SELECT organisation_id, branch_id, entity_id, MIN(actor_user_id) AS actor FROM audit_events WHERE action = 'customer.created' AND entity_type = 'customer' GROUP BY organisation_id, branch_id, entity_id HAVING COUNT(DISTINCT actor_user_id) = 1) e ON e.organisation_id = c.organisation_id AND e.branch_id = c.branch_id AND e.entity_id = c.id JOIN users u ON u.id = e.actor SET c.assigned_user_id = u.id WHERE c.assigned_user_id IS NULL");
        Schema::create('workspace_groups', function (Blueprint $t) {
            $t->uuid('id')->primary();
            $t->foreignUuid('organisation_id')->constrained()->restrictOnDelete();
            $t->foreignUuid('branch_id')->constrained()->restrictOnDelete();
            $t->string('name');
            $t->timestamps();
            $t->unique(['organisation_id', 'branch_id', 'name']);
        });
        Schema::table('branch_memberships', function (Blueprint $t) {
            $t->foreignUuid('group_id')->nullable()->constrained('workspace_groups')->restrictOnDelete();
            $t->foreignId('manager_user_id')->nullable()->constrained('users')->restrictOnDelete();
        });
        Schema::table('subscriptions', function (Blueprint $t) {
            $t->string('purchase_type', 24)->default('subscription');
            $t->foreignUuid('parent_subscription_id')->nullable()->constrained('subscriptions')->restrictOnDelete();
            $t->unsignedInteger('extra_user_slots')->default(0);
            $t->unsignedBigInteger('extra_monthly_amount')->default(0);
        });
    }

    public function down(): void
    {
        if (! app()->runningUnitTests()) {
            throw new RuntimeException('Forward-only migration: preserve customer assignments and purchased entitlements.');
        }
        Schema::table('subscriptions', function (Blueprint $t) {
            $t->dropConstrainedForeignId('parent_subscription_id');
            $t->dropColumn(['purchase_type', 'extra_user_slots', 'extra_monthly_amount']);
        });
        Schema::table('branch_memberships', function (Blueprint $t) {
            $t->dropConstrainedForeignId('group_id');
            $t->dropConstrainedForeignId('manager_user_id');
        });
        Schema::dropIfExists('workspace_groups');
        Schema::table('customers', fn (Blueprint $t) => $t->dropConstrainedForeignId('assigned_user_id'));
        Schema::table('users', fn (Blueprint $t) => $t->dropColumn(['password_change_required', 'agent_code']));
    }
};
