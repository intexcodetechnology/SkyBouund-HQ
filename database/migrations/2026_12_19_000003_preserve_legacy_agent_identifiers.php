<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Support\Facades\DB;

return new class extends Migration
{
    public function up(): void
    {
        DB::statement("UPDATE users u SET u.agent_code = CONCAT('AG-',u.id) WHERE u.agent_code IS NULL AND EXISTS (SELECT 1 FROM model_has_roles m JOIN roles r ON r.id=m.role_id WHERE m.model_id=u.id AND m.model_type = 'App\\\\Models\\\\User' AND r.name IN ('agent','Agent'))");
    }

    public function down(): void
    { /* Stable identifiers remain on existing accounts. */
    }
};
