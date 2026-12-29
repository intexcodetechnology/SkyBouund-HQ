<?php

namespace App\Console\Commands;

use App\Mail\BillingMessage;
use App\Models\Billing\Subscription;
use App\Services\Billing\AgentCapacity;
use App\Services\Billing\BillingAccess;
use App\Services\Billing\BillingService;
use Illuminate\Console\Command;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Mail;

final class ProcessBilling extends Command
{
    protected $signature = 'billing:process {--limit=100}';

    protected $description = 'Expire paid periods, create deduplicated reminders and deliver the transactional billing outbox';

    public function handle(): int
    {
        app(AgentCapacity::class)->cancelExpired();
        $service = app(BillingService::class);
        foreach (Subscription::whereIn('status', ['active', 'past_due', 'suspended'])->where('period_end', '<=', now())->cursor() as $s) {
            DB::connection('billing')->transaction(function () use ($s, $service) {
                $s = Subscription::whereKey($s->id)->lockForUpdate()->first();
                if (! in_array($s->status, ['active', 'past_due', 'suspended'], true) || $s->period_end->isFuture()) {
                    return;
                }
                $s->update(['status' => $s->cancel_at_period_end ? 'cancelled' : 'expired']);
                if ($s->entitlement_source === 'paid') {
                    $service->email('ended:'.$s->id, $s->billing_details['email'], 'Subscription period ended', ['message' => 'Your paid subscription period has ended. Open Billing to select a plan and renew access.', 'order_id' => $s->id]);
                }
                app(BillingAccess::class)->audit(null, 'subscription.'.$s->status, $s->id, $s->organisation_id);
            });
        }
        foreach (Subscription::where('entitlement_source', 'paid')->where('status', 'active')->where('cancel_at_period_end', false)->whereBetween('period_end', [now(), now()->addDays(7)])->cursor() as $s) {
            $service->email('renewal:'.$s->id, $s->billing_details['email'], 'Subscription renewal reminder', ['message' => 'Your paid period ends on '.$s->period_end->toDateString().'. No automatic debit is configured. Select a plan and complete verified manual payment to renew.', 'order_id' => $s->id]);
        }
        $count = 0;
        if (in_array(config('mail.default'), ['log', 'array'], true)) {
            $this->info('Email delivery is not configured. Notifications remain pending in the outbox.');

            return self::SUCCESS;
        }
        // Claim before sending. Ambiguous deliveries are quarantined, never automatically resent.
        while ($count++ < max(1, min(1000, (int) $this->option('limit')))) {
            $email = DB::connection('billing')->transaction(function () {
                $db = DB::connection('billing');
                $row = $db->table('billing_email_outbox')->where('status', 'pending')->orderBy('id')->lockForUpdate()->first();
                if ($row) {
                    $db->table('billing_email_outbox')->where('id', $row->id)->update(['status' => 'sending', 'attempts' => $row->attempts + 1, 'updated_at' => now()]);
                }

                return $row;
            });
            if (! $email) {
                break;
            }
            try {
                Mail::to($email->recipient)->send(new BillingMessage($email->subject, json_decode($email->payload, true, flags: JSON_THROW_ON_ERROR), $email->event_key));
                DB::connection('billing')->table('billing_email_outbox')->where('id', $email->id)->update(['status' => 'sent', 'sent_at' => now(), 'updated_at' => now()]);
            } catch (\Throwable $error) {
                DB::connection('billing')->table('billing_email_outbox')->where('id', $email->id)->update(['status' => 'uncertain', 'updated_at' => now()]);
                report($error);
                $this->warn('Delivery '.$email->id.' requires operator review; it will not be retried automatically.');
            }
        }
        $this->info('Billing lifecycle and outbox processed.');

        return self::SUCCESS;
    }
}
