<?php

namespace App\Services\Billing;

use App\Models\Billing\Payment;
use App\Services\WorkspacePreferences;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Http\Request;
use Illuminate\Support\Carbon;

/** The payments shown on the Billing page and in its PDF, so both always follow the same filters. */
final class BillingHistory
{
    public const STATUSES = ['paid', 'pending', 'processing', 'failed', 'cancelled', 'refunded'];

    public const TYPES = ['subscription' => 'Subscription', 'extra_users' => 'Extra users'];

    /** The PDF lists at most this many of the latest records. */
    public const PDF_LIMIT = 500;

    /** @return array{from: string|null, to: string|null, status: string|null, type: string|null} */
    public function filters(Request $request): array
    {
        $data = $request->validate([
            'from' => 'nullable|date_format:Y-m-d', 'to' => 'nullable|date_format:Y-m-d'.($request->filled('from') ? '|after_or_equal:from' : ''),
            'status' => 'nullable|in:'.implode(',', self::STATUSES), 'type' => 'nullable|in:'.implode(',', array_keys(self::TYPES)),
        ]);

        return ['from' => $data['from'] ?? null, 'to' => $data['to'] ?? null, 'status' => $data['status'] ?? null, 'type' => $data['type'] ?? null];
    }

    public function timezone(?string $org): string
    {
        return $org ? app(WorkspacePreferences::class)->section($org, 'regional')['timezone'] : app(BillingConfiguration::class)->regional()['timezone'];
    }

    /**
     * Callers must already have authorized the orders.
     *
     * @param  array<int, string>  $orders
     * @param  array{from: string|null, to: string|null, status: string|null, type: string|null}  $filters
     * @return Builder<Payment>
     */
    public function query(array $orders, array $filters, string $timezone): Builder
    {
        // Days are calendar days in the workspace time zone, on the date shown to the Admin.
        $date = 'COALESCE(verified_at, created_at)';

        return Payment::query()->whereIn('subscription_id', $orders)->with(['subscription:id,cycle,snapshot,billing_details,purchase_type', 'invoice:id,number,payment_id'])
            ->when($filters['status'], fn (Builder $q, $status) => $q->where('status', $status))
            ->when($filters['type'], fn (Builder $q, $type) => $q->whereHas('subscription', fn (Builder $s) => $s->where('purchase_type', $type)))
            ->when($filters['from'], fn (Builder $q, $from) => $q->whereRaw($date.' >= ?', [Carbon::parse($from, $timezone)->startOfDay()->utc()->toDateTimeString()]))
            ->when($filters['to'], fn (Builder $q, $to) => $q->whereRaw($date.' < ?', [Carbon::parse($to, $timezone)->startOfDay()->addDay()->utc()->toDateTimeString()]))
            ->orderByRaw($date.' DESC')->orderByDesc('id');
    }
}
