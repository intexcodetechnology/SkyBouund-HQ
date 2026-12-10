<?php

use App\Models\Billing\Plan;
use App\Services\Billing\BillingConfiguration;
use Illuminate\Contracts\Console\Kernel;
use Illuminate\Support\Facades\DB;

// Explicit test fixtures only. No commercial prices or policies are seeded locally or in production.
require __DIR__.'/../vendor/autoload.php';
$app = require __DIR__.'/../bootstrap/app.php';
$app->loadEnvironmentFrom('.env.e2e');
$app->make(Kernel::class)->bootstrap();
$db = DB::connection('billing');
if (! str_ends_with($db->getDatabaseName(), '_browser_testing') || ! app()->environment('e2e')) {
    throw new RuntimeException('Browser test database required.');
}
$c = ['issuer_name' => 'TEST ONLY invoice issuer', 'issuer_address' => 'TEST ONLY address', 'issuer_registration' => 'TEST-REG', 'invoice_prefix' => 'TEST', 'payment_instructions' => 'TEST ONLY instructions. No transfer destination is configured.', 'terms_content' => 'TEST ONLY Terms fixture. Not an approved business policy.', 'privacy_content' => 'TEST ONLY Privacy fixture. Not an approved business policy.', 'policy_version' => 'browser-test-v1', 'policies_approved' => true, 'tax_mode' => 'none', 'phone_required' => false];
$db->table('billing_settings')->updateOrInsert(['id' => 1], ['configuration' => json_encode($c), 'next_invoice_number' => 1, 'created_at' => now(), 'updated_at' => now()]);
Plan::where('name', 'TEST ONLY CRM fixture')->update(['active' => false]);
Plan::firstOrCreate(['name' => 'TEST ONLY subscription'], ['currency' => 'MYR', 'monthly_amount' => 10000, 'yearly_amount' => 100000, 'features' => array_fill_keys(BillingConfiguration::FEATURES, true), 'limits' => ['users' => 3, 'agents' => 2, 'branches' => 2], 'active' => true]);
echo "SaaS browser fixtures prepared in isolated test database only.\n";
