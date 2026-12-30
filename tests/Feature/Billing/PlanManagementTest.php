<?php

use App\Models\Billing\Plan;
use App\Models\Billing\Registration;
use App\Models\User;
use App\Services\Billing\BillingConfiguration;
use Illuminate\Foundation\Testing\DatabaseMigrations;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;

uses(DatabaseMigrations::class);

beforeEach(function () {
    $this->withoutVite();
    DB::table('billing_settings')->insert(['id' => 1, 'configuration' => json_encode([
        'issuer_name' => 'TEST ONLY issuer', 'issuer_address' => 'TEST ONLY address', 'issuer_registration' => 'TEST-REG',
        'invoice_prefix' => 'TEST', 'payment_instructions' => 'TEST ONLY instructions', 'terms_content' => 'TEST ONLY terms',
        'privacy_content' => 'TEST ONLY privacy', 'policy_version' => 'test-v1', 'policies_approved' => true, 'tax_mode' => 'none', 'phone_required' => false,
    ]), 'next_invoice_number' => 1, 'created_at' => now(), 'updated_at' => now()]);
    $this->admin = User::factory()->create(['platform_admin' => true, 'platform_role' => 'super_admin']);
    $this->existing = Plan::create(['name' => 'TEST Existing', 'monthly_amount' => 60000, 'active' => true,
        'features' => array_fill_keys(BillingConfiguration::FEATURES, true), 'limits' => ['users' => 5, 'agents' => 4, 'branches' => 2]]);
    $this->payload = fn (array $overrides = []) => [
        'name' => 'TEST Seven Users', 'description' => '', 'terms' => '', 'monthly_amount' => 84000, 'yearly_amount' => null,
        'features' => array_fill_keys(BillingConfiguration::FEATURES, true), 'limits' => ['users' => 7, 'agents' => 6, 'branches' => 1], ...$overrides,
    ];
    $this->actingAs($this->admin)->withSession(['auth.password_confirmed_at' => time()]);
});

it('creates a plan with any user count as an unpublished draft', function () {
    $this->post('/platform/billing/plans', ($this->payload)())->assertRedirect()->assertSessionHas('success');
    $plan = Plan::where('name', 'TEST Seven Users')->sole();

    expect($plan->limits['users'])->toBe(7)
        ->and($plan->version)->toBe(1)
        ->and($plan->published)->toBeFalse()
        ->and($plan->active)->toBeFalse()
        // The Super Admin sees the draft; the public does not.
        ->and(app(BillingConfiguration::class)->catalogPlans()->pluck('id')->all())->toBe([$this->existing->id, $plan->id])
        ->and(app(BillingConfiguration::class)->publicPlans()->pluck('id')->all())->toBe([$this->existing->id]);
    $this->get('/platform/plans')->assertInertia(fn ($page) => $page->has('plans', 2));
    $this->get('/plans')->assertInertia(fn ($page) => $page->has('plans', 1));
    expect(DB::table('billing_audit_logs')->where('action', 'plan.created')->exists())->toBeTrue();
});

it('shows a plan on the public Plans page only after it is published', function () {
    $this->post('/platform/billing/plans', ($this->payload)())->assertRedirect();
    $plan = Plan::where('name', 'TEST Seven Users')->sole();

    $this->post("/platform/billing/plans/{$plan->id}/publish", ['published' => true, 'version' => 1])->assertRedirect()->assertSessionHas('success');
    $plan->refresh();
    expect($plan->published)->toBeTrue()->and($plan->active)->toBeTrue()->and($plan->version)->toBe(2);
    $this->get('/plans')->assertInertia(fn ($page) => $page->has('plans', 2)->where('plans.1.id', $plan->id));

    $this->post("/platform/billing/plans/{$plan->id}/publish", ['published' => false, 'version' => 2])->assertRedirect();
    $plan->refresh();
    // Unpublishing hides it but keeps it active, so existing buyers can still renew.
    expect($plan->published)->toBeFalse()->and($plan->active)->toBeTrue();
    $this->get('/plans')->assertInertia(fn ($page) => $page->has('plans', 1));
    $this->actingAs(User::factory()->create())->post('/plans/select', ['plan_id' => $plan->id, 'cycle' => 'monthly'])->assertStatus(422);
    expect(DB::table('billing_audit_logs')->whereIn('action', ['plan.published', 'plan.unpublished'])->count())->toBe(2);
});

it('refuses to publish an incomplete plan or a stale version', function () {
    $this->post('/platform/billing/plans', ($this->payload)(['monthly_amount' => null]))->assertRedirect();
    $plan = Plan::where('name', 'TEST Seven Users')->sole();

    $this->post("/platform/billing/plans/{$plan->id}/publish", ['published' => true, 'version' => 1])->assertSessionHasErrors('published');
    $this->post("/platform/billing/plans/{$plan->id}/publish", ['published' => true, 'version' => 9])->assertStatus(409);
    expect($plan->fresh()->published)->toBeFalse();
});

it('lists plans cheapest first, with unpriced drafts last', function () {
    foreach ([['TEST Mid', 84000, null], ['TEST Cheap', 30000, null], ['TEST Yearly only', null, 240000], ['TEST Unpriced', null, null]] as [$name, $monthly, $yearly]) {
        $this->post('/platform/billing/plans', ($this->payload)(['name' => $name, 'monthly_amount' => $monthly, 'yearly_amount' => $yearly]))->assertRedirect();
    }

    // The yearly-only plan works out at RM200 a month (240000 / 12), the cheapest of all.
    expect(app(BillingConfiguration::class)->catalogPlans()->pluck('name')->all())
        ->toBe(['TEST Yearly only', 'TEST Cheap', 'TEST Existing', 'TEST Mid', 'TEST Unpriced']);
    $this->get('/platform/plans')->assertInertia(fn ($page) => $page->where('plans.0.name', 'TEST Yearly only')->where('plans.4.name', 'TEST Unpriced'));

    $cheap = Plan::where('name', 'TEST Cheap')->sole();
    $this->post("/platform/billing/plans/{$cheap->id}/publish", ['published' => true, 'version' => 1])->assertRedirect();
    $this->get('/plans')->assertInertia(fn ($page) => $page->has('plans', 2)->where('plans.0.id', $cheap->id)->where('plans.1.id', $this->existing->id));
});

it('updates a plan and rejects stale versions', function () {
    $this->post('/platform/billing/plans/'.$this->existing->id, ($this->payload)(['version' => 1, 'name' => 'TEST Renamed']))->assertRedirect();
    $fresh = $this->existing->fresh();
    expect($fresh->name)->toBe('TEST Renamed')->and($fresh->version)->toBe(2);

    $this->post('/platform/billing/plans/'.$this->existing->id, ($this->payload)(['version' => 1]))->assertStatus(409);
    $this->delete('/platform/billing/plans/'.$this->existing->id, ['version' => 1])->assertStatus(409);
    expect(Plan::whereKey($this->existing->id)->exists())->toBeTrue();
});

it('keeps plans that had no display order hidden when the display order is removed', function () {
    $this->artisan('migrate:rollback', ['--step' => 1])->assertSuccessful();
    $hidden = (string) Str::uuid();
    DB::table('subscription_plans')->insert(['id' => $hidden, 'name' => 'TEST Internal', 'currency' => 'MYR', 'active' => false, 'published' => true,
        'public_slot' => null, 'version' => 1, 'features' => '{}', 'limits' => '{}', 'created_at' => now(), 'updated_at' => now()]);
    expect(DB::table('subscription_plans')->where('id', $this->existing->id)->value('public_slot'))->toBe(1);

    $this->artisan('migrate')->assertSuccessful();

    $plan = Plan::find($hidden);
    expect($plan->archived_at)->not->toBeNull()
        ->and($plan->published)->toBeFalse()
        ->and($this->existing->fresh()->archived_at)->toBeNull()
        ->and(app(BillingConfiguration::class)->catalogPlans()->pluck('id')->all())->toBe([$this->existing->id]);
});

it('permanently deletes a plan nobody has ordered', function () {
    $this->delete('/platform/billing/plans/'.$this->existing->id, ['version' => 1])->assertRedirect()->assertSessionHas('success', 'Plan deleted.');

    expect(Plan::whereKey($this->existing->id)->exists())->toBeFalse()
        ->and(DB::table('billing_audit_logs')->where('action', 'plan.deleted')->where('entity_id', $this->existing->id)->exists())->toBeTrue();
});

it('archives a plan that has orders instead of deleting it', function () {
    $buyer = User::factory()->create();
    Registration::create(['user_id' => $buyer->id, 'plan_id' => $this->existing->id, 'cycle' => 'monthly', 'company_name' => 'TEST ONLY workspace', 'legal_acceptance' => ['version' => 'test-v1']]);

    $this->delete('/platform/billing/plans/'.$this->existing->id, ['version' => 1])->assertRedirect();
    $archived = $this->existing->fresh();

    expect($archived)->not->toBeNull()
        ->and($archived->archived_at)->not->toBeNull()
        ->and($archived->published)->toBeFalse()
        ->and(app(BillingConfiguration::class)->publicPlans())->toBeEmpty()
        ->and(app(BillingConfiguration::class)->isPublic($archived))->toBeFalse()
        ->and(DB::table('billing_audit_logs')->where('action', 'plan.archived')->exists())->toBeTrue();
    $this->actingAs($buyer)->post('/plans/select', ['plan_id' => $archived->id, 'cycle' => 'monthly'])->assertStatus(422);
    // An archived plan can no longer be edited or deleted.
    $this->actingAs($this->admin)->post('/platform/billing/plans/'.$archived->id, ($this->payload)(['version' => $archived->version]))->assertNotFound();
    $this->delete('/platform/billing/plans/'.$archived->id, ['version' => $archived->version])->assertNotFound();
});

it('lists archived plans separately and unarchives them as unpublished drafts', function () {
    $this->existing->update(['archived_at' => now(), 'published' => false]);
    $this->get('/platform/plans')->assertInertia(fn ($page) => $page->has('plans', 0)->has('archivedPlans', 1)->where('archivedPlans.0.id', $this->existing->id));
    $this->get('/plans')->assertInertia(fn ($page) => $page->has('plans', 0)->missing('archivedPlans'));

    $this->post("/platform/billing/plans/{$this->existing->id}/unarchive", ['version' => 9])->assertStatus(409);
    expect($this->existing->fresh()->archived_at)->not->toBeNull();

    $this->post("/platform/billing/plans/{$this->existing->id}/unarchive", ['version' => 1])->assertRedirect()->assertSessionHas('success');
    $plan = $this->existing->fresh();
    expect($plan->archived_at)->toBeNull()
        ->and($plan->published)->toBeFalse()
        ->and($plan->active)->toBeTrue()
        ->and($plan->version)->toBe(2)
        ->and(DB::table('billing_audit_logs')->where('action', 'plan.unarchived')->where('entity_id', $plan->id)->exists())->toBeTrue();
    $this->get('/platform/plans')->assertInertia(fn ($page) => $page->has('plans', 1)->has('archivedPlans', 0));
    $this->get('/plans')->assertInertia(fn ($page) => $page->has('plans', 0));

    $this->post("/platform/billing/plans/{$plan->id}/publish", ['published' => true, 'version' => 2])->assertRedirect();
    $this->get('/plans')->assertInertia(fn ($page) => $page->has('plans', 1));
    // Only an archived plan can be unarchived.
    $this->post("/platform/billing/plans/{$plan->id}/unarchive", ['version' => 3])->assertNotFound();
});

it('tells the Plans page which plans have orders, so Delete is hidden for them', function () {
    $this->get('/platform/plans')->assertInertia(fn ($page) => $page->where('orderedPlanIds', []));
    Registration::create(['user_id' => User::factory()->create()->id, 'plan_id' => $this->existing->id, 'cycle' => 'monthly', 'company_name' => 'TEST ONLY workspace', 'legal_acceptance' => ['version' => 'test-v1']]);

    $this->get('/platform/plans')->assertInertia(fn ($page) => $page->where('orderedPlanIds', [$this->existing->id]));
});

it('restricts unarchiving to a Super Admin who has confirmed their password', function () {
    $this->existing->update(['archived_at' => now(), 'published' => false]);
    $url = "/platform/billing/plans/{$this->existing->id}/unarchive";
    $this->actingAs(User::factory()->create())->post($url, ['version' => 1])->assertForbidden();
    $this->actingAs($this->admin)->withSession(['auth.password_confirmed_at' => null])
        ->post($url, ['version' => 1])->assertRedirectContains('confirm-password');

    expect($this->existing->fresh()->archived_at)->not->toBeNull();
});

it('restricts plan deletion to a Super Admin who has confirmed their password', function () {
    $this->actingAs(User::factory()->create())->delete('/platform/billing/plans/'.$this->existing->id, ['version' => 1])->assertForbidden();
    $this->actingAs($this->admin)->withSession(['auth.password_confirmed_at' => null])
        ->delete('/platform/billing/plans/'.$this->existing->id, ['version' => 1])->assertRedirectContains('confirm-password');

    expect(Plan::whereKey($this->existing->id)->exists())->toBeTrue();
});
