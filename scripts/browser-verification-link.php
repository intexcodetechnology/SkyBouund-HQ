<?php

use App\Models\User;
use Illuminate\Contracts\Console\Kernel;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\URL;

require __DIR__.'/../vendor/autoload.php';
$app = require __DIR__.'/../bootstrap/app.php';
$app->loadEnvironmentFrom('.env.e2e');
$app->make(Kernel::class)->bootstrap();
if (! app()->environment('e2e') || ! str_ends_with(DB::getDatabaseName(), '_browser_testing')) {
    throw new RuntimeException('This helper is restricted to the isolated browser test database.');
}
$user = User::where('email', $argv[1] ?? '')->firstOrFail();
echo URL::temporarySignedRoute('verification.verify', now()->addMinutes(10), ['id' => $user->id, 'hash' => sha1($user->email)]);
