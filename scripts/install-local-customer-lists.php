<?php

use Illuminate\Contracts\Console\Kernel;
use Illuminate\Support\Facades\Artisan;
use Illuminate\Support\Facades\DB;

// Local-only, additive customer-list migration. Does not seed or reset customer data.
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
$counts = [];
foreach (['customers', 'customer_import_batches'] as $table) {
    $counts[$table] = DB::table($table)->count();
}
$secret = json_decode(file_get_contents(base_path('.local/database-admin.json')), true, flags: JSON_THROW_ON_ERROR);
try {
    config(['database.connections.mysql.username' => 'root', 'database.connections.mysql.password' => $secret['password']]);
    DB::purge('mysql');
    $exit = Artisan::call('migrate', [
        '--path' => 'database/migrations/2026_12_14_000002_create_customer_lists.php',
        '--force' => true,
    ]);
    if ($exit !== 0) {
        throw new RuntimeException('Customer-list migration failed.');
    }
    echo Artisan::output();
    DB::statement("GRANT SELECT, INSERT, UPDATE, DELETE ON skybound.customer_lists TO 'skybound_app'@'localhost'");
} finally {
    config(['database.connections.mysql' => $runtime]);
    DB::purge('mysql');
}
DB::select('SELECT 1 FROM customer_lists LIMIT 0');
foreach ($counts as $table => $count) {
    DB::select("SELECT customer_list_id FROM {$table} LIMIT 0");
    if (DB::table($table)->count() !== $count) {
        throw new RuntimeException('Record count changed during migration; inspect concurrent application activity.');
    }
}
echo "Customer lists are accessible through the runtime account; existing customer and import record counts are unchanged.\n";
