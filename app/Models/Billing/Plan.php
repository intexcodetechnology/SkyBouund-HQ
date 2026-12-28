<?php

namespace App\Models\Billing;

use Carbon\CarbonImmutable;
use Illuminate\Database\Eloquent\Builder;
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
 * @property CarbonImmutable|null $archived_at Off the catalogue; existing subscribers keep their terms.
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
        return ['features' => 'array', 'limits' => 'array', 'active' => 'boolean', 'published' => 'boolean', 'monthly_amount' => 'integer', 'yearly_amount' => 'integer', 'archived_at' => 'immutable_datetime'];
    }

    /**
     * Cheapest plan first: the monthly price, or a twelfth of the yearly price for yearly-only plans.
     * Plans without a price (drafts) come last; equal prices go by name.
     *
     * @param  Builder<Plan>  $query
     * @return Builder<Plan>
     */
    public function scopeCheapestFirst(Builder $query): Builder
    {
        $price = 'COALESCE(monthly_amount, yearly_amount / 12)';

        return $query->orderByRaw("{$price} IS NULL")->orderByRaw($price)->orderBy('name')->orderBy('id');
    }
}
