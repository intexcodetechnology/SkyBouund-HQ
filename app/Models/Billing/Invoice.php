<?php

namespace App\Models\Billing;

use Carbon\CarbonImmutable;
use Illuminate\Database\Eloquent\Concerns\HasUuids;
use Illuminate\Database\Eloquent\Model;

// These records are queried only through BillingAccess; no implicit tenant selector is trusted.
/**
 * @property string $id
 * @property string $number
 * @property string $organisation_id
 * @property array<string, mixed> $document
 * @property CarbonImmutable $issued_at
 */
class Invoice extends Model
{
    use HasUuids;

    protected $connection = 'billing';

    protected $table = 'invoices';

    protected $guarded = ['id'];

    /** @return array<string, string> */
    protected function casts(): array
    {
        return ['document' => 'array', 'issued_at' => 'immutable_datetime'];
    }
}
