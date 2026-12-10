<?php

use App\Models\User;
use Database\Seeders\WorkspacePermissionSeeder;
use Illuminate\Contracts\Console\Kernel;
use Illuminate\Support\Facades\Artisan;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;

require __DIR__.'/../vendor/autoload.php';
$app = require __DIR__.'/../bootstrap/app.php';
$app->loadEnvironmentFrom('.env.e2e');
$app->make(Kernel::class)->bootstrap();
if (! str_ends_with(DB::connection()->getDatabaseName(), '_browser_testing')) {
    throw new RuntimeException('Isolated browser testing database required.');
}
app()->instance('env', 'staging');
Artisan::call('migrate', ['--force' => true]);
echo Artisan::output();
(new WorkspacePermissionSeeder)->run();
Artisan::call('skybound:subscriber-tests', ['--no-setup-links' => true]);
echo Artisan::output();
$credentials = [];
foreach (['active', 'pending'] as $mode) {
    $user = User::where('email', 'subscriber.'.$mode.'@skybound.test')->firstOrFail();
    $password = Str::random(36).'!7a';
    $user->forceFill(['password' => $password])->save();
    $credentials[$mode] = ['email' => $user->email, 'password' => $password];
}
file_put_contents(base_path('.local/subscriber-browser-credentials.json'), json_encode($credentials));
chmod(base_path('.local/subscriber-browser-credentials.json'), 0600);
echo "Isolated browser subscriber credentials generated privately.\n";
