<?php

namespace App\Models;

use App\Models\Concerns\BelongsToTenant;
use App\Services\Tenancy\TenantContext;
use App\Services\WorkspacePreferences;
use Illuminate\Database\Eloquent\Concerns\HasUuids;
use Illuminate\Database\Eloquent\Model;

/**
 * @property string $id
 * @property string $organisation_id
 * @property string $branch_id
 * @property string $body
 * @property int $version
 */
class WhatsAppTemplate extends Model
{
    use BelongsToTenant, HasUuids;

    /** Filled in on Auto Dialing. Nothing else is added to the message, so the template is what the customer reads. */
    public const VARIABLES = ['customer_name', 'product_name', 'product_price', 'product_details', 'agent_name'];

    public const DEFAULT_BODY = "Hello Sir/Madam, thank you for your time today. I would like to share product information that may suit your needs.\n\n📌 *{{ product_name }}*\n💰 Price: {{ product_price }}\n✨ {{ product_details }}";

    protected $table = 'whatsapp_templates';

    protected $guarded = ['id', 'organisation_id', 'branch_id'];

    protected function casts(): array
    {
        return ['version' => 'integer'];
    }

    /**
     * The current branch template as the workspace pages receive it.
     * Any member who can view the page may edit it; there is no editor limit.
     *
     * @return array{templates: list<mixed>, body: string, version: int|null, updated_at: string|null, can_edit: bool}
     */
    public static function payloadFor(User $user): array
    {
        $template = static::query()->first();
        $scope = app(TenantContext::class)->current();

        return [
            'templates' => array_values(app(WorkspacePreferences::class)->all($scope['organisation_id'])['workspace']['whatsapp'][$scope['branch_id']] ?? []),
            'body' => $template->body ?? self::DEFAULT_BODY,
            'version' => $template?->version,
            'updated_at' => $template?->updated_at?->toIso8601String(),
            'can_edit' => $user->can('tasks.view'),
        ];
    }
}
