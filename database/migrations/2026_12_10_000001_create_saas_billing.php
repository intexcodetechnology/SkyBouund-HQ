<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::table('users', function (Blueprint $t) {
            $t->string('account_status', 32)->default('active')->index();
            $t->boolean('platform_admin')->default(false);
        });
        Schema::table('organisations', function (Blueprint $t) {
            $t->string('workspace_status', 32)->default('ready');
        });
        Schema::create('billing_settings', function (Blueprint $t) {
            $t->unsignedInteger('id')->primary();
            $t->json('configuration');
            $t->unsignedBigInteger('next_invoice_number')->default(1);
            $t->timestamps();
        });
        Schema::create('subscription_plans', function (Blueprint $t) {
            $t->uuid('id')->primary();
            $t->string('name', 120);
            $t->text('description')->nullable();
            $t->unsignedBigInteger('monthly_amount')->nullable();
            $t->unsignedBigInteger('yearly_amount')->nullable();
            $t->char('currency', 3)->default('MYR');
            $t->json('features');
            $t->json('limits');
            $t->boolean('active')->default(false)->index();
            $t->unsignedInteger('version')->default(1);
            $t->timestamps();
        });
        Schema::create('pending_organisation_registrations', function (Blueprint $t) {
            $t->uuid('id')->primary();
            $t->foreignId('user_id')->unique()->constrained()->restrictOnDelete();
            $t->foreignUuid('plan_id')->constrained('subscription_plans')->restrictOnDelete();
            $t->string('cycle', 10);
            $t->string('company_name');
            $t->string('phone', 32)->nullable();
            $t->json('legal_acceptance');
            $t->foreignUuid('organisation_id')->nullable()->constrained()->restrictOnDelete();
            $t->timestamps();
        });
        Schema::create('organisation_members', function (Blueprint $t) {
            $t->id();
            $t->foreignUuid('organisation_id')->constrained()->restrictOnDelete();
            $t->foreignId('user_id')->constrained()->restrictOnDelete();
            $t->boolean('is_admin')->default(false);
            $t->boolean('active')->default(true);
            $t->unique(['organisation_id', 'user_id']);
            $t->timestamps();
        });
        Schema::create('subscriptions', function (Blueprint $t) {
            $t->uuid('id')->primary();
            $t->foreignId('buyer_id')->constrained('users')->restrictOnDelete();
            $t->foreignUuid('registration_id')->nullable()->constrained('pending_organisation_registrations')->restrictOnDelete();
            $t->foreignUuid('organisation_id')->nullable()->constrained()->restrictOnDelete();
            $t->foreignUuid('plan_id')->constrained('subscription_plans')->restrictOnDelete();
            $t->string('cycle', 10);
            $t->string('status', 32)->default('pending_payment');
            $t->json('snapshot');
            $t->json('billing_details');
            $t->timestamp('activated_at')->nullable();
            $t->timestamp('period_start')->nullable();
            $t->timestamp('period_end')->nullable();
            $t->boolean('cancel_at_period_end')->default(false);
            $t->timestamps();
            $t->index(['organisation_id', 'status', 'period_end']);
        });
        Schema::create('payment_transactions', function (Blueprint $t) {
            $t->uuid('id')->primary();
            $t->foreignUuid('subscription_id')->constrained()->restrictOnDelete();
            $t->string('provider', 40)->default('manual');
            $t->string('status', 20)->default('pending');
            $t->unsignedBigInteger('amount');
            $t->char('currency', 3);
            $t->string('submitted_reference', 180);
            $t->string('verified_reference', 180)->nullable()->unique();
            $t->foreignId('reviewer_id')->nullable()->constrained('users')->restrictOnDelete();
            $t->text('review_note')->nullable();
            $t->timestamp('verified_at')->nullable();
            $t->timestamps();
            $t->index(['status', 'created_at']);
        });
        Schema::create('invoices', function (Blueprint $t) {
            $t->uuid('id')->primary();
            $t->string('number', 80)->unique();
            $t->foreignUuid('organisation_id')->constrained()->restrictOnDelete();
            $t->foreignUuid('subscription_id')->unique()->constrained()->restrictOnDelete();
            $t->foreignUuid('payment_id')->unique()->constrained('payment_transactions')->restrictOnDelete();
            $t->json('document');
            $t->timestamp('issued_at');
            $t->timestamps();
        });
        Schema::create('workspace_settings', function (Blueprint $t) {
            $t->foreignUuid('organisation_id')->primary()->constrained()->restrictOnDelete();
            $t->json('settings');
            $t->timestamps();
        });
        Schema::create('billing_audit_logs', function (Blueprint $t) {
            $t->bigIncrements('id');
            $t->foreignId('actor_id')->nullable()->constrained('users')->restrictOnDelete();
            $t->uuid('organisation_id')->nullable()->index();
            $t->string('action', 100);
            $t->string('entity_id', 100)->nullable();
            $t->json('metadata');
            $t->timestamp('created_at');
        });
        Schema::create('billing_email_outbox', function (Blueprint $t) {
            $t->bigIncrements('id');
            $t->string('event_key')->unique();
            $t->string('recipient');
            $t->string('subject');
            $t->json('payload');
            $t->string('status', 20)->default('pending')->index();
            $t->timestamp('sent_at')->nullable();
            $t->unsignedInteger('attempts')->default(0);
            $t->timestamps();
        });
    }

    public function down(): void
    {
        foreach (['billing_email_outbox', 'billing_audit_logs', 'workspace_settings', 'invoices', 'payment_transactions', 'subscriptions', 'organisation_members', 'pending_organisation_registrations', 'subscription_plans', 'billing_settings'] as $table) {
            Schema::dropIfExists($table);
        }
        Schema::table('organisations', fn (Blueprint $t) => $t->dropColumn('workspace_status'));
        Schema::table('users', fn (Blueprint $t) => $t->dropColumn(['account_status', 'platform_admin']));
    }
};
