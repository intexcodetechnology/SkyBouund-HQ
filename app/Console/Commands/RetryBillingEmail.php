<?php

namespace App\Console\Commands;

use App\Services\Billing\BillingAccess;
use Illuminate\Console\Command;
use Illuminate\Support\Facades\DB;

final class RetryBillingEmail extends Command
{
    protected $signature = 'billing:retry-email {id} {--confirm-not-delivered}';

    protected $description = 'Requeue an uncertain billing email only after checking the mail provider for non-delivery';

    public function handle(): int
    {
        if (! $this->option('confirm-not-delivered')) {
            $this->error('Check provider delivery records first, then supply --confirm-not-delivered.');

            return self::FAILURE;
        }
        DB::connection('billing')->transaction(function () {
            $db = DB::connection('billing');
            $row = $db->table('billing_email_outbox')->where('id', $this->argument('id'))->lockForUpdate()->firstOrFail();
            if (! in_array($row->status, ['uncertain', 'sending'], true)) {
                throw new \RuntimeException('Only quarantined or interrupted deliveries can be retried.');
            }
            $db->table('billing_email_outbox')->where('id', $row->id)->update(['status' => 'pending', 'updated_at' => now()]);
            app(BillingAccess::class)->audit(null, 'email.requeued_after_operator_check', (string) $row->id);
        });
        $this->info('Email requeued. Its stable event key and message identifier have been retained.');

        return self::SUCCESS;
    }
}
