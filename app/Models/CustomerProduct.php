<?php

namespace App\Models;

use App\Models\Concerns\BelongsToTenant;
use Illuminate\Database\Eloquent\Concerns\HasUuids;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Support\Carbon;

/**
 * @property string $id
 * @property string $organisation_id
 * @property string $branch_id
 * @property Carbon|null $installed_on
 * @property Carbon|null $expires_on
 */
class CustomerProduct extends Model
{
    use BelongsToTenant, HasUuids;

    protected $guarded = ['id', 'organisation_id', 'branch_id'];

    protected function casts(): array
    {
        return ['installed_on' => 'date:Y-m-d', 'expires_on' => 'date:Y-m-d'];
    }
}
