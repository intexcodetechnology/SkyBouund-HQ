<?php

use Illuminate\Contracts\Console\Kernel;
use Illuminate\Support\Facades\Artisan;
use Illuminate\Support\Facades\DB;

// Local-only additive setup for the shared task/dialer WhatsApp templates.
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
    $exit = Artisan::call('migrate', [
        '--path' => 'database/migrations/2026_12_14_000001_create_whatsapp_templates.php',
        '--force' => true,
    ]);
    if ($exit !== 0) {
        throw new RuntimeException('WhatsApp template migration failed.');
    }
    echo Artisan::output();
    DB::statement("GRANT SELECT, INSERT, UPDATE ON skybound.whatsapp_templates TO 'skybound_app'@'localhost'");
    DB::statement("GRANT SELECT, INSERT, DELETE ON skybound.whatsapp_template_editors TO 'skybound_app'@'localhost'");
} finally {
    config(['database.connections.mysql' => $runtime]);
    DB::purge('mysql');
}
foreach (['whatsapp_templates', 'whatsapp_template_editors'] as $table) {
    DB::select("SELECT 1 FROM {$table} LIMIT 0");
}
echo "WhatsApp template tables are accessible through the restricted runtime account.\n";
