<?php

namespace App\Models\Concerns;

use App\Services\WorkspaceAuthority;
use Illuminate\Database\Eloquent\Builder;

trait AssignedCustomerAccess
{
    protected static function bootAssignedCustomerAccess(): void
    {
        static::addGlobalScope('assignment', function (Builder $query) {
            if (auth()->check() && ! app(WorkspaceAuthority::class)->admin()) {
                $query->where($query->getModel()->qualifyColumn('assigned_user_id'), auth()->id());
            }
        });
        static::creating(function ($model) {
            if (auth()->check()) {
                $model->assigned_user_id ??= auth()->id();
            }
        });
    }
}
