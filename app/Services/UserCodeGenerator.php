<?php

namespace App\Services;

use App\Models\User;
use Illuminate\Support\Facades\DB;
use InvalidArgumentException;

/** Issues the formatted User ID, e.g. AG-26-0001. users.id remains the internal primary key. */
final class UserCodeGenerator
{
    /** Managers are workspace administrators without a prefix of their own. */
    private const PREFIXES = ['super_admin' => 'SA', 'admin' => 'AD', 'manager' => 'AD', 'agent' => 'AG'];

    /** The running number resets at the start of the Malaysian year, not the UTC year. */
    private const TIMEZONE = 'Asia/Kuala_Lumpur';

    public function next(string $role, ?string $connection = null): string
    {
        $prefix = $this->prefix($role);
        $year = now(self::TIMEZONE);
        $db = DB::connection($connection);

        // The upsert locks the counter row until commit, so simultaneous creations queue for their number.
        // Counters never decrease, therefore numbers of deleted users are not issued again.
        $number = $db->transaction(function () use ($db, $prefix, $year) {
            $key = ['prefix' => $prefix, 'year' => $year->year];
            $db->table('user_code_sequences')->upsert([...$key, 'last_number' => 1], ['prefix', 'year'], ['last_number' => DB::raw('user_code_sequences.last_number + 1')]);

            return (int) $db->table('user_code_sequences')->where($key)->lockForUpdate()->value('last_number');
        });

        return sprintf('%s-%s-%04d', $prefix, $year->format('y'), $number);
    }

    /** Issue a new User ID only when an explicit role change makes the current prefix incorrect. */
    public function syncRole(User $user, string $role): void
    {
        if (! str_starts_with((string) $user->user_code, $this->prefix($role).'-')) {
            $user->forceFill(['user_code' => $this->next($role, $user->getConnectionName())])->save();
        }
    }

    private function prefix(string $role): string
    {
        return self::PREFIXES[$role] ?? throw new InvalidArgumentException("No User ID prefix is defined for role [{$role}].");
    }
}
