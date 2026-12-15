<?php

namespace App\Models;

use App\Models\Concerns\BelongsToTenant;
use Illuminate\Database\Eloquent\Concerns\HasUuids;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Support\Facades\DB;

/**
 * @property string $id
 * @property string $organisation_id
 * @property string $branch_id
 * @property string $body
 * @property int $editor_limit
 * @property int $version
 */
class WhatsAppTemplate extends Model
{
    use BelongsToTenant, HasUuids;

    public const DEFAULT_BODY = 'Hello Sir/Madam, thank you for your time today. I would like to share product information that may suit your needs.';

    protected $table = 'whatsapp_templates';

    protected $guarded = ['id', 'organisation_id', 'branch_id'];

    protected function casts(): array
    {
        return ['editor_limit' => 'integer', 'version' => 'integer'];
    }

    /** @return list<int> */
    public function editorIds(): array
    {
        return DB::table('whatsapp_template_editors')->where('template_id', $this->id)
            ->where('organisation_id', $this->organisation_id)->where('branch_id', $this->branch_id)
            ->pluck('user_id')->map(fn ($id) => (int) $id)->all();
    }

    /**
     * The current branch template as the workspace pages receive it.
     *
     * @return array{body: string, editor_limit: int, editor_ids: list<int>, version: int|null, updated_at: string|null, can_edit: bool, can_manage: bool}
     */
    public static function payloadFor(User $user): array
    {
        $template = static::query()->first();
        $editors = $template?->editorIds() ?? [];
        $manage = $user->can('tasks.manage');

        return [
            'templates' => array_values(app(\App\Services\WorkspacePreferences::class)->all(app(\App\Services\Tenancy\TenantContext::class)->current()['organisation_id'])['workspace']['whatsapp'][app(\App\Services\Tenancy\TenantContext::class)->current()['branch_id']] ?? []),
            'body' => $template->body ?? self::DEFAULT_BODY,
            'editor_limit' => $template->editor_limit ?? 2,
            'editor_ids' => $editors,
            'version' => $template?->version,
            'updated_at' => $template?->updated_at?->toIso8601String(),
            'can_edit' => $manage || ($template !== null && $user->can('tasks.view') && in_array($user->id, $editors, true)),
            'can_manage' => $manage,
        ];
    }
}
