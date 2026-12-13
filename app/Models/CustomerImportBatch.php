<?php

namespace App\Models;

use App\Models\Concerns\BelongsToTenant;
use Illuminate\Database\Eloquent\Concerns\HasUuids;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Support\Carbon;

/**
 * @property string $id
 * @property int $user_id
 * @property string $status
 * @property array{rows: list<array<string, mixed>>, mapping: list<array{column: string, field: string}>}|null $payload
 * @property list<array{row: int, status: string, errors: list<string>}>|null $report
 * @property array<string, int>|null $summary
 * @property Carbon $expires_at
 */
class CustomerImportBatch extends Model
{
    use BelongsToTenant, HasUuids;

    protected $guarded = ['id', 'organisation_id', 'branch_id'];

    protected $hidden = ['payload'];

    protected function casts(): array
    {
        return ['payload' => 'encrypted:array', 'report' => 'array', 'summary' => 'array', 'expires_at' => 'datetime'];
    }
}
