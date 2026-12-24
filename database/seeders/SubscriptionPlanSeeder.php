<?php

namespace Database\Seeders;

use App\Models\Billing\Plan;
use App\Services\Billing\BillingConfiguration;
use Illuminate\Database\Seeder;
use Illuminate\Support\Facades\DB;

final class SubscriptionPlanSeeder extends Seeder
{
    /** Stable identities for new installations; existing package IDs are retained. */
    public const PACKAGES = [
        5 => 'ac3b0000-0000-4000-8000-000000000005',
        10 => 'ac3b0000-0000-4000-8000-000000000010',
        15 => 'ac3b0000-0000-4000-8000-000000000015',
    ];

    public function run(): void
    {
        // These are simulated-payment offers, never automatic live pricing approval.
        if (! app()->environment('local', 'testing')) {
            $this->command?->warn('Skipping test subscription packages outside local/testing.');

            return;
        }

        DB::connection('billing')->transaction(function () {
            foreach (self::PACKAGES as $users => $id) {
                $slot = (int) array_search($users, array_keys(self::PACKAGES), true) + 1;
                $name = 'SkyBound HQ — '.$users.' Users';
                $occupied = Plan::where('public_slot', $slot)->lockForUpdate()->first();
                $plan = Plan::whereKey($id)->lockForUpdate()->first();
                if (! $plan && $occupied && (int) ($occupied->limits['users'] ?? 0) === $users) {
                    $plan = $occupied;
                }
                $plan ??= Plan::where('name', $name)->where('limits->users', $users)
                    ->orderBy('id')->lockForUpdate()->first();

                // Retain historical offers and their foreign keys instead of deleting them.
                if ($occupied && (! $plan || $occupied->id !== $plan->id)) {
                    $occupied->update(['public_slot' => null]);
                }
                if (! $plan) {
                    $plan = new Plan;
                    $plan->id = $id;
                }
                $attributes = [
                    'name' => $name,
                    'description' => '1 Admin + '.($users - 1).' Agents. Monthly workspace subscription.',
                    'currency' => 'MYR',
                    'monthly_amount' => $users * 12000, // MYR cents: RM120 per user.
                    'yearly_amount' => null,
                    'features' => array_fill_keys(BillingConfiguration::FEATURES, true),
                    'limits' => ['users' => $users, 'agents' => $users - 1, 'branches' => 2],
                    'active' => true,
                    'public_slot' => $slot,
                    'terms' => 'TEST ONLY — simulated payments; no real money is charged. Not an approved live subscription offer.',
                ];
                // MySQL reorders JSON object keys. Compare their values before filling
                // so an unchanged catalog does not bump versions on every seed run.
                foreach (['features', 'limits'] as $key) {
                    $current = $plan->{$key};
                    $expected = $attributes[$key];
                    if (is_array($current)) {
                        ksort($current);
                        ksort($expected);
                        if ($current === $expected) {
                            unset($attributes[$key]);
                        }
                    }
                }
                $plan->fill($attributes);
                if ($plan->isDirty()) {
                    if ($plan->exists) {
                        $plan->version = (int) $plan->version + 1;
                    }
                    $plan->save();
                }
            }
        }, 3);
    }
}
