<?php

use Illuminate\Contracts\Console\Kernel;
use Illuminate\Support\Facades\Artisan;
use Illuminate\Support\Facades\DB;

// Local-only, additive migration and dedicated billing runtime grants. Never resets data.
require __DIR__.'/../vendor/autoload.php';
$app = require __DIR__.'/../bootstrap/app.php';
$app->make(Kernel::class)->bootstrap();
if (! app()->environment('local') || config('database.connections.mysql.database') !== 'skybound') {
    throw new RuntimeException('This helper is for the existing local SkyBound database only.');
}
$secret = json_decode(file_get_contents(base_path('.local/database-admin.json')), true, flags: JSON_THROW_ON_ERROR);
config(['database.connections.mysql.username' => 'root', 'database.connections.mysql.password' => $secret['password']]);
DB::purge('mysql');
$db = DB::connection('mysql');
Artisan::call('migrate', ['--force' => true]);
echo Artisan::output();
$envPath = base_path('.env');
$env = file_get_contents($envPath);
preg_match('/^BILLING_DB_PASSWORD=(.+)$/m', $env, $matches);
$password = isset($matches[1]) ? trim($matches[1], "\r\n\"'") : bin2hex(random_bytes(30));
$quoted = $db->getPdo()->quote($password);
$db->statement("CREATE USER IF NOT EXISTS 'skybound_billing'@'localhost' IDENTIFIED BY $quoted");
$db->statement("ALTER USER 'skybound_billing'@'localhost' IDENTIFIED BY $quoted");
foreach (['organisations', 'branches', 'branch_memberships', 'organisation_members', 'users', 'roles', 'model_has_roles', 'model_has_permissions', 'role_has_permissions', 'permissions'] as $table) {
    $db->statement("GRANT SELECT ON skybound.$table TO 'skybound_billing'@'localhost'");
}
foreach (['organisations', 'branches', 'branch_memberships', 'organisation_members', 'users', 'roles', 'model_has_roles', 'role_has_permissions'] as $table) {
    $db->statement("GRANT INSERT ON skybound.$table TO 'skybound_billing'@'localhost'");
}
foreach (['organisations', 'organisation_members', 'users'] as $table) {
    $db->statement("GRANT UPDATE ON skybound.$table TO 'skybound_billing'@'localhost'");
}
foreach (['billing_settings', 'subscription_plans', 'pending_organisation_registrations', 'subscriptions', 'payment_transactions', 'workspace_settings', 'billing_email_outbox'] as $table) {
    $db->statement("GRANT SELECT,INSERT,UPDATE ON skybound.$table TO 'skybound_billing'@'localhost'");
}
foreach (['invoices', 'billing_audit_logs'] as $table) {
    $db->statement("GRANT SELECT,INSERT ON skybound.$table TO 'skybound_billing'@'localhost'");
}
// No platform role is inferred from tenant roles. Grant it explicitly via billing:platform-admin.
if (! str_contains($env, 'BILLING_DB_USERNAME=')) {
    $env .= "\nBILLING_DB_USERNAME=skybound_billing\nBILLING_DB_PASSWORD=$password\n";
}
file_put_contents($envPath, $env);
echo "Additive billing schema and separate runtime grants installed; existing records preserved.\n";
