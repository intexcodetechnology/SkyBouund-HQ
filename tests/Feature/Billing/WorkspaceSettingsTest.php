<?php

use App\Models\Billing\Invoice;
use App\Models\Billing\Payment;
use App\Models\Billing\Plan;
use App\Models\Billing\Subscription;
use App\Models\User;
use App\Services\Billing\BillingConfiguration;
use App\Services\Billing\PayFirstService;
use App\Services\Billing\SubscriberBilling;
use Database\Seeders\WorkspacePermissionSeeder;
use Illuminate\Foundation\Testing\DatabaseMigrations;
use Illuminate\Http\UploadedFile;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Storage;
use Illuminate\Support\Str;

uses(DatabaseMigrations::class);
beforeEach(function () {
    $this->withoutVite();
    config(['billing.dummy_enabled' => true, 'mail.default' => 'log']);
    $this->actor = User::factory()->create();
    $this->org = (string) Str::uuid();
    $this->branch = (string) Str::uuid();
    DB::table('organisations')->insert(['id' => $this->org, 'name' => 'TEST Billing Workspace', 'workspace_status' => 'ready']);
    DB::table('branches')->insert(['id' => $this->branch, 'organisation_id' => $this->org, 'name' => 'Headquarters']);
    DB::table('organisation_members')->insert(['organisation_id' => $this->org, 'user_id' => $this->actor->id, 'is_admin' => true, 'active' => true]);
    DB::table('branch_memberships')->insert(['organisation_id' => $this->org, 'branch_id' => $this->branch, 'user_id' => $this->actor->id, 'active' => true]);
    (new WorkspacePermissionSeeder)->run();
    setPermissionsTeamId($this->org);
    $this->actor->assignRole('organization_admin');
    setPermissionsTeamId(null);
    $configuration = ['issuer_name' => 'TEST issuer', 'issuer_address' => 'TEST address', 'issuer_registration' => 'TEST', 'invoice_prefix' => 'TEST', 'payment_instructions' => 'No real payments', 'tax_mode' => 'none', 'terms_content' => 'TEST terms', 'privacy_content' => 'TEST privacy', 'policies_approved' => true, 'policy_version' => 'test-billing-v1'];
    DB::table('billing_settings')->insert(['id' => 1, 'configuration' => json_encode($configuration), 'next_invoice_number' => 1]);
    $this->plan = Plan::create(['name' => 'TEST Billing Plan', 'public_slot' => 1, 'active' => true, 'monthly_amount' => 12345, 'yearly_amount' => 120000, 'features' => array_fill_keys(BillingConfiguration::FEATURES, true), 'limits' => ['users' => 5, 'agents' => 3, 'branches' => 2]]);
    $this->details = ['name' => $this->actor->name, 'email' => $this->actor->email, 'company' => 'TEST Original Company', 'address' => 'TEST Original Address', 'registration_number' => 'TEST-REG'];
    DB::table('workspace_settings')->insert(['organisation_id' => $this->org, 'settings' => json_encode(['company_name' => 'TEST Billing Workspace', 'billing' => $this->details])]);
    $this->order = Subscription::create(['buyer_id' => $this->actor->id, 'organisation_id' => $this->org, 'plan_id' => $this->plan->id, 'cycle' => 'monthly', 'status' => 'active', 'payment_mode' => 'dummy', 'snapshot' => ['name' => $this->plan->name, 'currency' => 'MYR', 'subtotal' => 12345, 'tax' => 0, 'total' => 12345, 'tax_mode' => 'none', 'issuer' => $configuration, 'features' => $this->plan->features, 'limits' => $this->plan->limits, 'payment_instructions' => 'TEST'], 'billing_details' => $this->details, 'period_start' => now()->subDay(), 'period_end' => now()->addMonth(), 'activated_at' => now()]);
    $this->payment = Payment::create(['subscription_id' => $this->order->id, 'provider' => 'dummy', 'payment_method' => 'dummy_card', 'status' => 'paid', 'amount' => 12345, 'currency' => 'MYR', 'submitted_reference' => 'TEST-ORIGINAL', 'verified_reference' => 'TEST-PAID-'.Str::uuid(), 'verified_at' => now()]);
    $this->invoice = Invoice::create(['number' => 'TEST-ORIGINAL-INVOICE', 'organisation_id' => $this->org, 'subscription_id' => $this->order->id, 'payment_id' => $this->payment->id, 'issued_at' => now(), 'document' => ['test_document' => true, 'billing' => $this->details, 'pricing' => $this->order->snapshot, 'cycle' => 'monthly', 'period_start' => now()->subDay()->toIso8601String(), 'period_end' => now()->addMonth()->toIso8601String(), 'payment_reference' => $this->payment->verified_reference]]);
    $this->actingAs($this->actor);
    $this->settings = fn () => app(SubscriberBilling::class)->state($this->org);
    $this->addCards = function () {
        foreach (['demo-card-a', 'demo-card-b'] as $profile) {
            $this->post('/billing/organisations/'.$this->org.'/payment-methods', ['action' => 'add', 'profile' => $profile])->assertRedirect();
        }
    };
    $this->renewal = fn () => app(PayFirstService::class)->create($this->plan, 'monthly', $this->details, $this->actor);
    $this->pay = function ($order, $extra = []) {
        return $this->post('/checkout/'.$order->id.'/payment', array_replace(['payment_method' => 'dummy_card', 'test_profile' => 'skybound_synthetic_card_v1', 'scenario' => 'paid'], $extra));
    };
});

it('persists workspace organization and regional preferences without replacing billing or exposing another workspace', function () {
    $this->get('/system-settings')->assertOk()->assertInertia(fn ($page) => $page->component('system-settings/index')->where('revision', 0));
    $this->post('/system-settings/organization', ['revision' => 0, 'name' => 'TEST Renamed Workspace', 'email' => 'office@example.test', 'phone' => '+60123456789', 'address' => 'TEST Address'])->assertRedirect();
    expect(DB::table('organisations')->where('id', $this->org)->value('name'))->toBe('TEST Renamed Workspace');
    $state = json_decode(DB::table('workspace_settings')->where('organisation_id', $this->org)->value('settings'), true);
    expect($state['billing'])->toEqual($this->details);
    $this->post('/system-settings/regional', ['revision' => 1, 'timezone' => 'Asia/Kuala_Lumpur', 'date_format' => 'YYYY-MM-DD', 'time_format' => '12', 'days' => ['Sat', 'Sun'], 'start' => '10:00', 'end' => '17:00', 'currency' => 'MYR'])->assertRedirect();
    $this->get('/system-settings/regional')->assertInertia(fn ($page) => $page->where('preferences.regional.days', ['Sat', 'Sun'])->where('preferences.regional.date_format', 'YYYY-MM-DD'));
    $this->post('/system-settings/organization', ['revision' => 0, 'name' => 'Stale name'])->assertSessionHasErrors('revision');
    $this->post('/system-settings/organization', ['revision' => 2, 'name' => 'Invalid', 'phone' => '123'])->assertSessionHasErrors('phone');
    $this->post('/system-settings/organization', ['revision' => 2, 'name' => 'Invalid', 'organisation_id' => (string) Str::uuid()])->assertSessionHasErrors('organisation_id');
});
it('enforces branch capacity ownership and inactive branch access', function () {
    $this->post('/system-settings/branches', ['revision' => 0, 'name' => 'TEST Second Branch', 'address' => 'TEST', 'contact' => 'TEST', 'active' => true])->assertRedirect();
    $branch = DB::table('branches')->where('organisation_id', $this->org)->where('name', 'TEST Second Branch')->first();
    expect($branch)->not->toBeNull();
    expect(DB::table('branch_memberships')->where('branch_id', $branch->id)->where('user_id', $this->actor->id)->exists())->toBeTrue();
    $this->post('/workspace/branch', ['branch_id' => $branch->id, 'return_to' => 'workspace-settings'])->assertRedirect('/system-settings/branches');
    $this->post('/workspace/branch', ['branch_id' => $this->branch])->assertRedirect('/dashboard');
    $this->post('/system-settings/branches', ['revision' => 1, 'name' => 'Over Limit', 'active' => true])->assertSessionHasErrors('name');
    $this->post('/system-settings/branches', ['revision' => 1, 'id' => (string) Str::uuid(), 'name' => 'Foreign', 'active' => true])->assertNotFound();
    $this->withSession(['active_branch_id' => $this->branch])->post('/system-settings/branches', ['revision' => 1, 'id' => $this->branch, 'name' => 'Headquarters', 'active' => false])->assertSessionHasErrors('active');
    $this->withSession(['active_branch_id' => $this->branch])->post('/system-settings/branches', ['revision' => 1, 'id' => $branch->id, 'name' => 'TEST Renamed Branch', 'active' => false])->assertRedirect();
    $this->withSession(['active_branch_id' => $branch->id])->get('/system-settings')->assertInertia(fn ($page) => $page->where('activeBranch', $this->branch));
    $this->post('/workspace/branch', ['branch_id' => $branch->id])->assertForbidden();
});
it('stores only validated private workspace logos behind authorized access', function () {
    Storage::fake('local');
    $png = base64_decode('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+jF1sAAAAASUVORK5CYII=');
    $file = UploadedFile::fake()->createWithContent('logo.png', $png);
    $this->post('/system-settings/organization', ['revision' => 0, 'name' => 'TEST Logo Workspace', 'logo_file' => $file])->assertSessionHasNoErrors();
    $this->get('/system-settings/logo')->assertOk()->assertHeader('X-Content-Type-Options', 'nosniff');
    $svg = UploadedFile::fake()->createWithContent('logo.svg', '<svg xmlns="http://www.w3.org/2000/svg"/>');
    $this->post('/system-settings/organization', ['revision' => 1, 'name' => 'TEST Logo Workspace', 'logo_file' => $svg])->assertSessionHasErrors('logo_file');
    $this->post('/system-settings/organization', ['revision' => 1, 'name' => 'TEST Logo Workspace', 'remove_logo' => true])->assertSessionHasNoErrors();
    $this->get('/system-settings/logo')->assertNotFound();
});
it('connects products and scoped templates to customer and calling workspaces and never enables unfinished delivery', function () {
    $this->post('/products', ['name' => 'TEST Catalog Product', 'model_code' => 'TEST_MODEL', 'category' => 'TEST Category', 'monthly_price' => 0, 'contract_months' => 24, 'is_active' => true])->assertRedirect();
    $this->get('/customers')->assertInertia(fn ($page) => $page->where('catalogProducts.0.name', 'TEST Catalog Product')->where('catalogProducts.0.contract_months', 24));
    $this->post('/system-settings/whatsapp', ['revision' => 0, 'title' => 'TEST Introduction', 'category' => 'introduction', 'body' => 'Hi {{customer_name}} from {{agent_name}}, here is {{product_name}} at {{ product_price }}: {{ product_details }}'])->assertRedirect();
    $this->get('/auto-dialing')->assertInertia(fn ($page) => $page->where('whatsapp.templates.0.title', 'TEST Introduction'));
    $this->post('/system-settings/whatsapp', ['revision' => 1, 'title' => 'Invalid', 'category' => 'introduction', 'body' => '{{private_secret}}'])->assertSessionHasErrors('body');
    $this->post('/system-settings/whatsapp', ['revision' => 1, 'id' => (string) Str::uuid(), 'title' => 'Foreign', 'category' => 'introduction', 'body' => 'TEST'])->assertNotFound();
    $data = ['revision' => 1, 'tasks' => true, 'follow_up' => false, 'callback' => true, 'overdue' => true, 'expiry' => true, 'email' => false, 'in_app' => false];
    $this->post('/system-settings/notifications', $data)->assertRedirect();
    $this->post('/system-settings/notifications', [...$data, 'revision' => 2, 'email' => true])->assertSessionHasErrors('email');
    $this->post('/system-settings/calling', ['revision' => 2, 'mode' => 'manual', 'retry_minutes' => 30, 'max_attempts' => 3, 'start' => '09:00', 'end' => '18:00', 'outcomes' => ['new', 'callback'], 'respect_dnc' => false])->assertSessionHasErrors('respect_dnc');
    $this->get('/system-settings/not-real')->assertNotFound();
    $this->get('/platform/configuration')->assertForbidden();
    $outsider = User::factory()->create();
    $this->actingAs($outsider)->get('/system-settings')->assertForbidden();
});
