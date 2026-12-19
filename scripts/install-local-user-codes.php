<?php

use Illuminate\Contracts\Console\Kernel;
use Illuminate\Support\Facades\Artisan;
use Illuminate\Support\Facades\DB;

// Local-only additive setup for role-based User IDs. Runs every pending migration; never resets data.
require __DIR__.'/../vendor/autoload.php';
$app = require __DIR__.'/../bootstrap/app.php';
$app->make(Kernel::class)->bootstrap();
if (! app()->environment('local') || config('database.connections.mysql.database') !== 'skybound') {
    throw new RuntimeException('This helper is for the existing local SkyBound database only.');
}
$runtime = config('database.connections.mysql');
if ($runtime['username'] !== 'skybound_app') {
    throw new RuntimeException('Expected the restricted SkyBound runtime account.');
}
$secret = json_decode(file_get_contents(base_path('.local/database-admin.json')), true, flags: JSON_THROW_ON_ERROR);
try {
    config(['database.connections.mysql.username' => 'root', 'database.connections.mysql.password' => $secret['password']]);
    DB::purge('mysql');
    $exit = Artisan::call('migrate', ['--force' => true]);
    echo Artisan::output();
    if ($exit !== 0) {
        throw new RuntimeException('User ID migration failed.');
    }
    foreach (['skybound_app', 'skybound_billing'] as $account) {
        DB::statement("GRANT SELECT, INSERT, UPDATE ON skybound.user_code_sequences TO '{$account}'@'localhost'");
    }
    // Agent Management grants documented in billing-runtime-role.sql for the 19 December migrations.
    DB::statement("GRANT UPDATE ON skybound.branch_memberships TO 'skybound_billing'@'localhost'");
    DB::statement("GRANT SELECT, INSERT, UPDATE ON skybound.workspace_groups TO 'skybound_billing'@'localhost'");
} finally {
    config(['database.connections.mysql' => $runtime]);
    DB::purge('mysql');
}
foreach (['mysql', 'billing'] as $connection) {
    DB::connection($connection)->select('SELECT 1 FROM user_code_sequences LIMIT 0');
}
echo "Role-based User IDs are ready; existing accounts keep their primary keys.\n";
