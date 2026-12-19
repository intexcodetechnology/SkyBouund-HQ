<?php

namespace App\Console\Commands;

use App\Models\User;
use App\Services\Billing\BillingAccess;
use App\Services\UserCodeGenerator;
use Illuminate\Console\Command;
use Illuminate\Support\Facades\DB;

final class GrantPlatformAdministrator extends Command
{
    protected $signature = 'billing:platform-admin {email} {--revoke}';

    protected $description = 'Grant or revoke explicit platform billing authority; tenant roles are not platform authority';

    public function handle(): int
    {
        $user = User::on('billing')->where('email', $this->argument('email'))->firstOrFail();
        if (! $this->option('revoke') && User::on('billing')->where('platform_role', 'super_admin')->where('id', '!=', $user->id)->exists()) {
            $this->error('The designated Super Admin already exists. Additional Super Admin accounts are not permitted.');

            return self::FAILURE;
        }
        if ($this->option('revoke') && $user->isSuperAdmin()) {
            $this->error('The designated Super Admin cannot be removed through normal role management.');

            return self::FAILURE;
        }
        DB::connection('billing')->transaction(function () use ($user) {
            $user->forceFill(['platform_admin' => ! $this->option('revoke'), 'platform_role' => $this->option('revoke') ? null : 'super_admin'])->save();
            if ($user->isSuperAdmin()) {
                app(UserCodeGenerator::class)->syncRole($user, 'super_admin');
            }
            app(BillingAccess::class)->audit(null, $this->option('revoke') ? 'super_admin.revoked_by_cli' : 'super_admin.granted_by_cli', (string) $user->id);
        });
        $this->info('Super Admin authority updated. Verified email and password confirmation remain required.');

        return self::SUCCESS;
    }
}
