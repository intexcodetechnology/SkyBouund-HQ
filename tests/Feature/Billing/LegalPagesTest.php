<?php

use App\Models\User;
use Illuminate\Foundation\Testing\DatabaseMigrations;
use Illuminate\Support\Facades\DB;

uses(DatabaseMigrations::class);

beforeEach(function () {
    $this->withoutVite();
    $this->policies = [
        'terms_content' => '## 1. TEST Terms'."\n\n".'TEST approved terms.',
        'privacy_content' => '## 1. TEST Privacy'."\n\n".'TEST approved privacy.',
        'policies_approved' => true, 'policy_version' => 'test-legal-v1',
        'terms_title' => 'TEST Terms & Conditions', 'terms_updated_at' => '2026-12-14',
        'terms_effective_date' => '2026-12-15',
    ];
    DB::table('billing_settings')->insert(['id' => 1, 'configuration' => json_encode($this->policies), 'next_invoice_number' => 1, 'created_at' => now(), 'updated_at' => now()]);
});

it('serves canonical approved documents with configured metadata and public theme', function () {
    $user = User::factory()->create(['appearance' => 'light']);
    $this->actingAs($user)->get('/terms')->assertOk()->assertInertia(fn ($page) => $page
        ->component('public/legal')->where('title', 'TEST Terms & Conditions')
        ->where('version', 'test-legal-v1')->where('lastUpdated', '2026-12-14')
        ->where('effectiveDate', '2026-12-15')->where('draft', false)
        ->where('theme.scope', 'public')->where('theme.preference', 'light'));
    $this->get('/privacy')->assertOk()->assertInertia(fn ($page) => $page
        ->where('policy', 'privacy')->where('lastUpdated', null)->where('effectiveDate', null));
});

it('redirects legacy URLs without losing preview query parameters', function () {
    $this->get('/legal/terms?preview=draft')->assertStatus(301)->assertRedirect('/terms?preview=draft');
    $this->get('/legal/privacy')->assertStatus(301)->assertRedirect('/privacy');
});

it('does not expose drafts outside the local environment or publish unapproved documents', function () {
    $this->get('/terms?preview=draft')->assertNotFound();
    $this->policies['policies_approved'] = false;
    DB::table('billing_settings')->where('id', 1)->update(['configuration' => json_encode($this->policies)]);
    $this->get('/terms')->assertNotFound();
    $this->get('/privacy')->assertNotFound();
});

it('preserves configured approved external document destinations', function () {
    $this->policies['terms_url'] = 'https://example.test/approved-terms';
    DB::table('billing_settings')->where('id', 1)->update(['configuration' => json_encode($this->policies)]);
    $this->get('/terms')->assertRedirect('https://example.test/approved-terms');
});
