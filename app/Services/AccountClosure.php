<?php

namespace App\Services;

use App\Models\User;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;

/**
 * Closes a workspace account. Audit, billing and CRM records keep foreign keys to the user, so the
 * row is retained as an unusable account. Callers authorize the action and run it in a transaction.
 */
final class AccountClosure
{
    public function close(User $target): void
    {
        $db = DB::connection('billing');
        $db->table('branch_memberships')->where('user_id', $target->id)->update(['active' => false, 'updated_at' => now()]);
        $db->table('organisation_members')->where('user_id', $target->id)->update(['active' => false, 'updated_at' => now()]);
        $db->table('model_has_roles')->where('model_id', $target->id)->where('model_type', $target->getMorphClass())->delete();
        // Release the email address for reuse and make the account impossible to sign in to.
        $target->forceFill(['account_status' => 'deleted', 'email' => 'deleted-'.$target->id.'-'.Str::lower(Str::random(8)).'@deleted.invalid',
            'password' => Str::random(64), 'remember_token' => null])->save();
    }
}
