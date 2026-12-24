<?php

namespace App\Models;

use App\Models\Concerns\BelongsToTenant;
use Illuminate\Database\Eloquent\Concerns\HasUuids;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

/**
 * A note from an Admin to an agent about missed work.
 *
 * @property string $id
 * @property int $agent_user_id
 * @property int $created_by
 * @property string $topic
 * @property string $message
 * @property string $status
 */
class AgentReminder extends Model
{
    use BelongsToTenant, HasUuids;

    /** Topic => label, shown to both the Admin and the agent. */
    public const TOPICS = [
        'customers' => 'Customer database',
        'calling' => 'Auto calling list',
        'follow_ups' => 'Follow-up tasks',
        'template' => 'WhatsApp template',
        'catalogue' => 'Product catalogue',
        'other' => 'Other',
    ];

    protected $guarded = ['id', 'organisation_id', 'branch_id'];

    protected function casts(): array
    {
        return ['due_on' => 'date:Y-m-d', 'completed_at' => 'datetime'];
    }

    /** @return BelongsTo<User, $this> */
    public function sender(): BelongsTo
    {
        return $this->belongsTo(User::class, 'created_by');
    }

    /** @return BelongsTo<User, $this> */
    public function agent(): BelongsTo
    {
        return $this->belongsTo(User::class, 'agent_user_id');
    }
}
