<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    /**
     * Only published plans appear on the public Plans page. Plans already listed stay published;
     * plans the Super Admin creates start as unpublished drafts until they press Publish.
     */
    public function up(): void
    {
        Schema::table('subscription_plans', function (Blueprint $t) {
            $t->boolean('published')->default(true)->after('active');
        });
    }

    public function down(): void
    {
        Schema::table('subscription_plans', fn (Blueprint $t) => $t->dropColumn('published'));
    }
};
