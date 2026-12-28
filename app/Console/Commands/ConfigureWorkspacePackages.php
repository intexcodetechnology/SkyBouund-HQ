<?php

namespace App\Console\Commands;

use App\Models\Billing\Plan;
use App\Services\Billing\BillingConfiguration;
use Illuminate\Console\Command;
use Illuminate\Support\Facades\DB;

final class ConfigureWorkspacePackages extends Command
{
    protected $signature = 'skybound:configure-packages {--unit-price= : Approved monthly price per user in MYR cents}';

    protected $description = 'Configure three monthly packages without modifying existing order snapshots';

    public function handle(): int
    {
        $rate = filter_var($this->option('unit-price'), FILTER_VALIDATE_INT);
        if (! $rate || $rate < 1 || $rate > 10000000) {
            $this->error('Provide the approved price in cents.');

            return self::FAILURE;
        }
        DB::connection('billing')->transaction(function () use ($rate) {
            $db = DB::connection('billing');
            $db->table('billing_settings')->insertOrIgnore(['id' => 1, 'configuration' => '{}', 'next_invoice_number' => 1]);
            $settings = $db->table('billing_settings')->where('id', 1)->lockForUpdate()->first();
            $config = json_decode($settings->configuration, true);
            $base = app(BillingConfiguration::class)->standardPlan();
            foreach ([5, 10, 15] as $users) {
                $name = 'SkyBound HQ — '.$users.' Users';
                // Update this package where it exists; other plans are never changed.
                $plan = Plan::whereNull('archived_at')->where('name', $name)->where('limits->users', $users)->orderBy('id')->first() ?? new Plan;
                $plan->fill(['name' => $name, 'description' => '1 Admin + '.($users - 1).' Agents. Monthly workspace subscription.', 'monthly_amount' => $rate * $users, 'yearly_amount' => null, 'currency' => 'MYR', 'features' => $base?->features ?? array_fill_keys(BillingConfiguration::FEATURES, true), 'limits' => ['users' => $users, 'agents' => $users - 1, 'branches' => $base?->limits['branches'] ?? 1], 'active' => true, 'version' => ($plan->exists ? $plan->version + 1 : 1)])->save();
            }
            $config['extra_agent_monthly_amount'] = $rate;
            $config['extra_agent_billing'] = 'prorated_to_renewal';
            $db->table('billing_settings')->where('id', 1)->update(['configuration' => json_encode($config), 'updated_at' => now()]);
        });
        $this->info('Configured 5-, 10- and 15-user packages. Existing orders and snapshots are unchanged.');

        return self::SUCCESS;
    }
}
