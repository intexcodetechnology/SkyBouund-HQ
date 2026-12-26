<?php

namespace App\Models\Billing;

use Carbon\CarbonImmutable;
use Illuminate\Database\Eloquent\Concerns\HasUuids;
use Illuminate\Database\Eloquent\Model;

// These records are queried only through BillingAccess; no implicit tenant selector is trusted.
/**
 * @property string $id
 * @property string $name
 * @property string $currency
 * @property int|null $monthly_amount
 * @property int|null $yearly_amount
 * @property bool $active
 * @property bool $published Shown on the public Plans page.
 * @property int $version
 * @property array<string, bool> $features
 * @property array<string, int> $limits
 * @property int|null $public_slot Catalogue display order; null means unlisted.
 * @property CarbonImmutable|null $archived_at
 */
class Plan extends Model
{
    protected $attributes = ['currency' => 'MYR', 'active' => false, 'version' => 1];

    use HasUuids;

    protected $connection = 'billing';

    protected $table = 'subscription_plans';

    protected $guarded = ['id'];

    /** @return array<string, string> */
    protected function casts(): array
    {
        return ['features' => 'array', 'limits' => 'array', 'active' => 'boolean', 'published' => 'boolean', 'monthly_amount' => 'integer', 'yearly_amount' => 'integer', 'public_slot' => 'integer', 'archived_at' => 'immutable_datetime'];
    }
}
