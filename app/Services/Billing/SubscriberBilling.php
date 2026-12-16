<?php

namespace App\Services\Billing;

use App\Models\Billing\Invoice;
use App\Models\Billing\Subscription;
use App\Models\User;
use Closure;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;
use Illuminate\Validation\ValidationException;

final class SubscriberBilling
{
    public const CARDS = [
        'demo-card-a' => ['label' => 'SkyBound Test Card A', 'last_four' => '0001', 'expiry' => '12/2099'],
        'demo-card-b' => ['label' => 'SkyBound Test Card B', 'last_four' => '0002', 'expiry' => '12/2099'],
        'demo-card-c' => ['label' => 'SkyBound Test Card C', 'last_four' => '0003', 'expiry' => '12/2099'],
    ];

    /** Internal callers must already have authorized the organization. */
    public function state(?string $org): array
    {
        $settings = $org ? json_decode(DB::connection('billing')->table('workspace_settings')->where('organisation_id', $org)->value('settings') ?? '{}', true) : [];

        return ['profile' => $settings['billing'] ?? [],
            'preferences' => array_replace(['email_receipts' => true, 'backup_methods' => false], $settings['billing_preferences'] ?? []),
            'methods' => array_values($settings['billing_payment_methods'] ?? []),
            'default_method_id' => $settings['billing_default_method_id'] ?? null];
    }

    public function update(User $user, string $org, Closure $change): void
    {
        abort_unless(! $user->isSuperAdmin() && in_array($org, app(BillingAccess::class)->organisationIds($user), true), 404);
        DB::connection('billing')->transaction(function () use ($org, $change) {
            $db = DB::connection('billing');
            $db->table('workspace_settings')->insertOrIgnore(['organisation_id' => $org, 'settings' => '{}', 'created_at' => now(), 'updated_at' => now()]);
            $row = $db->table('workspace_settings')->where('organisation_id', $org)->lockForUpdate()->firstOrFail();
            $settings = $change(json_decode($row->settings, true));
            $db->table('workspace_settings')->where('organisation_id', $org)->update(['settings' => json_encode($settings, JSON_THROW_ON_ERROR), 'updated_at' => now()]);
        }, 3);
    }

    public function preferences(User $user, string $org, array $data): void
    {
        $data = array_map(fn ($value) => (bool) $value, $data);
        if (array_key_exists('backup_methods', $data)) {
            app(PayFirstService::class)->enabled();
        }
        $this->update($user, $org, function ($settings) use ($data) {
            if (($data['backup_methods'] ?? false) && count($settings['billing_payment_methods'] ?? []) < 2) {
                throw ValidationException::withMessages(['backup_methods' => 'Add at least two fictional test cards before enabling backup simulation.']);
            }
            $settings['billing_preferences'] = array_replace($settings['billing_preferences'] ?? [], $data);

            return $settings;
        });
        app(BillingAccess::class)->audit($user->id, 'billing.preferences_updated', $org, $org, ['fields' => array_keys($data)]);
    }

    public function method(User $user, string $org, string $action, ?string $id, ?string $profile): void
    {
        app(PayFirstService::class)->enabled();
        $this->update($user, $org, function ($settings) use ($action, $id, $profile) {
            $methods = $settings['billing_payment_methods'] ?? [];
            if ($action === 'add') {
                abort_unless(isset(self::CARDS[$profile]), 422);
                if (collect($methods)->contains('profile', $profile)) {
                    throw ValidationException::withMessages(['profile' => 'This test card is already saved.']);
                }
                $methods[] = ['id' => (string) Str::uuid(), 'profile' => $profile, 'type' => 'dummy_card', ...self::CARDS[$profile]];
            } else {
                abort_unless(collect($methods)->contains('id', $id), 404);
                if ($action === 'default') {
                    $settings['billing_default_method_id'] = $id;
                }
                if ($action === 'remove') {
                    $methods = array_values(array_filter($methods, fn ($method) => $method['id'] !== $id));
                }
            }
            $settings['billing_payment_methods'] = $methods;
            if (! collect($methods)->contains('id', $settings['billing_default_method_id'] ?? null)) {
                $settings['billing_default_method_id'] = $methods[0]['id'] ?? null;
            }
            if (count($methods) < 2) {
                $settings['billing_preferences']['backup_methods'] = false;
            }

            return $settings;
        });
        app(BillingAccess::class)->audit($user->id, 'billing.test_method_'.$action, $id, $org, ['profile' => $profile]);
    }

    public function invoiceBilling(?string $org, array $fallback): array
    {
        $profile = $this->state($org)['profile'];

        return array_replace($fallback, array_filter($profile, fn ($value) => $value !== null && $value !== ''));
    }

    public function queueReceipt(Subscription $order, Invoice $invoice): void
    {
        $state = $this->state($order->organisation_id);
        if (! $state['preferences']['email_receipts']) {
            return;
        }
        $recipient = $state['profile']['email'] ?? $invoice->document['billing']['email'];
        app(BillingService::class)->email('optional-receipt:'.$invoice->payment_id, $recipient,
            ($order->payment_mode === 'dummy' ? 'TEST ' : '').'Payment receipt',
            ['message' => $order->payment_mode === 'dummy' ? 'TEST DOCUMENT — NOT VALID FOR PAYMENT OR TAX PURPOSES. Your simulated payment receipt is attached.' : 'Your payment receipt is attached.', 'invoice_id' => $invoice->id, 'document_type' => 'receipt']);
    }
}
