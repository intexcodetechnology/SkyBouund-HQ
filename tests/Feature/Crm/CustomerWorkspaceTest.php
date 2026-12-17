<?php

use App\Models\User;
use App\Services\CustomerImport;
use App\Services\CustomerImportNormalizer;
use App\Services\Tenancy\TenantContext;
use Database\Seeders\WorkspacePermissionSeeder;
use Illuminate\Database\QueryException;
use Illuminate\Foundation\Testing\DatabaseMigrations;
use Illuminate\Http\UploadedFile;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;
use Shuchkin\SimpleXLSX;
use Spatie\Permission\PermissionRegistrar;
use Tests\Support\CustomerWorkbook;
use Tests\Support\LegacyCustomerWorkbook;
use Tests\Support\PaidWorkspace;

uses(DatabaseMigrations::class);

beforeEach(function () {
    if (DB::getDriverName() !== 'mysql' || ! str_ends_with(DB::connection()->getDatabaseName(), '_testing')) {
        throw new RuntimeException('CRM integration tests require a dedicated MySQL *_testing database.');
    }
    $this->withoutVite();
    $this->org = (string) Str::uuid();
    $this->otherOrg = (string) Str::uuid();
    $this->branch = (string) Str::uuid();
    $this->otherBranch = (string) Str::uuid();
    $this->siblingBranch = (string) Str::uuid();
    foreach ([$this->org, $this->otherOrg] as $id) {
        DB::table('organisations')->insert(['id' => $id, 'name' => 'Test organisation']);
    }
    foreach ([[$this->org, $this->branch], [$this->otherOrg, $this->otherBranch], [$this->org, $this->siblingBranch]] as [$org, $branch]) {
        DB::table('branches')->insert(['id' => $branch, 'organisation_id' => $org, 'name' => $branch]);
    }
    $this->actor = User::factory()->create(['two_factor_secret' => encrypt('JBSWY3DPEHPK3PXP'), 'two_factor_confirmed_at' => now()]);
    DB::table('branch_memberships')->insert(['user_id' => $this->actor->id, 'organisation_id' => $this->org, 'branch_id' => $this->branch, 'active' => true]);
    (new WorkspacePermissionSeeder)->run();
    setPermissionsTeamId($this->org);
    $this->actor->assignRole('organization_admin');
    setPermissionsTeamId(null);
    PaidWorkspace::create($this->org, $this->actor);
    $this->actingAs($this->actor);
    $this->payload = ['display_name' => 'Example Customer', 'phone' => '+60123456789', 'ic' => '900101101234', 'lifecycle_status' => 'pending', 'action_status' => 'follow_up', 'do_not_call' => false, 'existing_product' => 'Existing Model', 'installed_on' => '2025-01-01', 'expires_on' => '2027-01-01', 'contract_months' => 24, 'remark' => 'Follow up next week.'];
    // An earlier upload's list: duplicate checks only look inside the chosen list.
    $this->list = (string) Str::uuid();
    DB::table('customer_lists')->insert(['id' => $this->list, 'organisation_id' => $this->org, 'branch_id' => $this->branch, 'name' => 'Earlier upload', 'created_at' => now()->subDay(), 'updated_at' => now()->subDay()]);
    $this->foreign = (string) Str::uuid();
    $this->sibling = (string) Str::uuid();
    foreach ([[$this->otherOrg, $this->otherBranch, $this->foreign], [$this->org, $this->siblingBranch, $this->sibling]] as [$org, $branch, $id]) {
        DB::table('customers')->insert(['id' => $id, 'organisation_id' => $org, 'branch_id' => $branch, 'display_name' => 'Hidden Customer', 'phone' => '+60111111111', 'created_at' => now(), 'updated_at' => now()]);
    }
});

it('creates an encrypted customer, installation and lead atomically', function () {
    $this->post('/customers', $this->payload)->assertSessionHasNoErrors()->assertRedirect('/customers?list=manual');
    $stored = DB::table('customers')->where('display_name', 'Example Customer')->first();
    expect($stored->organisation_id)->toBe($this->org)->and($stored->branch_id)->toBe($this->branch)->and($stored->ic)->not->toBe('900101101234');
    expect(decrypt($stored->ic, false))->toBe('900101101234');
    $this->assertDatabaseHas('customer_products', ['customer_id' => $stored->id, 'legacy_product_name' => 'Existing Model']);
    $this->assertDatabaseHas('leads', ['customer_id' => $stored->id, 'action_status' => 'follow_up']);
    $response = $this->get('/customers')->assertOk();
    expect($response->getContent())->not->toContain('900101101234')->and(count($response->viewData('page')['props']['customers']['data']))->toBe(1);
    $this->assertDatabaseHas('audit_events', ['action' => 'customer.created', 'entity_id' => $stored->id]);
});

it('searches customer names and formatted phone strings without exposing other branches or raw IC', function () {
    $this->post('/customers', $this->payload)->assertSessionHasNoErrors();
    // Use the same number in foreign and sibling branches to exercise the grouped OR.
    DB::table('customers')->whereIn('id', [$this->foreign, $this->sibling])->update(['phone' => $this->payload['phone']]);
    foreach (['Example Customer', '+60123456789', '+60 (12) 345-6789', '0060123456789', '012-345 6789'] as $search) {
        $this->get('/customers?'.http_build_query(['search' => $search]))->assertOk()->assertInertia(fn ($page) => $page
            ->has('customers.data', 1)
            ->where('customers.data.0.display_name', 'Example Customer')
            ->where('customers.data.0.phone', '+60123456789')
            ->where('customers.data.0.masked_ic', '••••••••1234')
            ->missing('customers.data.0.ic'));
    }
    $this->get('/customers?search=0199988877')->assertOk()->assertInertia(fn ($page) => $page->has('customers.data', 0));
    $id = DB::table('customers')->where('display_name', 'Example Customer')->value('id');
    $this->patch('/customers/'.$id, [...$this->payload, 'phone' => '+60198887766', 'version' => 1])->assertSessionHasNoErrors();
    $this->get('/customers?search=019-888%207766')->assertOk()->assertInertia(fn ($page) => $page
        ->has('customers.data', 1)->where('customers.data.0.phone', '+60198887766'));
});

it('creates customers with only mandatory fields and independently optional installation fields', function () {
    foreach ([[], ['installed_on' => '2026-01-01'], ['expires_on' => '2027-01-01'], ['contract_months' => 12]] as $index => $optional) {
        $name = 'Minimal customer '.$index;
        $this->post('/customers', ['display_name' => $name, 'phone' => '+60123456789', 'lifecycle_status' => 'pending', 'action_status' => 'new', ...$optional])->assertSessionHasNoErrors();
        $record = DB::table('customers')->where('display_name', $name)->first();
        expect((bool) $record->do_not_call)->toBeFalse();
        $this->assertDatabaseHas('leads', ['customer_id' => $record->id, 'action_status' => 'new']);
        if ($optional) {
            $this->assertDatabaseHas('customer_products', ['customer_id' => $record->id, 'legacy_product_name' => null, ...$optional]);
        }
    }
});

it('rejects missing mandatory fields and invalid optional values without exposing IC in old input', function () {
    $minimal = ['display_name' => 'Required fields', 'phone' => '+60123456789', 'lifecycle_status' => 'pending', 'action_status' => 'new'];
    foreach (array_keys($minimal) as $field) {
        $data = $minimal;
        unset($data[$field]);
        $this->post('/customers', $data)->assertSessionHasErrors($field);
    }
    foreach (['0123456789', '+60 123456789', '+0123456789', '+60123', '6.01234E+11'] as $phone) {
        $this->post('/customers', [...$minimal, 'phone' => $phone])->assertSessionHasErrors('phone');
    }
    $this->post('/customers', [...$minimal, 'ic' => 'sensitive-invalid-IC', 'installed_on' => '2027-01-01', 'expires_on' => '2026-01-01', 'contract_months' => 0, 'do_not_call' => 'yes'])->assertSessionHasErrors(['ic', 'expires_on', 'contract_months', 'do_not_call']);
    expect(session()->getOldInput('ic'))->toBeNull();
    expect(DB::table('customers')->where('display_name', 'Required fields')->exists())->toBeFalse();
});

it('imports Excel customers with status defaults encrypted IC and current branch ownership', function () {
    $workbook = CustomerWorkbook::make([
        CustomerImport::HEADERS,
        ['Excel customer', '+60123456789', '', '', '900101101234', '', '', '', '', '2027-01-01', '', 'Yes', 'Private remark'],
    ]);
    $file = UploadedFile::fake()->createWithContent('customers.xlsx', $workbook);
    $preview = $this->post('/customers/import', ['file' => $file], ['Accept' => 'application/json'])->assertCreated();
    $preview->assertJsonPath('summary.valid', 1)->assertJsonPath('summary.invalid', 0);
    expect(DB::table('customers')->where('display_name', 'Excel customer')->exists())->toBeFalse();
    expect($preview->getContent())->not->toContain('900101101234');
    $this->postJson('/customers/import/'.$preview->json('id').'/confirm', ['updates' => []])->assertOk()->assertJsonPath('summary.imported', 1);
    $record = DB::table('customers')->where('display_name', 'Excel customer')->first();
    expect($record)->not->toBeNull();
    expect($record->organisation_id)->toBe($this->org)->and($record->branch_id)->toBe($this->branch)->and($record->lifecycle_status)->toBe('pending')->and((bool) $record->do_not_call)->toBeTrue();
    expect($record->ic)->not->toBe('900101101234');
    $this->assertDatabaseHas('leads', ['customer_id' => $record->id, 'action_status' => 'new']);
    $this->assertDatabaseHas('customer_products', ['customer_id' => $record->id, 'legacy_product_name' => null, 'expires_on' => '2027-01-01']);
    expect($this->get('/customers')->getContent())->not->toContain('900101101234');
});

it('does not import rows the user removed during review', function () {
    $file = UploadedFile::fake()->createWithContent('customers.csv', "Customer Name,Phone Number\nKept row,+60123456781\nRemoved row,+60123456782\n");
    $preview = $this->post('/customers/import', ['file' => $file], ['Accept' => 'application/json'])->assertCreated()->assertJsonPath('summary.valid', 2);
    $path = '/customers/import/'.$preview->json('id').'/confirm';
    $this->postJson($path, ['updates' => [3], 'excluded' => [3]])->assertUnprocessable();
    $this->postJson($path, ['updates' => [], 'excluded' => [3]])->assertOk()
        ->assertJsonPath('summary.imported', 1)->assertJsonPath('summary.removed', 1);
    $this->assertDatabaseHas('customers', ['display_name' => 'Kept row']);
    $this->assertDatabaseMissing('customers', ['display_name' => 'Removed row']);
});

it('previews every import row and confirms only valid rows with a safe error report', function () {
    $file = UploadedFile::fake()->createWithContent('customers.csv', "Customer Name,Phone Number,IC Number\nValid row,+60123456789,\nInvalid row,6.01999E+10,PRIVATE-INVALID-IC\n");
    $preview = $this->post('/customers/import', ['file' => $file], ['Accept' => 'application/json'])->assertCreated()->assertJsonPath('summary.invalid', 1)->assertJsonPath('summary.valid', 1);
    $message = $this->get($preview->json('report_url'))->assertOk()->assertHeader('Content-Type', 'text/csv; charset=UTF-8')->getContent();
    expect($message)->toContain('3,Invalid')->not->toContain('PRIVATE-INVALID-IC')->not->toContain('6.01999E+10');
    $xlsx = $this->get($preview->json('report_url').'?format=xlsx')->assertOk()
        ->assertHeader('Content-Disposition', 'attachment; filename="customer-import-errors.xlsx"')->getContent();
    expect(substr($xlsx, 0, 2))->toBe('PK')->and($xlsx)->toContain('Invalid')->not->toContain('PRIVATE-INVALID-IC');
    $pdf = $this->get($preview->json('report_url').'?format=pdf')->assertOk()->assertHeader('Content-Type', 'application/pdf')->getContent();
    expect(substr($pdf, 0, 5))->toBe('%PDF-');
    $this->get($preview->json('report_url').'?format=doc')->assertSessionHasErrors('format');
    expect(DB::table('customers')->whereIn('display_name', ['Valid row', 'Invalid row'])->exists())->toBeFalse();
    $this->postJson('/customers/import/'.$preview->json('id').'/confirm', ['updates' => []])->assertOk()->assertJsonPath('summary.imported', 1)->assertJsonPath('summary.failed', 1);
    $this->assertDatabaseHas('customers', ['display_name' => 'Valid row', 'lifecycle_status' => 'pending', 'do_not_call' => false]);
    expect(DB::table('customers')->where('display_name', 'Invalid row')->exists())->toBeFalse();
});

it('auto-corrects non-template headers, local phone numbers, status wording and day-first dates', function () {
    $csv = "Nama,No Telefon,Status Pelanggan,Outcome,Remarks,Install Date,DNC\n"
        ."Local number,012-345 6789,,callback,First,31/12/2025,Y\n"
        ."Missing plus,60198887766,,follow-up,,,\n"
        ."Excel lost zero,1123456789,,NO ANSWER,,,no\n"
        ."Unknown wording,+60177776655,,maybe later,,,\n";
    $file = UploadedFile::fake()->createWithContent('customers.csv', $csv);
    $preview = $this->post('/customers/import', ['file' => $file], ['Accept' => 'application/json'])->assertCreated()
        ->assertJsonPath('summary.valid', 3)->assertJsonPath('summary.invalid', 1)
        ->assertJsonPath('rows.0.fields.phone', '+60123456789')->assertJsonPath('rows.0.fields.action_status', 'callback')->assertJsonPath('rows.0.fields.installed_on', '2025-12-31')->assertJsonPath('rows.0.fields.do_not_call', true)
        ->assertJsonPath('rows.1.fields.phone', '+60198887766')->assertJsonPath('rows.1.fields.action_status', 'follow_up')
        ->assertJsonPath('rows.2.fields.phone', '+601123456789')->assertJsonPath('rows.2.fields.action_status', 'no_answer');
    expect($preview->json('rows.0.corrections'))->toContain('Phone number converted to international format.')
        ->and($preview->json('rows.3.errors.0'))->toContain('No Answer, Call Back, Follow Up');
    expect(collect($preview->json('mapping'))->pluck('field')->all())->toBe(['Customer Name', 'Phone Number', 'Ignored', 'Lead Outcome', 'Latest Lead Remark', 'Installation Date', 'Do Not Call']);
    $this->postJson('/customers/import/'.$preview->json('id').'/confirm', ['updates' => []])->assertOk()->assertJsonPath('summary.imported', 3)->assertJsonPath('summary.failed', 1);
    $this->assertDatabaseHas('customers', ['display_name' => 'Local number', 'phone' => '+60123456789', 'lifecycle_status' => 'pending', 'do_not_call' => true]);
});

it('imports the client sheet wording for lifecycle and lead outcome', function () {
    $csv = "Customer Name,Phone Number,Customer Lifecycle,Lead Outcome,IC Number,HP Code / Source Reference\n"
        ."NUR BINTI SALLEH,0133186091,Existing Customer,Callback,630227052542,HP334083\n"
        ."KHAIRUL BIN OSMAN,01110497465,Expired,Interested,951026146572,HP123658\n"
        ."FARID BIN OSMAN,0131311440,Expiring Soon,New Lead,830111058514,HP916838\n";
    $preview = $this->post('/customers/import', ['file' => UploadedFile::fake()->createWithContent('customers.csv', $csv)], ['Accept' => 'application/json'])->assertCreated()
        ->assertJsonPath('summary.valid', 3)
        ->assertJsonPath('rows.0.fields.lifecycle_status', 'active')->assertJsonPath('rows.0.fields.phone', '+60133186091')
        ->assertJsonPath('rows.1.fields.lifecycle_status', 'expired')->assertJsonPath('rows.1.fields.phone', '+601110497465')
        ->assertJsonPath('rows.2.fields.lifecycle_status', 'expiring_soon')->assertJsonPath('rows.2.fields.action_status', 'new');
    $this->postJson('/customers/import/'.$preview->json('id').'/confirm', ['updates' => []])->assertOk()->assertJsonPath('summary.imported', 3);
    $this->get('/customers?status=expiring_soon')->assertOk()->assertInertia(fn ($page) => $page->has('customers.data', 1)->where('customers.data.0.display_name', 'FARID BIN OSMAN'));
});

it('updates only the action status inline with version and tenant checks', function () {
    $this->post('/customers', $this->payload)->assertSessionHasNoErrors();
    $id = DB::table('customers')->where('display_name', 'Example Customer')->value('id');
    $this->patch('/customers/'.$id.'/outcome', ['action_status' => 'interested', 'version' => 1])->assertSessionHasNoErrors()->assertRedirect();
    $this->assertDatabaseHas('leads', ['customer_id' => $id, 'action_status' => 'interested', 'remark' => 'Follow up next week.']);
    $this->assertDatabaseHas('customers', ['id' => $id, 'version' => 2, 'lifecycle_status' => 'pending']);
    $this->assertDatabaseHas('audit_events', ['action' => 'customer.outcome_updated', 'entity_id' => $id]);
    $this->patch('/customers/'.$id.'/outcome', ['action_status' => 'closed', 'version' => 1])->assertSessionHasErrors('version');
    $this->patch('/customers/'.$id.'/outcome', ['action_status' => 'maybe', 'version' => 2])->assertSessionHasErrors('action_status');
    $this->patch('/customers/'.$this->foreign.'/outcome', ['action_status' => 'closed', 'version' => 1])->assertNotFound();
    $this->patch('/customers/'.$this->sibling.'/outcome', ['action_status' => 'closed', 'version' => 1])->assertNotFound();
    $this->assertDatabaseMissing('leads', ['customer_id' => $this->foreign]);
});

it('counts the dashboard call queue from real callable branch customers only', function () {
    $this->post('/customers', $this->payload)->assertSessionHasNoErrors();
    $this->post('/customers', [...$this->payload, 'display_name' => 'Blocked', 'phone' => '+60120000001', 'ic' => null, 'do_not_call' => true])->assertSessionHasNoErrors();
    $this->post('/customers', [...$this->payload, 'display_name' => 'Done', 'phone' => '+60120000002', 'ic' => null, 'action_status' => 'closed'])->assertSessionHasNoErrors();
    $this->get('/dashboard')->assertOk()->assertInertia(fn ($page) => $page
        ->where('callQueue.ready', 1)->where('callQueue.connected', false)
        ->where('outcomes.follow_up', 2)->where('outcomes.closed', 1));
});

it('leaves ambiguous phone numbers for the user to fix', function () {
    $normalizer = app(CustomerImportNormalizer::class);
    foreach (['6.01234E+11', '12345', 'call me', '+60 12-345 6789'] as $input) {
        expect($normalizer->phone($input))->toBe($input === '+60 12-345 6789' ? '+60123456789' : $input);
    }
    expect($normalizer->date('31/02/2025'))->toBe('31/02/2025')->and($normalizer->vocabulary('Customer', 'lifecycle'))->toBeNull();
});

it('rejects malformed workbooks and unauthorized imports without creating customers', function () {
    $this->post('/customers/import', ['file' => UploadedFile::fake()->createWithContent('bad.xlsx', 'invalid')])->assertSessionHasErrors('file');
    $this->post('/customers/import', ['file' => UploadedFile::fake()->createWithContent('bad.csv', "Customer Name,Phone Number,branch_id\nForeign,+60123456789,{$this->otherBranch}\n")])->assertSessionHasErrors('file');
    setPermissionsTeamId($this->org);
    $this->actor->syncRoles(['agent']);
    setPermissionsTeamId(null);
    $this->post('/customers/import', ['file' => UploadedFile::fake()->createWithContent('customers.csv', "Customer Name,Phone Number\nForbidden,+60123456789\n")])->assertForbidden();
    $this->get('/customers/import-template')->assertForbidden();
});

it('requires explicit duplicate updates and preserves blank fields and suppression flags', function () {
    $this->post('/customers', [...$this->payload, 'customer_list_id' => $this->list, 'do_not_call' => true, 'address' => 'Keep this address', 'lifecycle_status' => 'active'])->assertSessionHasNoErrors();
    $file = fn () => UploadedFile::fake()->createWithContent('duplicates.csv', "Name,Phone Number,Customer Address\nRenamed customer,+60123456789,\n");
    $preview = $this->post('/customers/import', ['file' => $file(), 'customer_list_id' => $this->list], ['Accept' => 'application/json'])->assertCreated()->assertJsonPath('summary.duplicate', 1)->assertJsonPath('rows.0.can_update', true);
    $raw = DB::table('customer_import_batches')->where('id', $preview->json('id'))->first();
    expect($raw->payload)->not->toContain('Renamed customer')->not->toContain('+60123456789');
    $this->postJson('/customers/import/'.$preview->json('id').'/confirm', ['updates' => []])->assertOk()->assertJsonPath('summary.skipped', 1)->assertJsonPath('summary.updated', 0);
    $this->assertDatabaseHas('customers', ['display_name' => 'Example Customer', 'version' => 1]);
    $preview = $this->post('/customers/import', ['file' => $file(), 'customer_list_id' => $this->list], ['Accept' => 'application/json'])->assertCreated();
    $path = '/customers/import/'.$preview->json('id').'/confirm';
    $this->postJson($path, ['updates' => [2]])->assertOk()->assertJsonPath('summary.updated', 1)->assertJsonPath('summary.imported', 0);
    $this->postJson($path, ['updates' => [2]])->assertOk()->assertJsonPath('summary.updated', 1);
    $this->assertDatabaseHas('customers', ['display_name' => 'Renamed customer', 'address' => 'Keep this address', 'lifecycle_status' => 'active', 'do_not_call' => true, 'version' => 2]);
    $this->assertDatabaseHas('leads', ['action_status' => 'follow_up', 'remark' => 'Follow up next week.']);
    expect(DB::table('customer_import_batches')->where('id', $preview->json('id'))->value('payload'))->toBeNull();
    $this->assertDatabaseHas('audit_events', ['action' => 'customer_import.completed', 'entity_id' => $preview->json('id')]);
});

it('skips file duplicates and blocks ambiguous or conflicting identity updates', function () {
    $this->post('/customers', [...$this->payload, 'customer_list_id' => $this->list])->assertSessionHasNoErrors();
    $file = UploadedFile::fake()->createWithContent('duplicates.csv', "Customer Name,Phone Number,IC Number\nConflicting IC,+60123456789,910101101234\nNew customer,+60193334444,\nRepeated row,+60193334444,\n");
    $preview = $this->post('/customers/import', ['file' => $file, 'customer_list_id' => $this->list], ['Accept' => 'application/json'])->assertCreated()->assertJsonPath('summary.valid', 1)->assertJsonPath('summary.duplicate', 2)->assertJsonPath('rows.0.can_update', false)->assertJsonPath('rows.2.can_update', false);
    $path = '/customers/import/'.$preview->json('id').'/confirm';
    $this->postJson($path, ['updates' => [2]])->assertUnprocessable();
    $this->postJson($path, ['updates' => []])->assertOk()->assertJsonPath('summary.imported', 1)->assertJsonPath('summary.skipped', 2);
    $this->postJson($path, ['updates' => []])->assertOk()->assertJsonPath('summary.imported', 1);
    expect(DB::table('customers')->where('display_name', 'New customer')->count())->toBe(1);
    $this->assertDatabaseHas('customers', ['display_name' => 'Example Customer', 'version' => 1]);
});

it('rechecks changes after preview and binds previews and reports to their uploader and branch', function () {
    $this->post('/customers', [...$this->payload, 'customer_list_id' => $this->list])->assertSessionHasNoErrors();
    $file = UploadedFile::fake()->createWithContent('update.csv', "Customer Name,Phone Number\nStale overwrite,+60123456789\n");
    $preview = $this->post('/customers/import', ['file' => $file, 'customer_list_id' => $this->list], ['Accept' => 'application/json'])->assertCreated();
    $id = DB::table('customers')->where('display_name', 'Example Customer')->value('id');
    $this->patch('/customers/'.$id, [...$this->payload, 'version' => 1, 'display_name' => 'Changed after preview'])->assertSessionHasNoErrors();
    $this->postJson('/customers/import/'.$preview->json('id').'/confirm', ['updates' => [2]])->assertOk()->assertJsonPath('summary.failed', 1)->assertJsonPath('summary.updated', 0);
    $other = User::factory()->create();
    DB::table('branch_memberships')->insert(['user_id' => $other->id, 'organisation_id' => $this->org, 'branch_id' => $this->branch, 'active' => true]);
    setPermissionsTeamId($this->org);
    $other->assignRole('organization_admin');
    setPermissionsTeamId(null);
    $this->actingAs($other)->getJson($preview->json('report_url'))->assertNotFound();
    $this->postJson('/customers/import/'.$preview->json('id').'/confirm', ['updates' => []])->assertNotFound();
    $this->actingAs($this->actor)->withSession(['active_branch_id' => $this->siblingBranch])->getJson($preview->json('report_url'))->assertForbidden();
});

it('provides a genuine text-formatted Excel template and reads legacy xls text identifiers', function () {
    $template = $this->get('/customers/import-template')->assertOk()->assertHeader('Content-Type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
    $workbook = SimpleXLSX::parseData($template->getContent());
    expect($workbook)->not->toBeFalse();
    expect($workbook->rows()[0])->toBe(CustomerImport::HEADERS);
    $xls = LegacyCustomerWorkbook::make([['Customer Name', 'Phone Number', 'IC Number', 'HP Code'], ['Legacy customer', '+60191112222', '010101101234', '000045']]);
    $file = UploadedFile::fake()->createWithContent('legacy.xls', $xls);
    $preview = $this->post('/customers/import', ['file' => $file, 'customer_list_id' => $this->list], ['Accept' => 'application/json'])->assertCreated()->assertJsonPath('summary.valid', 1)->assertJsonPath('rows.0.fields.legacy_hp_code', '000045')->assertJsonPath('rows.0.fields.ic', '••••••••1234');
    $this->postJson('/customers/import/'.$preview->json('id').'/confirm', ['updates' => []])->assertOk()->assertJsonPath('summary.imported', 1);
    $customer = DB::table('customers')->where('display_name', 'Legacy customer')->first();
    expect(decrypt($customer->ic, false))->toBe('010101101234');
    expect($customer->phone)->toBe('+60191112222')->and($customer->legacy_hp_code)->toBe('000045');
});

it('expires and cancels previews without saving customers and prunes staged personal data', function () {
    $file = fn () => UploadedFile::fake()->createWithContent('new.csv', "Customer Name,Phone Number\nExpires safely,+60192223333\n");
    $preview = $this->post('/customers/import', ['file' => $file(), 'customer_list_id' => $this->list], ['Accept' => 'application/json'])->assertCreated();
    $this->deleteJson('/customers/import/'.$preview->json('id'))->assertNoContent();
    $this->assertDatabaseHas('customer_import_batches', ['id' => $preview->json('id'), 'payload' => null, 'status' => 'cancelled']);
    $this->postJson('/customers/import/'.$preview->json('id').'/confirm', ['updates' => []])->assertUnprocessable();
    $preview = $this->post('/customers/import', ['file' => $file(), 'customer_list_id' => $this->list], ['Accept' => 'application/json'])->assertCreated();
    DB::table('customer_import_batches')->where('id', $preview->json('id'))->update(['expires_at' => now()->subMinute()]);
    $this->postJson('/customers/import/'.$preview->json('id').'/confirm', ['updates' => []])->assertUnprocessable();
    $this->artisan('customers:prune-imports')->assertSuccessful();
    $this->assertDatabaseMissing('customer_import_batches', ['id' => $preview->json('id')]);
    expect(DB::table('customers')->where('display_name', 'Expires safely')->exists())->toBeFalse();
});

it('enforces file and row limits and rechecks duplicate update permission at confirmation', function () {
    $this->post('/customers/import', ['file' => UploadedFile::fake()->create('large.xlsx', 2049)], ['Accept' => 'application/json'])->assertUnprocessable()->assertJsonValidationErrors('file');
    $csv = "Customer Name,Phone Number\n".str_repeat("Too many,+60192223333\n", 501);
    $this->post('/customers/import', ['file' => UploadedFile::fake()->createWithContent('too-many.csv', $csv)], ['Accept' => 'application/json'])->assertUnprocessable();
    $this->post('/customers', [...$this->payload, 'customer_list_id' => $this->list])->assertSessionHasNoErrors();
    $file = UploadedFile::fake()->createWithContent('update.csv', "Customer Name,Phone Number\nUnpermitted rename,+60123456789\n");
    $preview = $this->post('/customers/import', ['file' => $file, 'customer_list_id' => $this->list], ['Accept' => 'application/json'])->assertCreated()->assertJsonPath('rows.0.can_update', true);
    $permission = DB::table('permissions')->where('name', 'customers.update')->value('id');
    $role = DB::table('roles')->where('organisation_id', $this->org)->where('name', 'organization_admin')->value('id');
    DB::table('role_has_permissions')->where('role_id', $role)->where('permission_id', $permission)->delete();
    app(PermissionRegistrar::class)->forgetCachedPermissions();
    $this->postJson('/customers/import/'.$preview->json('id').'/confirm', ['updates' => [2]])->assertForbidden();
    $this->assertDatabaseHas('customers', ['display_name' => 'Example Customer', 'version' => 1]);
});

it('puts each upload in its own list and shows one list per tab', function () {
    $this->post('/customers', [...$this->payload, 'display_name' => 'Manual customer'])->assertSessionHasNoErrors();
    $upload = fn (string $name) => $this->post('/customers/import', ['file' => UploadedFile::fake()->createWithContent($name, "Customer Name,Phone Number\nSame person,+60123456789\nSecond person,+60123450000\n")], ['Accept' => 'application/json']);
    // A new list does not look at other lists: the manual customer's phone is not a duplicate.
    $first = $upload('october-leads.csv')->assertCreated()->assertJsonPath('summary.valid', 2)->assertJsonPath('list.is_new', true)->assertJsonPath('list.name', 'october-leads');
    expect(DB::table('customer_lists')->count())->toBe(1);
    $firstList = $this->postJson('/customers/import/'.$first->json('id').'/confirm', ['updates' => []])->assertOk()->assertJsonPath('summary.imported', 2)->json('list.id');
    $second = $upload('november-leads.csv')->assertCreated()->assertJsonPath('summary.valid', 2);
    $secondList = $this->postJson('/customers/import/'.$second->json('id').'/confirm', ['updates' => []])->assertOk()->json('list.id');
    expect($firstList)->not->toBe($secondList);
    expect(DB::table('customers')->where('customer_list_id', $firstList)->count())->toBe(2)
        ->and(DB::table('customers')->where('customer_list_id', $secondList)->count())->toBe(2);
    $names = fn (string $query) => collect($this->get('/customers?'.$query)->assertOk()->viewData('page')['props']['customers']['data'])->pluck('display_name')->sort()->values()->all();
    // Default tab is the newest upload; other tabs never mix in.
    $this->get('/customers')->assertInertia(fn ($page) => $page->where('filters.list', $secondList)->has('lists', 3)->where('manual_count', 1)->where('lists.0.id', $secondList)->where('lists.0.count', 2));
    expect($names('list='.$firstList))->toBe(['Same person', 'Second person'])
        ->and($names('list=manual'))->toBe(['Manual customer'])
        ->and($names('list=all'))->toHaveCount(5)
        // Searches from other pages (no list) look across every list.
        ->and($names('search=Manual'))->toBe(['Manual customer']);
    // Adding a customer from a list's tab puts it in that list.
    $this->post('/customers', [...$this->payload, 'display_name' => 'Added in tab', 'phone' => '+60127770000', 'ic' => '', 'customer_list_id' => $firstList])->assertRedirect('/customers?list='.$firstList);
    $this->assertDatabaseHas('customers', ['display_name' => 'Added in tab', 'customer_list_id' => $firstList]);
    // The page now opens on the list that received the latest customer, newest first.
    $this->get('/customers')->assertInertia(fn ($page) => $page->where('filters.list', $firstList)->where('customers.data.0.display_name', 'Added in tab'));
    // Editing never moves a customer between lists.
    $id = DB::table('customers')->where('display_name', 'Added in tab')->value('id');
    $this->patch('/customers/'.$id, [...$this->payload, 'display_name' => 'Added in tab', 'phone' => '+60127770000', 'ic' => '', 'version' => 1, 'customer_list_id' => $secondList])->assertSessionHasNoErrors();
    $this->assertDatabaseHas('customers', ['id' => $id, 'customer_list_id' => $firstList]);
});

it('checks duplicates inside a chosen existing list and rejects lists from other branches', function () {
    $this->post('/customers', [...$this->payload, 'customer_list_id' => $this->list])->assertSessionHasNoErrors();
    $file = fn () => UploadedFile::fake()->createWithContent('more.csv', "Customer Name,Phone Number\nExample again,+60123456789\nBrand new,+60123450001\n");
    $preview = $this->post('/customers/import', ['file' => $file(), 'customer_list_id' => $this->list], ['Accept' => 'application/json'])->assertCreated()
        ->assertJsonPath('summary.duplicate', 1)->assertJsonPath('summary.valid', 1)->assertJsonPath('list.id', $this->list)->assertJsonPath('list.is_new', false);
    $this->postJson('/customers/import/'.$preview->json('id').'/confirm', ['updates' => []])->assertOk()->assertJsonPath('summary.imported', 1)->assertJsonPath('list.id', $this->list);
    $this->assertDatabaseHas('customers', ['display_name' => 'Brand new', 'customer_list_id' => $this->list]);
    expect(DB::table('customer_lists')->count())->toBe(1);
    $foreign = (string) Str::uuid();
    DB::table('customer_lists')->insert(['id' => $foreign, 'organisation_id' => $this->org, 'branch_id' => $this->siblingBranch, 'name' => 'Sibling list', 'created_at' => now(), 'updated_at' => now()]);
    $this->post('/customers/import', ['file' => $file(), 'customer_list_id' => $foreign], ['Accept' => 'application/json'])->assertUnprocessable()->assertJsonValidationErrors('customer_list_id');
    $this->post('/customers', [...$this->payload, 'phone' => '+60123450002', 'ic' => '', 'customer_list_id' => $foreign])->assertSessionHasErrors('customer_list_id');
    $this->get('/customers?list='.$foreign)->assertInertia(fn ($page) => $page->where('filters.list', $this->list)->has('lists', 1));
    // An empty list is never the default tab.
    DB::table('customer_lists')->insert(['id' => (string) Str::uuid(), 'organisation_id' => $this->org, 'branch_id' => $this->branch, 'name' => 'Emptied list', 'created_at' => now()->addMinute(), 'updated_at' => now()]);
    $this->get('/customers')->assertInertia(fn ($page) => $page->where('filters.list', $this->list)->has('lists', 2));
    DB::table('customer_lists')->where('name', 'Emptied list')->delete();
    // An upload where nothing is imported creates no empty list.
    $empty = $this->post('/customers/import', ['file' => $file()], ['Accept' => 'application/json'])->assertCreated();
    $this->postJson('/customers/import/'.$empty->json('id').'/confirm', ['updates' => [], 'excluded' => [2, 3]])->assertOk()->assertJsonPath('summary.removed', 2)->assertJsonPath('list', null);
    expect(DB::table('customer_lists')->where('branch_id', $this->branch)->count())->toBe(1);
});

it('serializes imports on customer lists without locking branch metadata', function () {
    $queries = [];
    DB::listen(function ($query) use (&$queries) { $queries[] = strtolower($query->sql); });
    $file = fn () => UploadedFile::fake()->createWithContent('restricted-runtime.csv', "Customer Name,Phone Number\nTest List Import,+60125550000\n");
    $preview = $this->post('/customers/import', ['file' => $file(), 'customer_list_id' => $this->list], ['Accept' => 'application/json'])->assertCreated();
    $this->postJson('/customers/import/'.$preview->json('id').'/confirm', ['updates' => []])->assertOk()->assertJsonPath('summary.imported', 1);
    expect(collect($queries)->contains(fn ($sql) => str_contains($sql, '`customer_lists`') && str_contains($sql, 'for update')))->toBeTrue();
    expect(collect($queries)->contains(fn ($sql) => str_contains($sql, '`branches`') && str_contains($sql, 'for update')))->toBeFalse();
    $duplicate = $this->post('/customers/import', ['file' => $file(), 'customer_list_id' => $this->list], ['Accept' => 'application/json'])->assertCreated()->assertJsonPath('summary.duplicate', 1);
    $this->postJson('/customers/import/'.$duplicate->json('id').'/confirm', ['updates' => []])->assertOk()->assertJsonPath('summary.skipped', 1);
    expect(DB::table('customers')->where('customer_list_id', $this->list)->count())->toBe(1);
});

it('denies foreign and sibling branch IDs for reads, updates and archives', function () {
    foreach ([$this->foreign, $this->sibling] as $id) {
        $this->get('/auto-dialing?customer='.$id)->assertNotFound();
        $this->patch('/customers/'.$id, [...$this->payload, 'version' => 1])->assertNotFound();
        $this->delete('/customers/'.$id, ['version' => 1])->assertNotFound();
    }
    expect(DB::table('customers')->where('display_name', 'Hidden Customer')->count())->toBe(2);
});

it('rejects tenant overrides and unauthorised branch selection', function () {
    $this->post('/customers', [...$this->payload, 'organisation_id' => $this->otherOrg, 'branch_id' => $this->otherBranch])->assertSessionHasErrors(['organisation_id', 'branch_id']);
    $this->post('/workspace/branch', ['branch_id' => $this->siblingBranch])->assertForbidden();
    $this->withSession(['active_branch_id' => $this->otherBranch])->get('/customers')->assertForbidden();
});

it('enforces role restrictions and administrative two factor setup', function () {
    $this->actor->two_factor_secret = null;
    $this->actor->two_factor_confirmed_at = null;
    $this->actor->save();
    $this->get('/customers')->assertRedirect('/settings/security');
    setPermissionsTeamId($this->org);
    $this->actor->syncRoles(['agent']);
    setPermissionsTeamId(null);
    $this->post('/customers', $this->payload)->assertForbidden();
    $this->get('/reports/customers.csv')->assertForbidden();
    $this->get('/customers')->assertOk();
});

it('saves edits, rejects stale versions and permanently deletes a customer with its records', function () {
    $this->post('/customers', $this->payload)->assertSessionHasNoErrors();
    $id = DB::table('customers')->where('display_name', 'Example Customer')->value('id');
    $this->patch('/customers/'.$id, [...$this->payload, 'ic' => '', 'display_name' => 'Updated Customer', 'version' => 1])->assertSessionHasNoErrors();
    $this->assertDatabaseHas('customers', ['id' => $id, 'display_name' => 'Updated Customer', 'version' => 2]);
    $this->patch('/customers/'.$id, [...$this->payload, 'version' => 1])->assertSessionHasErrors('version');
    $lead = DB::table('leads')->where('customer_id', $id)->value('id');
    $this->post('/tasks', ['title' => 'Open follow-up', 'lead_id' => $lead, 'assigned_user_id' => $this->actor->id, 'due_on' => '2027-01-01'])->assertSessionHasNoErrors();
    $this->delete('/customers/'.$id, ['version' => 1])->assertSessionHasErrors('version');
    $this->delete('/customers/'.$id, ['version' => 2])->assertRedirect()->assertSessionHas('flash_title', 'Customer deleted');
    expect(DB::table('customers')->where('id', $id)->exists())->toBeFalse()
        ->and(DB::table('leads')->where('customer_id', $id)->exists())->toBeFalse()
        ->and(DB::table('customer_products')->where('customer_id', $id)->exists())->toBeFalse()
        ->and(DB::table('tasks')->where('lead_id', $lead)->exists())->toBeFalse();
    $this->assertDatabaseHas('audit_events', ['action' => 'customer.deleted', 'entity_id' => $id]);
});

it('filters the customer list by outcome, do not call, installation, HP code and sorts it', function () {
    $this->post('/customers', [...$this->payload, 'display_name' => 'Alpha Caller', 'legacy_hp_code' => 'HP-777'])->assertSessionHasNoErrors();
    $this->post('/customers', [...$this->payload, 'display_name' => 'Zulu Blocked', 'phone' => '+60129999999', 'ic' => '', 'action_status' => 'interested', 'do_not_call' => true, 'installed_on' => '', 'expires_on' => '', 'contract_months' => '', 'existing_product' => ''])->assertSessionHasNoErrors();
    $names = fn (string $query) => collect($this->get('/customers?'.$query)->assertOk()->viewData('page')['props']['customers']['data'])->pluck('display_name')->all();
    expect($names('outcome=interested'))->toBe(['Zulu Blocked'])
        ->and($names('dnc=yes'))->toBe(['Zulu Blocked'])
        ->and($names('dnc=no'))->toBe(['Alpha Caller'])
        ->and($names('installed=yes'))->toBe(['Alpha Caller'])
        ->and($names('installed=no'))->toBe(['Zulu Blocked'])
        ->and($names('search=HP-777'))->toBe(['Alpha Caller'])
        ->and($names('sort=name'))->toBe(['Alpha Caller', 'Zulu Blocked'])
        ->and($names('sort=name_desc'))->toBe(['Zulu Blocked', 'Alpha Caller']);
    // Sibling-branch "Hidden Customer" never leaks through any filter.
    expect($names('dnc=no&installed=no'))->not->toContain('Hidden Customer');
    $this->get('/customers?sort=price')->assertSessionHasErrors('sort');
    $this->get('/customers')->assertInertia(fn ($page) => $page->where('filters.sort', 'newest')->where('filters.outcome', ''));
});

it('filters reports and exports only authorised rows with CSV formula protection', function () {
    $this->post('/customers', [...$this->payload, 'display_name' => '=Example formula'])->assertSessionHasNoErrors();
    $response = $this->get('/reports/customers.csv?status=pending')->assertOk();
    expect($response->getContent())->toContain("'=Example formula")->not->toContain('Hidden Customer')->not->toContain('900101101234');
    $this->get('/reports?from=2026-11-20&to=2026-11-01')->assertSessionHasErrors('to');
    $empty = $this->get('/reports/customers.csv?status=active')->assertOk();
    expect($empty->getContent())->not->toContain('Example formula');
    $this->assertDatabaseHas('audit_events', ['action' => 'customer.exported', 'organisation_id' => $this->org]);
});

it('rejects task assignment across branches and permits a valid follow up', function () {
    $this->post('/customers', $this->payload)->assertSessionHasNoErrors();
    $lead = DB::table('leads')->value('id');
    $outsider = User::factory()->create();
    $task = ['lead_id' => $lead, 'assigned_user_id' => $outsider->id, 'title' => 'Call back', 'due_on' => '2026-11-20'];
    $this->post('/tasks', $task)->assertSessionHasErrors('assigned_user_id');
    $this->post('/tasks', [...$task, 'assigned_user_id' => $this->actor->id])->assertSessionHasNoErrors();
    $id = DB::table('tasks')->value('id');
    $this->patch('/tasks/'.$id, ['status' => 'completed', 'version' => 1])->assertSessionHasNoErrors();
    $this->assertDatabaseHas('tasks', ['id' => $id, 'status' => 'completed', 'version' => 2]);
});

it('lets managers set the branch WhatsApp template and approved editors', function () {
    $this->get('/tasks')->assertRedirect('/catalogue-template');
    $this->get('/catalogue-template')->assertOk()->assertInertia(fn ($page) => $page
        ->where('whatsapp.version', null)->where('whatsapp.can_manage', true)->has('categories'));
    $agent = User::factory()->create();
    $outsider = User::factory()->create();
    DB::table('branch_memberships')->insert(['user_id' => $agent->id, 'organisation_id' => $this->org, 'branch_id' => $this->branch, 'active' => true]);
    $save = ['body' => 'Hello from the branch.', 'editor_limit' => 1, 'editor_ids' => [$agent->id], 'version' => null];
    $this->put('/tasks/whatsapp-template', [...$save, 'editor_ids' => [$agent->id, $this->actor->id]])->assertSessionHasErrors('editor_ids');
    $this->put('/tasks/whatsapp-template', [...$save, 'editor_ids' => [$outsider->id]])->assertSessionHasErrors('editor_ids');
    $this->assertDatabaseCount('whatsapp_templates', 0);
    $this->put('/tasks/whatsapp-template', $save)->assertSessionHasNoErrors();
    $this->assertDatabaseHas('whatsapp_templates', ['organisation_id' => $this->org, 'branch_id' => $this->branch, 'body' => 'Hello from the branch.', 'version' => 1]);
    $this->assertDatabaseHas('whatsapp_template_editors', ['user_id' => $agent->id]);
    $this->put('/tasks/whatsapp-template', $save)->assertSessionHasErrors('version');
    $this->get('/auto-dialing')->assertOk()->assertInertia(fn ($page) => $page->where('whatsapp.body', 'Hello from the branch.'));

    setPermissionsTeamId($this->org);
    $agent->assignRole('agent');
    setPermissionsTeamId(null);
    $this->actingAs($agent);
    $this->put('/tasks/whatsapp-template', ['body' => 'Agent wording', 'version' => 1, 'editor_limit' => 9, 'editor_ids' => []])->assertSessionHasNoErrors();
    $this->assertDatabaseHas('whatsapp_templates', ['body' => 'Agent wording', 'editor_limit' => 1, 'version' => 2]);
    $this->assertDatabaseHas('whatsapp_template_editors', ['user_id' => $agent->id]);

    DB::table('whatsapp_template_editors')->delete();
    $this->put('/tasks/whatsapp-template', ['body' => 'Not allowed', 'version' => 2])->assertForbidden();
});

it('keeps the product catalog within its organisation and rejects foreign product IDs', function () {
    $data = ['category' => 'Water', 'name' => 'Example Model', 'model_code' => 'EXAMPLE-1', 'monthly_price' => '77.00', 'is_active' => true];
    $this->post('/products', $data)->assertSessionHasNoErrors();
    $foreignCategory = (string) Str::uuid();
    $foreignProduct = (string) Str::uuid();
    DB::table('product_categories')->insert(['id' => $foreignCategory, 'organisation_id' => $this->otherOrg, 'name' => 'Hidden Category']);
    DB::table('product_models')->insert(['id' => $foreignProduct, 'organisation_id' => $this->otherOrg, 'category_id' => $foreignCategory, 'name' => 'Hidden Product', 'model_code' => 'HIDDEN', 'monthly_price' => 10]);
    $this->patch('/products/'.$foreignProduct, [...$data, 'model_code' => 'OTHER', 'version' => 1])->assertNotFound();
    $response = $this->get('/products')->assertOk();
    expect($response->getContent())->not->toContain('Hidden Product');
    $this->delete('/products/'.$foreignProduct, ['version' => 1])->assertNotFound();
    $this->assertDatabaseHas('product_models', ['id' => $foreignProduct]);
});

it('filters, sorts and deletes catalog products', function () {
    $base = ['monthly_price' => '50.00', 'is_active' => true];
    $this->post('/products', [...$base, 'category' => 'Water Filter', 'name' => 'Aqua One', 'model_code' => 'AQ-1', 'monthly_price' => '120.00'])->assertSessionHasNoErrors();
    $this->post('/products', [...$base, 'category' => 'Mattress', 'name' => 'Sleep Lite', 'model_code' => 'SL-1', 'is_active' => false])->assertSessionHasNoErrors();
    $this->get('/products?search=aq')->assertOk()->assertInertia(fn ($page) => $page->has('products.data', 1)->where('products.data.0.name', 'Aqua One'));
    $this->get('/products?category=Mattress')->assertInertia(fn ($page) => $page->has('products.data', 1)->where('products.data.0.model_code', 'SL-1'));
    $this->get('/products?status=inactive')->assertInertia(fn ($page) => $page->has('products.data', 1)->where('filters.status', 'inactive'));
    $this->get('/products?sort=price_asc')->assertInertia(fn ($page) => $page->where('products.data.0.name', 'Sleep Lite'));
    $this->get('/products?sort=bogus')->assertSessionHasErrors('sort');

    $id = DB::table('product_models')->where('model_code', 'AQ-1')->value('id');
    $this->delete('/products/'.$id, ['version' => 2])->assertSessionHasErrors('version');
    $this->delete('/products/'.$id, ['version' => 1])->assertSessionHasNoErrors();
    $this->assertDatabaseMissing('product_models', ['id' => $id]);
    $this->assertDatabaseHas('audit_events', ['action' => 'product.deleted', 'entity_id' => $id]);

    setPermissionsTeamId($this->org);
    $this->actor->syncRoles(['agent']);
    setPermissionsTeamId(null);
    $other = DB::table('product_models')->where('model_code', 'SL-1')->value('id');
    $this->delete('/products/'.$other, ['version' => 1])->assertForbidden();
});

it('clears tenant state and permission scope after a failed request', function () {
    $this->patch('/customers/'.$this->foreign, [...$this->payload, 'version' => 1])->assertNotFound();
    expect(getPermissionsTeamId())->toBeNull();
    expect(fn () => app(TenantContext::class)->current())->toThrow(LogicException::class);
});

it('rolls back a customer edit when installation validation fails', function () {
    $this->post('/customers', $this->payload)->assertSessionHasNoErrors();
    $id = DB::table('customers')->where('display_name', 'Example Customer')->value('id');
    $this->patch('/customers/'.$id, [...$this->payload, 'display_name' => 'Must Roll Back', 'existing_product' => '', 'installed_on' => '', 'expires_on' => '', 'contract_months' => '', 'version' => 1])->assertSessionHasErrors('existing_product');
    $this->assertDatabaseHas('customers', ['id' => $id, 'display_name' => 'Example Customer', 'version' => 1]);
});

it('enforces composite tenant foreign keys in MySQL', function () {
    expect(fn () => DB::table('customer_products')->insert([
        'id' => (string) Str::uuid(), 'organisation_id' => $this->org, 'branch_id' => $this->branch,
        'customer_id' => $this->foreign, 'legacy_product_name' => 'Forbidden association',
    ]))->toThrow(QueryException::class);
});

it('rejects negative prices and stale product or task edits', function () {
    $data = ['category' => 'Water', 'name' => 'Versioned Model', 'model_code' => 'VERSION-1', 'monthly_price' => '77.00', 'is_active' => true];
    $this->post('/products', [...$data, 'monthly_price' => '-1'])->assertSessionHasErrors('monthly_price');
    $this->post('/products', $data)->assertSessionHasNoErrors();
    $id = DB::table('product_models')->value('id');
    $this->patch('/products/'.$id, [...$data, 'version' => 1])->assertSessionHasNoErrors();
    $this->patch('/products/'.$id, [...$data, 'version' => 1])->assertSessionHasErrors('version');
    expect(fn () => DB::table('product_models')->where('id', $id)->update(['monthly_price' => -1]))->toThrow(QueryException::class);
});

it('revokes workspace access when branch membership is disabled', function () {
    DB::table('branch_memberships')->where('user_id', $this->actor->id)->update(['active' => false]);
    $this->get('/customers')->assertForbidden();
    $this->post('/customers', $this->payload)->assertForbidden();
    $this->get('/reports/customers.csv')->assertForbidden();
});

it('sends full branch profiles to the auto dialing queue without exposing the IC', function () {
    $this->post('/customers', $this->payload)->assertSessionHasNoErrors();
    $this->get('/auto-dialing')->assertOk()->assertInertia(fn ($page) => $page->has('customers', 1)
        ->where('customers.0.display_name', 'Example Customer')
        ->where('customers.0.masked_ic', '••••••••1234')
        ->where('customers.0.installations.0.legacy_product_name', 'Existing Model')
        ->where('customers.0.leads.0.remark', 'Follow up next week.')
        ->missing('customers.0.ic')->missing('customers.0.ic_last_four'));
});

it('saves the auto dialing profile edit with a call-back reminder task', function () {
    $this->post('/customers', $this->payload)->assertSessionHasNoErrors();
    $id = DB::table('customers')->where('display_name', 'Example Customer')->value('id');
    $this->get('/auto-dialing')->assertOk()->assertInertia(fn ($page) => $page->where('outcomes.change_package', 'Change Package'));
    $this->patch('/customers/'.$id, [...$this->payload, 'ic' => '', 'action_status' => 'change_package', 'remark' => 'Waiting for bonus.', 'remind_in_months' => 6, 'version' => 1])
        ->assertSessionHasNoErrors()->assertRedirect();
    $lead = DB::table('leads')->where('customer_id', $id)->first();
    expect($lead->action_status)->toBe('change_package')->and($lead->remark)->toBe('Waiting for bonus.');
    $task = DB::table('tasks')->where('lead_id', $lead->id)->first();
    expect($task->title)->toBe('Call back Example Customer')
        ->and($task->assigned_user_id)->toBe($this->actor->id)
        ->and((string) $task->due_on)->toStartWith(now()->addMonthsNoOverflow(6)->toDateString());
    // No reminder means no task; an unsupported period is rejected.
    $this->patch('/customers/'.$id, [...$this->payload, 'ic' => '', 'version' => 2])->assertSessionHasNoErrors();
    $this->patch('/customers/'.$id, [...$this->payload, 'ic' => '', 'remind_in_months' => 3, 'version' => 3])->assertSessionHasErrors('remind_in_months');
    expect(DB::table('tasks')->where('lead_id', $lead->id)->count())->toBe(1);
});
