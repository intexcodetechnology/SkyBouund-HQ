<?php

namespace App\Models;

use App\Models\Concerns\BelongsToTenant;
use App\Services\Tenancy\TenantContext;
use App\Services\WorkspaceAuthority;
use Illuminate\Database\Eloquent\Concerns\HasUuids;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\HasMany;
use Illuminate\Support\Carbon;
use Illuminate\Validation\Rule;
use Illuminate\Validation\Rules\Exists;

/**
 * One spreadsheet upload's customers, shown as its own tab on the Customer Database page.
 *
 * @property string $id
 * @property string $name
 * @property int|null $created_by
 * @property Carbon $created_at
 */
class CustomerList extends Model
{
    use BelongsToTenant, HasUuids;

    protected $guarded = ['id', 'organisation_id', 'branch_id'];

    protected static function booted(): void
    {
        static::addGlobalScope('owner', function ($query) {
            if (auth()->check() && ! app(WorkspaceAuthority::class)->admin()) {
                $query->where('created_by', auth()->id());
            }
        });
    }

    /** Validation rule: a list id that exists in the current organisation and branch. */
    public static function existsRule(): Exists
    {
        $scope = app(TenantContext::class)->current();

        $rule = Rule::exists('customer_lists', 'id')->where('organisation_id', $scope['organisation_id'])->where('branch_id', $scope['branch_id']);
        if (auth()->check() && ! app(WorkspaceAuthority::class)->admin()) {
            $rule->where('created_by', auth()->id());
        }

        return $rule;
    }

    /** @return HasMany<Customer, $this> */
    public function customers(): HasMany
    {
        return $this->hasMany(Customer::class);
    }
}
