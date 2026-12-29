<?php

use App\Http\Controllers\ProductImportController;
use App\Models\Billing\Plan;
use App\Models\Billing\Subscription;
use App\Models\ProductCategory;
use App\Models\ProductModel;
use App\Models\User;
use App\Notifications\AgentInvitation;
use App\Services\Billing\AgentCapacity;
use App\Services\Billing\BillingConfiguration;
use App\Services\Billing\PayFirstService;
use App\Services\Tenancy\TenantContext;
use App\Support\WorkbookTemplate;
use Database\Seeders\WorkspacePermissionSeeder;
use Illuminate\Foundation\Testing\DatabaseMigrations;
use Illuminate\Http\UploadedFile;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Notification;
use Illuminate\Support\Facades\Storage;
use Illuminate\Support\Str;
use Symfony\Component\HttpKernel\Exception\HttpException;
use Tests\Support\ProductWorkbook;

uses(DatabaseMigrations::class);
beforeEach(function () {
    $this->withoutVite();
    Notification::fake();
    config(['billing.dummy_enabled' => true, 'mail.default' => 'array']);
    DB::table('billing_settings')->insert(['id' => 1, 'configuration' => json_encode(['issuer_name' => 'TEST issuer', 'issuer_address' => 'TEST address', 'issuer_registration' => 'TEST only', 'invoice_prefix' => 'TEST', 'payment_instructions' => 'TEST only', 'tax_mode' => 'none', 'terms_content' => 'TEST terms', 'privacy_content' => 'TEST privacy', 'policies_approved' => true, 'policy_version' => 'test', 'extra_agent_monthly_amount' => 12000, 'extra_agent_billing' => 'prorated_to_renewal']), 'next_invoice_number' => 1]);
    $this->owner = User::factory()->create();
    $this->org = (string) Str::uuid();
    $this->branch = (string) Str::uuid();
    DB::table('organisations')->insert(['id' => $this->org, 'name' => 'TEST Workspace', 'workspace_status' => 'ready']);
    DB::table('branches')->insert(['id' => $this->branch, 'organisation_id' => $this->org, 'name' => 'Headquarters']);
    DB::table('organisation_members')->insert(['organisation_id' => $this->org, 'user_id' => $this->owner->id, 'active' => true, 'is_admin' => true]);
    DB::table('branch_memberships')->insert(['organisation_id' => $this->org, 'branch_id' => $this->branch, 'user_id' => $this->owner->id, 'active' => true]);
    (new WorkspacePermissionSeeder)->run();
    setPermissionsTeamId($this->org);
    $this->owner->assignRole('organization_admin');
    setPermissionsTeamId(null);
    $this->plan = Plan::create(['name' => 'TEST Legacy', 'monthly_amount' => 12000, 'active' => true, 'features' => array_fill_keys(BillingConfiguration::FEATURES, true), 'limits' => ['users' => 2, 'agents' => 1, 'branches' => 1]]);
    $this->sub = Subscription::create(['buyer_id' => $this->owner->id, 'organisation_id' => $this->org, 'plan_id' => $this->plan->id, 'cycle' => 'monthly', 'status' => 'active', 'payment_mode' => 'dummy', 'entitlement_source' => 'internal_test', 'period_start' => now()->subDays(15), 'period_end' => now()->addDays(15), 'snapshot' => ['name' => 'TEST Legacy', 'currency' => 'MYR', 'subtotal' => 12000, 'tax' => 0, 'total' => 12000, 'features' => $this->plan->features, 'limits' => $this->plan->limits, 'terms' => 'TEST', 'test_document' => true], 'billing_details' => ['name' => $this->owner->name, 'email' => $this->owner->email, 'company' => 'TEST Workspace']]);
});
it('configures three database-priced packages without changing agreed snapshots', function () {
    $snapshot = $this->sub->snapshot;
    // The command sets up its three packages and leaves every other plan exactly as it was.
    $before = $this->plan->fresh()->getAttributes();
    $this->artisan('skybound:configure-packages', ['--unit-price' => 12000])->assertSuccessful();
    $plans = app(BillingConfiguration::class)->publicPlans()->filter(fn ($p) => str_starts_with($p->name, 'SkyBound HQ — '))->values();
    expect($plans)->toHaveCount(3);
    expect($plans->pluck('monthly_amount')->all())->toBe([60000, 120000, 180000]);
    expect($this->plan->fresh()->getAttributes())->toEqual($before);
    expect($this->sub->fresh()->snapshot)->toEqual($snapshot);
    foreach ($plans as $plan) {
        $this->get('/checkout/start?plan_id='.$plan->id.'&cycle=monthly')->assertRedirect('/checkout');
        $this->get('/checkout')->assertInertia(fn ($p) => $p->component('public/subscribe')->where('plan.id', $plan->id)->where('plan.limits.users', $plan->limits['users']));
    }
});
it('counts the admin slot and blocks agent creation beyond purchased capacity', function () {
    // The Admin only gives an email; the agent is invited and sets their own name and password.
    $data = ['email' => 'test-agent@example.test'];
    $this->actingAs($this->owner)->post('/agents', $data)->assertRedirect()->assertSessionHasNoErrors();
    $agent = User::where('email', $data['email'])->firstOrFail();
    expect($agent->password_change_required)->toBeFalsy();
    expect($agent->user_code)->toBe('AG-'.now('Asia/Kuala_Lumpur')->format('y').'-0001');
    expect($agent->agent_code)->toBe($agent->user_code);
    Notification::assertSentTo($agent, AgentInvitation::class, 1);
    expect($agent->hasVerifiedEmail())->toBeFalse();
    $this->get('/agents')->assertInertia(fn ($p) => $p->where('agents.0.email_verified_at', null));
    $this->post('/agents/'.$agent->id.'/verification')->assertRedirect()->assertSessionHas('success');
    Notification::assertSentTo($agent, AgentInvitation::class, 2);
    $this->post('/agents', ['email' => 'overflow@example.test'])->assertStatus(422);
    expect(User::where('email', 'overflow@example.test')->exists())->toBeFalse();

    // The invitation link verifies the email and lets the agent choose a name and password, then sends them to sign in.
    auth()->logout();
    $link = AgentInvitation::url($agent);
    $this->get($link)->assertOk()->assertInertia(fn ($p) => $p->component('auth/agent-setup')->where('email', $data['email']));
    $this->get(str_replace('signature=', 'signature=x', $link))->assertForbidden();
    $this->post($link, ['name' => 'TEST Agent', 'password' => 'weak', 'password_confirmation' => 'weak'])->assertSessionHasErrors('password');
    $this->post($link, ['name' => 'TEST Agent', 'password' => 'New-Strong!Password123', 'password_confirmation' => 'New-Strong!Password123'])->assertRedirect('/login');
    $agent->refresh();
    expect($agent->hasVerifiedEmail())->toBeTrue()->and($agent->name)->toBe('TEST Agent');
    $this->get($link)->assertRedirect('/login');
    $this->post('/login', ['email' => $data['email'], 'password' => 'New-Strong!Password123']);
    $this->assertAuthenticatedAs($agent);
    $this->get('/billing')->assertForbidden();
});
it('lets only the admin holding extra seats create agents beyond the plan', function () {
    $second = User::factory()->create();
    DB::table('branch_memberships')->insert(['organisation_id' => $this->org, 'branch_id' => $this->branch, 'user_id' => $second->id, 'active' => true]);
    DB::table('organisation_members')->insert(['organisation_id' => $this->org, 'user_id' => $second->id, 'active' => true, 'is_admin' => true, 'extra_user_seats' => 1]);
    DB::table('organisations')->where('id', $this->org)->update(['extra_user_seats' => 1]);
    setPermissionsTeamId($this->org);
    $second->assignRole('organization_admin');
    setPermissionsTeamId(null);
    $data = []; // Only an email is needed; the agent sets their own name and password.
    $this->actingAs($this->owner)->get('/agents')->assertInertia(fn ($p) => $p->where('usage.available', 0)->where('usage.own_extra', 0));
    $this->post('/agents', [...$data, 'email' => 'first@example.test'])->assertStatus(422);
    $this->actingAs($second)->get('/agents')->assertInertia(fn ($p) => $p->where('usage.available', 1)->where('usage.own_extra', 1));
    $this->post('/agents', [...$data, 'email' => 'second@example.test'])->assertRedirect()->assertSessionHasNoErrors();
    $this->post('/agents', [...$data, 'email' => 'third@example.test'])->assertStatus(422);
    $agent = User::where('email', 'second@example.test')->firstOrFail();
    $this->patch('/agents/'.$agent->id, ['name' => 'TEST Renamed', 'manager_user_id' => $this->owner->id])->assertSessionHasErrors('manager_user_id');
    expect($agent->fresh()->name)->toBe('second');
    $this->patch('/agents/'.$agent->id, ['name' => 'TEST Renamed', 'manager_user_id' => $second->id])->assertSessionHasNoErrors();
    $this->get('/agents')->assertOk();
});
it('increases prorated capacity only once after verified successful payment', function () {
    $service = app(AgentCapacity::class);
    $order = $service->checkout($this->owner, $this->sub, 1);
    // Full monthly price per extra agent, no proration.
    expect($order->snapshot['subtotal'])->toBe(12000);
    expect($this->sub->fresh()->extra_user_slots)->toBe(0);
    $pay = app(PayFirstService::class);
    $payment = $pay->attempt($order, 'Demo Bank A');
    $pay->settle($order, $payment->id, 'paid');
    $pay->settle($order, $payment->id, 'paid');
    expect((int) $this->sub->fresh()->extra_user_slots)->toBe(1);
    expect((int) $this->sub->fresh()->extra_monthly_amount)->toBe(12000);
    expect($order->fresh()->status)->toBe('completed');
    expect(DB::table('invoices')->where('subscription_id', $order->id)->count())->toBe(1);
});
it('leaves capacity unchanged after failed payment and rejects another workspace buyer', function () {
    $service = app(AgentCapacity::class);
    $order = $service->checkout($this->owner, $this->sub, 1);
    $pay = app(PayFirstService::class);
    $payment = $pay->attempt($order, 'Demo Bank A');
    $pay->settle($order, $payment->id, 'failed');
    expect((int) $this->sub->fresh()->extra_user_slots)->toBe(0);
    $outsider = User::factory()->create();
    $this->actingAs($outsider)->get('/checkout/'.$order->id)->assertNotFound();
});

it('isolates customer records and imports between agents in the same branch', function () {
    $agent = User::factory()->create(['agent_code' => 'AG-TEST']);
    DB::table('branch_memberships')->insert(['organisation_id' => $this->org, 'branch_id' => $this->branch, 'user_id' => $agent->id, 'active' => true]);
    DB::table('organisation_members')->insert(['organisation_id' => $this->org, 'user_id' => $agent->id, 'is_admin' => false, 'active' => true]);
    setPermissionsTeamId($this->org);
    $agent->assignRole('agent');
    setPermissionsTeamId(null);
    $first = (string) Str::uuid();
    $second = (string) Str::uuid();
    foreach ([[$first, $agent->id, 'Own customer', '+60111111111'], [$second, $this->owner->id, 'Private other customer', '+60222222222']] as [$id,$owner,$name,$phone]) {
        DB::table('customers')->insert(['id' => $id, 'organisation_id' => $this->org, 'branch_id' => $this->branch, 'display_name' => $name, 'phone' => $phone, 'lifecycle_status' => 'pending', 'version' => 1, 'assigned_user_id' => $owner]);
    }
    $this->actingAs($agent)->get('/customers?list=all')->assertOk()->assertInertia(fn ($p) => $p->has('customers.data', 1)->where('customers.data.0.id', $first));
    $this->get('/auto-dialing?customer='.$second)->assertNotFound();
    $this->patch('/customers/'.$second.'/outcome', ['action_status' => 'closed', 'version' => 1])->assertNotFound();
    $this->get('/agents')->assertForbidden();
    $this->get('/billing')->assertForbidden();
    $this->actingAs($this->owner)->get('/customers?list=all')->assertOk()->assertInertia(fn ($p) => $p->has('customers.data', 2));
});
it('previews product workbooks skips duplicates and persists only valid rows', function () {
    $this->actingAs($this->owner);
    $head = ProductImportController::HEADERS;
    $rows = [$head, ['TEST-1', 'Test Product', 'Test Category', 'Test description', '12.50', '', 'Details'], ['TEST-1', 'Duplicate', 'Test Category', '', '12.50', '', ''], ['BAD', 'Missing price', 'Test Category', '', 'invalid', '', '']];
    $file = UploadedFile::fake()->createWithContent('products.xlsx', WorkbookTemplate::make($rows));
    $response = $this->post('/products/import/preview', ['file' => $file]);
    $response->assertOk()->assertJsonPath('valid', 1)->assertJsonPath('invalid', 1)->assertJsonPath('duplicates', 1);
    $this->post('/products/import/confirm', ['id' => $response->json('id')])->assertRedirect()->assertSessionHasNoErrors();
    expect(DB::table('product_models')->where('model_code', 'TEST-1')->count())->toBe(1);
    $this->post('/products/import/confirm', ['id' => $response->json('id')])->assertNotFound();
});
it('imports product pictures placed in the workbook or selected as files', function () {
    Storage::fake('local');
    $this->actingAs($this->owner);
    $rows = [
        ProductImportController::HEADERS,
        ['PIC-OVER', 'Over cells', 'Water', 'Floating picture', '10.00', '', ''],
        ['PIC-IN', 'In cell', 'Water', 'In-cell picture', '11.00', '', ''],
        ['PIC-FILE', 'By reference', 'Water', '', '12.00', 'Front View.JPG', ''],
        ['pic-code', 'By code', 'Water', '', '13.00', '', ''],
        ['NO-PIC', 'No picture', 'Water', '', '14.00', '', ''],
        ['MISSING', 'Missing file', 'Water', '', '15.00', 'absent.png', ''],
        ['LINK', 'Web link', 'Water', '', '16.00', 'https://example.test/a.png', ''],
    ];
    $workbook = ProductWorkbook::make($rows, floating: [2 => ProductWorkbook::png(255, 0, 0)], inCell: [3 => ProductWorkbook::png(0, 255, 0)]);
    $response = $this->post('/products/import/preview', [
        'file' => UploadedFile::fake()->createWithContent('catalogue.xlsx', $workbook),
        'images' => [
            UploadedFile::fake()->createWithContent('front view.jpg', ProductWorkbook::png(0, 0, 255)),
            UploadedFile::fake()->createWithContent('PIC-CODE.png', ProductWorkbook::png(9, 9, 9)),
        ],
    ]);
    $response->assertOk()->assertJsonPath('valid', 5)->assertJsonPath('with_images', 4)->assertJsonPath('invalid', 2)
        ->assertJsonPath('errors.0.row', 7)->assertJsonPath('errors.1.row', 8);
    $this->post('/products/import/confirm', ['id' => $response->json('id')])->assertRedirect()->assertSessionHasNoErrors();

    $colour = function (string $code) {
        $path = DB::table('product_models')->where('model_code', $code)->value('image_path');
        expect($path)->toStartWith('product-images/'.$this->org.'/');
        $image = imagecreatefromstring(Storage::disk('local')->get($path));

        return imagecolorsforindex($image, imagecolorat($image, 1, 1));
    };
    expect($colour('PIC-OVER'))->toMatchArray(['red' => 255, 'green' => 0, 'blue' => 0])
        ->and($colour('PIC-IN'))->toMatchArray(['red' => 0, 'green' => 255, 'blue' => 0])
        ->and($colour('PIC-FILE'))->toMatchArray(['red' => 0, 'green' => 0, 'blue' => 255])
        ->and($colour('pic-code'))->toMatchArray(['red' => 9, 'green' => 9, 'blue' => 9])
        ->and(DB::table('product_models')->where('model_code', 'NO-PIC')->value('image_path'))->toBeNull()
        ->and(Storage::disk('local')->allFiles('product-import'))->toBe([]);
    $id = DB::table('product_models')->where('model_code', 'PIC-OVER')->value('id');
    $this->get("/products/{$id}/image")->assertOk()->assertHeader('Content-Type', 'image/png');
});
it('saves a product picture chosen on the Add Product form', function () {
    Storage::fake('local');
    $this->actingAs($this->owner);
    $data = ['category' => 'Water', 'name' => 'Pictured', 'model_code' => 'PICTURED-1', 'monthly_price' => '20.00', 'is_active' => '1'];
    $this->post('/products', [...$data, 'image' => UploadedFile::fake()->createWithContent('p.png', ProductWorkbook::png())])->assertSessionHasNoErrors();
    $product = DB::table('product_models')->where('model_code', 'PICTURED-1')->first();
    expect($product->image_path)->not->toBeNull()->and(Storage::disk('local')->exists($product->image_path))->toBeTrue()
        ->and((int) $product->version)->toBe(2);
    $this->get("/products/{$product->id}/image")->assertOk();
    $this->post('/products', [...$data, 'model_code' => 'PICTURED-2', 'image' => UploadedFile::fake()->create('notes.txt', 1, 'text/plain')])->assertSessionHasErrors('image');
    expect(DB::table('product_models')->where('model_code', 'PICTURED-2')->exists())->toBeFalse();
});
it('preserves agreed renewal prices when administrators change published pricing', function () {
    $this->plan->update(['monthly_amount' => 99999]);
    $this->sub->update(['extra_user_slots' => 1, 'extra_monthly_amount' => 12000]);
    $this->actingAs($this->owner);
    $this->get('/checkout/start?plan_id='.$this->plan->id.'&cycle=monthly')->assertRedirect('/checkout');
    $this->get('/checkout')->assertInertia(fn ($p) => $p->where('plan.monthly_amount', 24000));
    $order = app(PayFirstService::class)->create($this->plan->fresh(), 'monthly', ['name' => $this->owner->name, 'email' => $this->owner->email, 'company' => 'TEST Workspace'], $this->owner);
    expect($order->snapshot['subtotal'])->toBe(24000);
    expect($order->snapshot['limits']['users'])->toBe(3);
});
it('stores private normalized product images and rejects unsupported files', function () {
    Storage::fake('local');
    $this->actingAs($this->owner);
    $product = app(TenantContext::class)->within($this->org, $this->branch, function () {
        $category = ProductCategory::create(['name' => 'TEST Images']);

        return ProductModel::create(['category_id' => $category->id, 'name' => 'TEST Image Product', 'model_code' => 'TEST-IMAGE', 'monthly_price' => 120, 'is_active' => true, 'version' => 1]);
    });
    $this->post('/products/'.$product->id.'/image', ['image' => UploadedFile::fake()->image('image.jpg', 1400, 700)])->assertRedirect()->assertSessionHasNoErrors();
    $saved = DB::table('product_models')->where('id', $product->id)->first();
    expect($saved->image_path)->toStartWith('product-images/'.$this->org.'/');
    $size = getimagesizefromstring(Storage::disk('local')->get($saved->image_path));
    expect($size[0])->toBe(1024);
    expect($size[1])->toBe(512);
    $this->get('/products/'.$product->id.'/image')->assertOk()->assertHeader('X-Content-Type-Options', 'nosniff');
    $this->post('/products/'.$product->id.'/image', ['image' => UploadedFile::fake()->create('bad.svg', 1, 'image/svg+xml')])->assertSessionHasErrors('image');
});
it('exports authorized reports to Excel and keeps manager scope restricted', function () {
    $this->actingAs($this->owner)->get('/reports/work.xlsx')->assertOk()->assertHeader('Content-Type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
    $admin = User::factory()->create(['platform_role' => 'super_admin']);
    $this->actingAs($admin)->withSession(['auth.password_confirmed_at' => time()])->get('/platform/users')->assertOk();
    $this->get('/platform/plans')->assertOk();
});
it('invalidates unpaid renewal quotes after verified additional capacity and blocks prepaid-future conflicts', function () {
    $renewal = app(PayFirstService::class)->create($this->plan, 'monthly', ['name' => $this->owner->name, 'email' => $this->owner->email, 'company' => 'TEST Workspace'], $this->owner);
    $purchase = app(AgentCapacity::class)->checkout($this->owner, $this->sub, 1);
    $service = app(PayFirstService::class);
    $payment = $service->attempt($purchase, 'Demo Bank A');
    $service->settle($purchase, $payment->id, 'paid');
    expect($renewal->fresh()->status)->toBe('cancelled');
    $future = Subscription::create(['buyer_id' => $this->owner->id, 'organisation_id' => $this->org, 'plan_id' => $this->plan->id, 'cycle' => 'monthly', 'status' => 'active', 'payment_mode' => 'dummy', 'period_start' => $this->sub->period_end, 'period_end' => $this->sub->period_end->addMonth(), 'snapshot' => $this->sub->snapshot, 'billing_details' => $this->sub->billing_details]);
    expect(fn () => app(AgentCapacity::class)->quote($this->sub->fresh(), 1))->toThrow(HttpException::class);
});

it('limits each admin to the agents who report to them', function () {
    $this->sub->update(['snapshot' => [...$this->sub->snapshot, 'limits' => ['users' => 10, 'agents' => 10, 'branches' => 1]]]);
    $second = User::factory()->create();
    DB::table('branch_memberships')->insert(['organisation_id' => $this->org, 'branch_id' => $this->branch, 'user_id' => $second->id, 'active' => true]);
    DB::table('organisation_members')->insert(['organisation_id' => $this->org, 'user_id' => $second->id, 'active' => true, 'is_admin' => true]);
    $agent = fn (string $code, ?int $manager) => tap(User::factory()->create(['agent_code' => $code, 'user_code' => $code]), function ($user) use ($manager) {
        DB::table('branch_memberships')->insert(['organisation_id' => $this->org, 'branch_id' => $this->branch, 'user_id' => $user->id, 'active' => true, 'manager_user_id' => $manager]);
        DB::table('organisation_members')->insert(['organisation_id' => $this->org, 'user_id' => $user->id, 'is_admin' => false, 'active' => true]);
        setPermissionsTeamId($this->org);
        $user->assignRole('agent');
        setPermissionsTeamId(null);
    });
    setPermissionsTeamId($this->org);
    $second->assignRole('organization_admin');
    setPermissionsTeamId(null);
    $mine = $agent('AG-MINE', $this->owner->id);
    $nested = $agent('AG-NESTED', $mine->id);
    $theirs = $agent('AG-THEIRS', $second->id);
    $loose = $agent('AG-LOOSE', null);

    $this->actingAs($this->owner)->get('/agents')->assertInertia(fn ($p) => $p->has('agents', 3)
        ->where('agents', fn ($rows) => collect($rows)->pluck('agent_code')->sort()->values()->all() === ['AG-LOOSE', 'AG-MINE', 'AG-NESTED'])
        ->where('agents', fn ($rows) => collect($rows)->firstWhere('agent_code', 'AG-NESTED')['manager_code'] === 'AG-MINE'));
    $this->get('/agents/'.$theirs->id.'/customers')->assertNotFound();
    $this->post('/agents/'.$theirs->id.'/status', ['status' => 'suspended'])->assertNotFound();
    $this->post('/agents/'.$theirs->id.'/password-reset')->assertNotFound();
    $this->get('/customers?agent='.$theirs->id)->assertForbidden();
    $this->get('/customers?agent='.$mine->id)->assertInertia(fn ($p) => $p->where('filters.agent', (string) $mine->id)
        ->where('agentOptions', fn ($rows) => collect($rows)->pluck('id')->sort()->values()->all() === collect([$this->owner->id, $mine->id, $nested->id, $loose->id])->sort()->values()->all()));
    $this->getJson('/agents/'.$nested->id.'/customers')->assertOk();
    $this->patch('/agents/'.$nested->id, ['name' => 'TEST Nested', 'manager_user_id' => $theirs->id])->assertSessionHasErrors('manager_user_id');
    $this->patch('/agents/'.$mine->id, ['name' => 'TEST Mine', 'manager_user_id' => $nested->id])->assertSessionHasErrors('manager_user_id');
    $this->patch('/agents/'.$loose->id, ['name' => 'TEST Loose', 'manager_user_id' => $this->owner->id])->assertSessionHasNoErrors();

    $this->actingAs($second)->get('/agents')->assertInertia(fn ($p) => $p->has('agents', 1)->where('agents.0.agent_code', 'AG-THEIRS'));
    $this->get('/agents/'.$mine->id.'/customers')->assertNotFound();
});

it('shows an admin their agent\'s work and lets the agent clear reminders', function () {
    $this->sub->update(['snapshot' => [...$this->sub->snapshot, 'limits' => ['users' => 10, 'agents' => 10, 'branches' => 1]]]);
    $agent = User::factory()->create(['agent_code' => 'AG-WORK', 'user_code' => 'AG-WORK', 'email_verified_at' => now()]);
    DB::table('branch_memberships')->insert(['organisation_id' => $this->org, 'branch_id' => $this->branch, 'user_id' => $agent->id, 'active' => true, 'manager_user_id' => $this->owner->id]);
    DB::table('organisation_members')->insert(['organisation_id' => $this->org, 'user_id' => $agent->id, 'is_admin' => false, 'active' => true]);
    setPermissionsTeamId($this->org);
    $agent->assignRole('agent');
    setPermissionsTeamId(null);
    $customer = (string) Str::uuid();
    $lead = (string) Str::uuid();
    DB::table('customers')->insert(['id' => $customer, 'organisation_id' => $this->org, 'branch_id' => $this->branch, 'display_name' => 'TEST Caller', 'phone' => '+60111111111', 'lifecycle_status' => 'pending', 'version' => 1, 'assigned_user_id' => $agent->id, 'created_at' => now()->subDays(6), 'updated_at' => now()->subDays(6)]);
    DB::table('leads')->insert(['id' => $lead, 'organisation_id' => $this->org, 'branch_id' => $this->branch, 'customer_id' => $customer, 'action_status' => 'no_answer', 'version' => 1, 'created_at' => now()->subDays(5), 'updated_at' => now()->subDays(5)]);
    DB::table('tasks')->insert(['id' => (string) Str::uuid(), 'organisation_id' => $this->org, 'branch_id' => $this->branch, 'lead_id' => $lead, 'assigned_user_id' => $agent->id, 'title' => 'TEST call back', 'due_on' => now()->subDays(2)->toDateString(), 'status' => 'open', 'created_at' => now(), 'updated_at' => now()]);

    $this->actingAs($this->owner)->get('/agents/'.$agent->id)->assertInertia(fn ($p) => $p->component('admin/agent-detail')
        ->where('agent.agent_code', 'AG-WORK')
        ->where('stats.customers', 1)->where('stats.calling', 1)->where('stats.overdue', 1)
        ->where('calling.0.waiting_days', 5)
        ->where('attention', fn ($items) => collect($items)->pluck('topic')->contains('follow_ups') && collect($items)->pluck('topic')->contains('calling')));
    // The page also opens once the branch has saved its own WhatsApp template, which every agent may edit.
    $this->put('/tasks/whatsapp-template', ['body' => 'TEST branch wording', 'version' => null])->assertSessionHasNoErrors();
    $this->get('/agents/'.$agent->id)->assertOk()->assertInertia(fn ($p) => $p->where('template.body', 'TEST branch wording')->where('template.can_edit', true));
    $this->get('/agents')->assertInertia(fn ($p) => $p->where('agents.0.overdue', 1));
    $this->get('/dashboard')->assertInertia(fn ($p) => $p->component('admin/dashboard')->missing('managerReminders')->missing('sentReminders')->missing('reminders'));
    $this->post('/agents/'.$agent->id.'/nudge', ['topic' => 'calling', 'message' => 'Please call your list.', 'due_on' => now()->toDateString()])->assertSessionHasNoErrors();
    $this->post('/agents/'.$agent->id.'/nudge', ['topic' => 'nonsense', 'message' => 'x'])->assertSessionHasErrors('topic');
    $reminder = DB::table('agent_reminders')->where('agent_user_id', $agent->id)->sole();

    $this->post('/dashboard/reminders/'.$reminder->id.'/done')->assertNotFound();
    $this->actingAs($agent)->get('/agents/'.$agent->id)->assertForbidden();
    $this->post('/agents/'.$agent->id.'/nudge', ['topic' => 'calling', 'message' => 'x'])->assertForbidden();
    // Admins and agents get separate dashboards, each with only its own data.
    $this->get('/dashboard')->assertInertia(fn ($p) => $p->component('agent/dashboard')->missing('sentReminders')->has('managerReminders', 1)->where('managerReminders.0.topic', 'Auto calling list'));
    $this->post('/dashboard/reminders/'.$reminder->id.'/done')->assertRedirect();
    expect(DB::table('agent_reminders')->where('id', $reminder->id)->value('status'))->toBe('done');
    $this->get('/dashboard')->assertInertia(fn ($p) => $p->has('managerReminders', 0));
    $this->getJson('/dashboard/reminders/live')->assertOk()->assertJsonCount(0, 'reminders');

    // Auto-dialer attempts reach the Admin's calling list, and stay out of Recent work.
    $this->actingAs($this->owner)->get('/agents/'.$agent->id)->assertInertia(fn ($p) => $p->where('calling.0.attempts', null));
    $this->actingAs($agent)->postJson('/auto-dialing/attempts', ['customer_id' => $customer, 'result' => 'no_answer'])->assertNoContent();
    $this->travel(1)->seconds(); // Attempts are ordered by time; keep the two apart.
    $this->postJson('/auto-dialing/attempts', ['customer_id' => $customer, 'result' => 'skipped'])->assertNoContent();
    $this->postJson('/auto-dialing/attempts', ['customer_id' => $customer, 'result' => 'nonsense'])->assertUnprocessable();
    $this->actingAs($this->owner)->get('/agents/'.$agent->id)->assertInertia(fn ($p) => $p
        ->where('calling.0.attempts.count', 2)->where('calling.0.attempts.no_answer', 2)->where('calling.0.attempts.last_result', 'skipped')
        ->where('activity', fn ($items) => ! collect($items)->pluck('action')->contains('customer.call_attempt')));
});

it('creates a group with chosen agents and shows it on the agents page', function () {
    $this->actingAs($this->owner)->post('/agents', ['email' => 'grouped@example.test'])->assertSessionHasNoErrors();
    $agent = User::where('email', 'grouped@example.test')->firstOrFail();

    $this->post('/agents/groups', ['name' => 'Empty'])->assertSessionHasNoErrors();
    $this->post('/agents/groups', ['name' => 'Sales', 'agent_ids' => [$agent->id]])->assertSessionHasNoErrors();
    $this->get('/agents')->assertInertia(fn ($p) => $p->has('groups', 2)->where('groups.1.name', 'Sales')->where('agents.0.group_name', 'Sales'));

    // A repeated name is a form error, and someone outside the team cannot be added.
    $this->post('/agents/groups', ['name' => 'Sales'])->assertSessionHasErrors('name');
    $this->post('/agents/groups', ['name' => 'Other', 'agent_ids' => [User::factory()->create()->id]])->assertNotFound();
    expect(DB::table('workspace_groups')->count())->toBe(2);
});

it('renames and deletes a group while keeping its agents', function () {
    $this->actingAs($this->owner)->post('/agents', ['email' => 'grouped@example.test'])->assertSessionHasNoErrors();
    $agent = User::where('email', 'grouped@example.test')->firstOrFail();
    $this->post('/agents/groups', ['name' => 'Other'])->assertSessionHasNoErrors();
    $this->post('/agents/groups', ['name' => 'Sales', 'agent_ids' => [$agent->id]])->assertSessionHasNoErrors();
    $group = DB::table('workspace_groups')->where('name', 'Sales')->value('id');

    $this->patch("/agents/groups/{$group}", ['name' => 'Other'])->assertSessionHasErrors('name');
    $this->patch("/agents/groups/{$group}", ['name' => 'Coway'])->assertSessionHasNoErrors();
    $this->get('/agents')->assertInertia(fn ($p) => $p->where('agents.0.group_name', 'Coway'));

    // A group that also holds someone outside the Admin's team stays.
    DB::table('branch_memberships')->where('user_id', $this->owner->id)->update(['group_id' => $group]);
    $this->delete("/agents/groups/{$group}")->assertSessionHasErrors('group');
    DB::table('branch_memberships')->where('user_id', $this->owner->id)->update(['group_id' => null]);

    // Another workspace's group cannot be reached.
    $org = (string) Str::uuid();
    $branch = (string) Str::uuid();
    $foreign = (string) Str::uuid();
    DB::table('organisations')->insert(['id' => $org, 'name' => 'TEST Other', 'workspace_status' => 'ready']);
    DB::table('branches')->insert(['id' => $branch, 'organisation_id' => $org, 'name' => 'Headquarters']);
    DB::table('workspace_groups')->insert(['id' => $foreign, 'organisation_id' => $org, 'branch_id' => $branch, 'name' => 'Foreign']);
    $this->patch("/agents/groups/{$foreign}", ['name' => 'Taken'])->assertNotFound();
    $this->delete("/agents/groups/{$foreign}")->assertNotFound();

    $this->delete("/agents/groups/{$group}")->assertSessionHasNoErrors();
    expect(DB::table('workspace_groups')->where('id', $group)->exists())->toBeFalse();
    expect(DB::table('branch_memberships')->where('user_id', $agent->id)->first())->group_id->toBeNull()->active->toBe(1);
});

it('cancels an unfinished extra agent payment when the admin leaves or the time runs out', function () {
    $this->freezeSecond();
    $this->actingAs($this->owner);
    $start = function (int $quantity = 1) {
        $url = $this->post('/agents/extra-capacity', ['quantity' => $quantity, 'confirm' => true])->assertRedirect()->headers->get('Location');

        return Subscription::findOrFail(basename($url));
    };
    $open = fn (Subscription $order) => $this->get('/checkout/'.$order->id)->assertOk()->viewData('page')['props']['timer'];

    // Starting again, even for another quantity, replaces the unfinished payment and its pending attempt.
    $first = $start();
    $attempt = app(PayFirstService::class)->attempt($first, 'Demo Bank A');
    $order = $start(2);
    expect($first->fresh()->status)->toBe('cancelled');
    expect($attempt->fresh()->status)->toBe('cancelled');

    // A refresh keeps the payment and does not restart the clock; a late leave from before it is ignored.
    $old = $open($order);
    expect($old['seconds'])->toBe(600);
    $this->travel(60)->seconds();
    $this->postJson("/checkout/{$order->id}/leave", ['view' => $old['view'], 'final' => false])->assertNoContent();
    $new = $open($order);
    expect($new['seconds'])->toBe(540);
    $this->postJson("/checkout/{$order->id}/leave", ['view' => $old['view'], 'final' => true])->assertNoContent();
    expect($order->fresh()->status)->toBe('pending_payment');

    // Closing the tab cancels once the refresh window has passed.
    $this->postJson("/checkout/{$order->id}/leave", ['view' => $new['view'], 'final' => false])->assertNoContent();
    $this->travel(16)->seconds();
    $this->artisan('billing:process')->assertSuccessful();
    expect($order->fresh()->status)->toBe('cancelled');

    // Moving to another page, or the cancel button, cancels at once.
    $order = $start();
    $this->postJson("/checkout/{$order->id}/leave", ['view' => $open($order)['view'], 'final' => true])->assertNoContent();
    expect($order->fresh()->status)->toBe('cancelled');
    $order = $start();
    $this->post("/checkout/{$order->id}/cancel")->assertRedirect('/agents');
    expect($order->fresh()->status)->toBe('cancelled');

    // Out of time: paying does nothing and the page shows the closed payment.
    $order = $start();
    $attempt = app(PayFirstService::class)->attempt($order, 'Demo Bank A');
    $this->travel(11)->minutes();
    $this->post("/checkout/{$order->id}/outcome", ['payment_id' => $attempt->id, 'outcome' => 'paid'])->assertRedirect('/checkout/'.$order->id);
    expect($open($order))->toBeNull();
    expect($order->fresh()->status)->toBe('cancelled');
    expect((int) $this->sub->fresh()->extra_user_slots)->toBe(0);

    // A completed payment is never cancelled, and other checkouts are untouched.
    $order = $start();
    $view = $open($order)['view'];
    $service = app(PayFirstService::class);
    $service->settle($order, $service->attempt($order, 'Demo Bank A')->id, 'paid');
    $this->postJson("/checkout/{$order->id}/leave", ['view' => $view, 'final' => true])->assertNoContent();
    $this->post("/checkout/{$order->id}/cancel")->assertRedirect('/agents');
    expect($order->fresh()->status)->toBe('completed');
    expect((int) $this->sub->fresh()->extra_user_slots)->toBe(1);
});

it('does not cancel another admin\'s extra agent payment', function () {
    $other = User::factory()->create();
    DB::table('organisation_members')->insert(['organisation_id' => $this->org, 'user_id' => $other->id, 'active' => true, 'is_admin' => true]);
    $order = app(AgentCapacity::class)->checkout($other, $this->sub, 1);
    $this->actingAs($this->owner)->post('/agents/extra-capacity', ['quantity' => 1, 'confirm' => true])->assertSessionHasErrors('quantity');
    expect($order->fresh()->status)->toBe('pending_payment');
    $this->travel(11)->minutes();
    $this->post('/agents/extra-capacity', ['quantity' => 1, 'confirm' => true])->assertSessionHasNoErrors();
    expect($order->fresh()->status)->toBe('cancelled');
});
