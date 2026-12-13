<?php

namespace Tests\Feature\Settings;

use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\DB;
use Tests\TestCase;

class AppearanceTest extends TestCase
{
    use RefreshDatabase;

    public function test_public_pages_ignore_account_preferences_and_browser_cookie(): void
    {
        $user = User::factory()->create();
        $user->forceFill(['appearance' => 'light'])->save();
        DB::connection('billing')->table('billing_settings')->insert([
            'id' => 1,
            'configuration' => json_encode(['policies_approved' => true, 'terms_content' => 'TEST ONLY terms fixture', 'privacy_content' => 'TEST ONLY privacy fixture', 'policy_version' => 'test']),
            'next_invoice_number' => 1, 'created_at' => now(), 'updated_at' => now(),
        ]);
        $this->actingAs($user)->withCookie('appearance', 'light');
        foreach (['/', '/features', '/plans', '/legal/terms', '/legal/privacy', '/email/verify'] as $url) {
            $response = $this->get($url);
            if ($response->isRedirect() || $response->status() === 503) {
                continue;
            }
            $response->assertOk();
            $response->assertInertia(fn ($page) => $page->where('theme.scope', 'public')->where('theme.preference', 'dark')->where('theme.userId', null));
        }
        $this->assertSame('light', $user->fresh()->appearance);
    }

    public function test_guests_always_receive_dark_context_and_cannot_save_preferences(): void
    {
        foreach (['/', '/login', '/super-admin/login', '/forgot-password', '/reset-password/test-token'] as $url) {
            $this->withCookie('appearance', 'light')->get($url)->assertOk()->assertInertia(fn ($page) => $page->where('theme.scope', 'public')->where('theme.preference', 'dark'));
        }
        $this->patchJson('/settings/appearance', ['appearance' => 'light', 'user_id' => 1])->assertUnauthorized();
    }

    public function test_authenticated_preferences_default_dark_and_are_stored_per_user(): void
    {
        $a = User::factory()->create();
        $b = User::factory()->create();
        $this->assertSame('dark', $a->fresh()->appearance);
        $this->actingAs($a)->patchJson('/settings/appearance', ['appearance' => 'light', 'user_id' => $a->id])->assertOk();
        $this->get('/settings/profile')->assertInertia(fn ($page) => $page->where('theme.scope', 'authenticated')->where('theme.userId', $a->id)->where('theme.preference', 'light'));
        $this->actingAs($b)->get('/settings/profile')->assertInertia(fn ($page) => $page->where('theme.preference', 'dark')->where('theme.userId', $b->id));
        $this->patchJson('/settings/appearance', ['appearance' => 'system', 'user_id' => $b->id])->assertUnprocessable();
        $this->assertSame('light', $a->fresh()->appearance);
        $this->assertSame('dark', $b->fresh()->appearance);
    }

    public function test_invalid_modes_and_stale_account_saves_are_rejected(): void
    {
        $a = User::factory()->create();
        $b = User::factory()->create();
        $this->actingAs($a)->patchJson('/settings/appearance', ['appearance' => 'sepia', 'user_id' => $a->id])->assertUnprocessable();
        $this->patchJson('/settings/appearance', ['appearance' => 'light', 'user_id' => $b->id])->assertConflict();
        $this->assertSame('dark', $a->fresh()->appearance);
        $this->assertSame('dark', $b->fresh()->appearance);
    }

    public function test_legacy_system_preferences_become_dark_and_appearance_page_uses_the_shared_preference(): void
    {
        $legacy = User::factory()->create();
        $legacy->forceFill(['appearance' => 'system'])->save();
        $light = User::factory()->create();
        $light->forceFill(['appearance' => 'light'])->save();
        $this->actingAs($legacy)->get('/settings/profile')->assertInertia(fn ($page) => $page->where('theme.preference', 'dark'));
        $this->get('/settings/appearance')->assertOk()->assertInertia(fn ($page) => $page->component('settings/appearance')->where('theme.scope', 'authenticated')->where('theme.preference', 'dark'));
        $this->actingAs($light)->get('/settings/appearance')->assertOk()->assertInertia(fn ($page) => $page->component('settings/appearance')->where('theme.preference', 'light')->where('theme.userId', $light->id));
        $migration = require database_path('migrations/2026_12_10_000006_normalize_system_appearance.php');
        $migration->up();
        $this->assertSame('dark', $legacy->fresh()->appearance);
        $this->assertSame('light', $light->fresh()->appearance);
    }
}
