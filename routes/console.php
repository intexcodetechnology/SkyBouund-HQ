<?php

use Illuminate\Foundation\Inspiring;
use Illuminate\Support\Facades\Artisan;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schedule;

Artisan::command('inspire', function () {
    $this->comment(Inspiring::quote());
})->purpose('Display an inspiring quote');

Schedule::command('billing:process')->everyMinute()->withoutOverlapping();

Artisan::command('customers:prune-imports', function () {
    // Maintenance intentionally spans tenants; only expired staging/report rows are removed.
    $count = DB::table('customer_import_batches')->where('expires_at', '<', now())->delete();
    $this->info($count.' expired import batches removed.');
})->purpose('Remove expired encrypted customer import previews and reports');

Schedule::command('customers:prune-imports')->hourly()->withoutOverlapping();
