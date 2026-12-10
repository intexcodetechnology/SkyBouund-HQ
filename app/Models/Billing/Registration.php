<?php

namespace App\Models\Billing;

use Illuminate\Database\Eloquent\Concerns\HasUuids;
use Illuminate\Database\Eloquent\Model;

// These records are queried only through BillingAccess; no implicit tenant selector is trusted.
/**
 * @property string $id
 * @property string|null $organisation_id
 * @property string $company_name
 * @property string|null $phone
 * @property array<string, mixed> $legal_acceptance
 */
class Registration extends Model
{
    use HasUuids;

    protected $connection = 'billing';

    protected $table = 'pending_organisation_registrations';

    protected $guarded = ['id'];

    /** @return array<string, string> */
    protected function casts(): array
    {
        return ['legal_acceptance' => 'array'];
    }
}
