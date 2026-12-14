<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        if (DB::table('users')->where('platform_role', 'super_admin')->count() > 1) {
            throw new RuntimeException('Designate one existing Super Admin before migrating; no accounts were deleted.');
        }
        Schema::table('users', function (Blueprint $t) {
            $t->unsignedTinyInteger('super_admin_slot')->nullable()->storedAs("CASE WHEN platform_role = 'super_admin' THEN 1 ELSE NULL END")->unique();
        });
        Schema::table('subscription_plans', function (Blueprint $t) {
            $t->unsignedTinyInteger('public_slot')->nullable()->unique();
            $t->text('terms')->nullable();
        });
        // Historical offers remain intact; choose automatically only when unambiguous.
        $plans = DB::table('subscription_plans')->where('active', true)->where(fn ($q) => $q->whereNotNull('monthly_amount')->orWhereNotNull('yearly_amount'))->pluck('id');
        if ($plans->count() === 1) {
            DB::table('subscription_plans')->where('id', $plans->first())->update(['public_slot' => 1]);
        }
        Schema::table('subscriptions', function (Blueprint $t) {
            $t->unsignedBigInteger('buyer_id')->nullable()->change();
            $t->string('payment_mode', 12)->default('live');
            $t->string('onboarding_token_hash', 64)->nullable();
            $t->timestamp('onboarding_expires_at')->nullable();
            $t->timestamp('checkout_expires_at')->nullable();
        });
        Schema::table('invoices', fn (Blueprint $t) => $t->uuid('organisation_id')->nullable()->change());
    }

    public function down(): void
    {
        // Paid pre-account records must be retained; do not make buyer/org non-null again.
        Schema::table('subscriptions', fn (Blueprint $t) => $t->dropColumn(['payment_mode', 'onboarding_token_hash', 'onboarding_expires_at', 'checkout_expires_at']));
        Schema::table('subscription_plans', fn (Blueprint $t) => $t->dropColumn(['public_slot', 'terms']));
        Schema::table('users', function (Blueprint $t) {
            $t->dropUnique(['super_admin_slot']);
            $t->dropColumn('super_admin_slot');
        });
    }
};
