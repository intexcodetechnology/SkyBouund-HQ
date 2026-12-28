<?php

namespace App\Console\Commands;

use App\Models\Billing\Plan;
use App\Models\Billing\Subscription;
use App\Models\User;
use App\Services\Billing\BillingAccess;
use App\Services\Billing\BillingConfiguration;
use Illuminate\Console\Command;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Password;
use Illuminate\Support\Str;
use RuntimeException;

final class ProvisionSubscriberTests extends Command
{
    protected $signature = 'skybound:subscriber-tests {--reset-links : Issue fresh password setup links for existing test accounts} {--no-setup-links : Provision automated fixtures without creating password setup links}';

    protected $description = 'Create isolated local/staging subscriber fixtures without payments or public offers';

    public function handle(): int
    {
        if (! app()->environment(['local', 'staging']) && ! (app()->environment('testing') && app()->runningUnitTests())) {
            $this->error('Subscriber test accounts are available only in local or staging environments.');

            return self::FAILURE;
        }
        $links = [];
        DB::connection('billing')->transaction(function () use (&$links) {
            $db = DB::connection('billing');
            $plan = Plan::unguarded(fn () => Plan::firstOrCreate(['id' => '9b000000-0000-4000-8000-000000000001'], [
                'name' => 'INTERNAL TEST — not for sale', 'description' => 'Development/staging entitlement only. No payment, tax or invoice.',
                // Archived and unpublished: kept off the Plans catalogue and the public Plans page.
                'active' => false, 'published' => false, 'archived_at' => now(), 'monthly_amount' => null, 'yearly_amount' => null,
                'features' => array_fill_keys(BillingConfiguration::FEATURES, true), 'limits' => ['users' => 5, 'agents' => 3, 'branches' => 2],
            ]));
            foreach ([true, false] as $active) {
                $email = $active ? 'subscriber.active@skybound.test' : 'subscriber.pending@skybound.test';
                $org = $active ? '9b000000-0000-4000-8000-000000000011' : '9b000000-0000-4000-8000-000000000012';
                $branch = $active ? '9b000000-0000-4000-8000-000000000021' : '9b000000-0000-4000-8000-000000000022';
                $user = User::on('billing')->where('email', $email)->first();
                if ($user && ($user->isSuperAdmin() || ! $db->table('organisation_members')->where('user_id', $user->id)->where('organisation_id', $org)->exists())) {
                    throw new RuntimeException('A reserved test email is already in use by a different account. No changes applied.');
                }
                $new = ! $user;
                if ($new) {
                    $user = User::on('billing')->create(['name' => $active ? 'TEST Active Subscriber' : 'TEST Pending Subscriber', 'email' => $email, 'password' => Str::random(64)]);
                    $user->forceFill(['email_verified_at' => now(), 'account_status' => 'active', 'platform_role' => null, 'platform_admin' => false])->save();
                    $db->table('organisations')->insert(['id' => $org, 'name' => $active ? 'TEST ONLY — Active Workspace' : 'TEST ONLY — Pending Workspace', 'workspace_status' => $active ? 'ready' : 'pending_setup', 'created_at' => now(), 'updated_at' => now()]);
                    $db->table('branches')->insert(['id' => $branch, 'organisation_id' => $org, 'name' => 'Test Headquarters', 'created_at' => now(), 'updated_at' => now()]);
                    $db->table('organisation_members')->insert(['organisation_id' => $org, 'user_id' => $user->id, 'is_admin' => true, 'active' => true, 'created_at' => now(), 'updated_at' => now()]);
                    $db->table('branch_memberships')->insert(['organisation_id' => $org, 'branch_id' => $branch, 'user_id' => $user->id, 'active' => true, 'created_at' => now(), 'updated_at' => now()]);
                    $role = $db->table('roles')->insertGetId(['organisation_id' => $org, 'name' => 'organization_admin', 'guard_name' => 'web', 'created_at' => now(), 'updated_at' => now()]);
                    foreach ($db->table('permissions')->where('guard_name', 'web')->pluck('id') as $permission) {
                        $db->table('role_has_permissions')->insert(['role_id' => $role, 'permission_id' => $permission]);
                    }
                    $db->table('model_has_roles')->insert(['organisation_id' => $org, 'role_id' => $role, 'model_type' => $user->getMorphClass(), 'model_id' => $user->id]);
                    $db->table('workspace_settings')->insert(['organisation_id' => $org, 'settings' => json_encode(['company_name' => 'TEST ONLY workspace']), 'created_at' => now(), 'updated_at' => now()]);
                }
                if ($active && ! Subscription::where('organisation_id', $org)->exists()) {
                    Subscription::create([
                        'buyer_id' => $user->id, 'organisation_id' => $org, 'plan_id' => $plan->id, 'cycle' => 'monthly', 'status' => 'active', 'entitlement_source' => 'internal_test',
                        'period_start' => now(), 'period_end' => now()->addDays(30), 'activated_at' => now(),
                        'snapshot' => ['name' => $plan->name, 'currency' => 'MYR', 'subtotal' => 0, 'tax' => 0, 'total' => 0, 'features' => $plan->features, 'limits' => $plan->limits, 'payment_instructions' => 'Internal development/staging entitlement. No payment is due.'],
                        'billing_details' => ['company' => 'TEST ONLY workspace', 'email' => $email, 'address' => '', 'registration_number' => ''],
                    ]);
                    app(BillingAccess::class)->audit(null, 'internal_test.entitlement_granted', org: $org, metadata: ['days' => 30, 'no_payment' => true]);
                }
                if (! $this->option('no-setup-links') && ($new || $this->option('reset-links'))) {
                    $token = Password::createToken($user);
                    $links[$email] = route('password.reset', ['token' => $token, 'email' => $email]);
                }
                $this->line($email.' — '.($active ? 'active internal test entitlement' : 'no subscription; billing only'));
            }
        });
        if ($links && ! app()->runningUnitTests()) {
            if (! is_dir(base_path('.local'))) {
                mkdir(base_path('.local'), 0700, true);
            }
            $path = base_path('.local/subscriber-password-links.json');
            file_put_contents($path, json_encode($links, JSON_PRETTY_PRINT | JSON_UNESCAPED_SLASHES));
            chmod($path, 0600);
            $this->info('Private password setup links saved to .local/subscriber-password-links.json. Links expire according to the password broker configuration.');
        }
        $this->info('Super Admin accounts, public pricing, payments and invoices were not modified.');

        return self::SUCCESS;
    }
}
