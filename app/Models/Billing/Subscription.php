<?php

namespace App\Models\Billing;

use Carbon\CarbonImmutable;
use Illuminate\Database\Eloquent\Concerns\HasUuids;
use Illuminate\Database\Eloquent\Model;

// These records are queried only through BillingAccess; no implicit tenant selector is trusted.
/**
 * @property string $id
 * @property int $buyer_id
 * @property string|null $organisation_id
 * @property string|null $registration_id
 * @property string $status
 * @property string $cycle
 * @property bool $cancel_at_period_end
 * @property array<string, mixed> $snapshot
 * @property array<string, string|null> $billing_details
 * @property CarbonImmutable|null $period_start
 * @property CarbonImmutable|null $period_end
 */
class Subscription extends Model
{
    use HasUuids;

    protected $connection = 'billing';

    protected $table = 'subscriptions';

    protected $guarded = ['id'];

    protected $hidden = ['onboarding_token_hash'];

    /** @return array<string, string> */
    protected function casts(): array
    {
        return ['snapshot' => 'array', 'billing_details' => 'array', 'period_start' => 'immutable_datetime', 'period_end' => 'immutable_datetime', 'activated_at' => 'immutable_datetime', 'cancel_at_period_end' => 'boolean', 'onboarding_expires_at' => 'immutable_datetime', 'checkout_expires_at' => 'immutable_datetime'];
    }
}
