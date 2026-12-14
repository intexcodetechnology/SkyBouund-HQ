<?php

use App\Models\User;
use Illuminate\Contracts\Console\Kernel;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;

require __DIR__.'/../vendor/autoload.php';
$app = require __DIR__.'/../bootstrap/app.php';
$app->loadEnvironmentFrom('.env.e2e');
$app->make(Kernel::class)->bootstrap();
if (! str_ends_with(DB::connection()->getDatabaseName(), '_browser_testing')) {
    throw new RuntimeException('Isolated browser testing database required.');
}
$password = Str::random(40).'!7a';
$user = User::firstOrCreate(
    ['email' => 'browser-recovery-verify@skybound.test'],
    ['name' => 'Recovery Verification Fixture', 'password' => $password],
);
$user->forceFill(['password' => $password, 'email_verified_at' => null])->save();
$credentialsPath = base_path('.local/recovery-ui.json');
file_put_contents($credentialsPath, json_encode(['email' => $user->email, 'password' => $password]));
chmod($credentialsPath, 0600);
echo "Prepared private verification fixture in the isolated database.\n";
