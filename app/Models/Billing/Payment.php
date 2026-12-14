<?php

namespace App\Models\Billing;

use Illuminate\Database\Eloquent\Concerns\HasUuids;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasOne;

// These records are queried only through BillingAccess; no implicit tenant selector is trusted.
/**
 * @property string $id
 * @property string $subscription_id
 * @property string $status
 * @property int $amount
 * @property string|null $verified_reference
 */
class Payment extends Model
{
    use HasUuids;

    protected $connection = 'billing';

    protected $table = 'payment_transactions';

    protected $guarded = ['id'];

    /** @return BelongsTo<Subscription, $this> */
    public function subscription(): BelongsTo
    {
        return $this->belongsTo(Subscription::class);
    }

    public function invoice(): HasOne
    {
        return $this->hasOne(Invoice::class, 'payment_id');
    }

    /** @return array<string, string> */
    protected function casts(): array
    {
        return ['amount' => 'integer', 'verified_at' => 'immutable_datetime'];
    }
}
