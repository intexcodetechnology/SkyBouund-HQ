<?php

namespace App\Services;

use App\Services\Billing\BillingConfiguration;
use Illuminate\Support\Facades\DB;

final class WorkspacePreferences
{
    public const SECTIONS = ['organization', 'branches', 'products', 'calling', 'whatsapp', 'notifications', 'regional', 'automation'];

    public function all(string $org): array
    {
        return json_decode(DB::connection('billing')->table('workspace_settings')->where('organisation_id', $org)->value('settings') ?? '{}', true);
    }

    public function defaults(): array
    {
        $platform = app(BillingConfiguration::class)->regional();

        return [
            'organization' => ['name' => '', 'registration_number' => '', 'address' => '', 'phone' => '', 'email' => '', 'logo' => null],
            'calling' => ['mode' => 'manual', 'retry_minutes' => 30, 'max_attempts' => 3, 'start' => '09:00', 'end' => '18:00', 'outcomes' => ['new', 'no_answer', 'callback', 'follow_up', 'closed'], 'respect_dnc' => true],
            'notifications' => ['tasks' => true, 'follow_up' => true, 'callback' => true, 'overdue' => true, 'expiry' => true, 'email' => false, 'in_app' => false],
            // A workspace's regional settings start from the Super Admin's platform defaults.
            'regional' => ['timezone' => $platform['timezone'], 'date_format' => $platform['date_format'], 'time_format' => $platform['time_format'], 'days' => ['Mon', 'Tue', 'Wed', 'Thu', 'Fri'], 'start' => '09:00', 'end' => '18:00', 'currency' => 'MYR'],
        ];
    }

    public function section(string $org, string $section): array
    {
        return array_replace($this->defaults()[$section] ?? [], $this->all($org)['workspace'][$section] ?? []);
    }
}
