<?php

namespace App\Services;

use App\Models\Customer;
use App\Models\CustomerImportBatch;
use App\Models\CustomerList;
use App\Models\User;
use App\Services\Tenancy\TenantContext;
use Illuminate\Database\Eloquent\Collection;
use Illuminate\Http\UploadedFile;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Gate;
use Illuminate\Support\Facades\Validator;
use Illuminate\Validation\ValidationException;

final class CustomerImport
{
    public const HEADERS = ['Customer Name', 'Phone Number', 'Customer Lifecycle', 'Lead Outcome', 'IC Number', 'HP Code / Source Reference', 'Customer Address', 'Existing Product / Model', 'Installation Date', 'Expiry Date', 'Contract Length (Months)', 'Do Not Call', 'Latest Lead Remark'];

    public const FIELDS = ['display_name', 'phone', 'lifecycle_status', 'action_status', 'ic', 'legacy_hp_code', 'address', 'existing_product', 'installed_on', 'expires_on', 'contract_months', 'do_not_call', 'remark'];

    /**
     * Each upload goes into its own customer list: a new list named after the file,
     * or an existing list the user picked. Duplicate checks only look inside that list.
     */
    public function preview(UploadedFile $file, User $actor, ?string $listId = null): CustomerImportBatch
    {
        Gate::authorize('create', Customer::class);
        Gate::authorize('viewAny', Customer::class);
        $list = $listId ? CustomerList::findOrFail($listId) : null;
        $target = $list ? ['id' => $list->id, 'name' => $list->name] : ['id' => null, 'name' => $this->listName($file)];
        $source = app(CustomerSpreadsheetReader::class)->read($file);
        $normalizer = app(CustomerImportNormalizer::class);
        $headers = [];
        $mapping = [];
        foreach (array_shift($source) ?? [] as $column => $name) {
            $key = $this->key((string) $name);
            if (in_array($key, ['organisation_id', 'organization_id', 'branch_id', 'user_id', 'id', 'version'], true)) {
                $this->fail('Organization, branch and record identifiers cannot be imported.');
            }
            $field = $normalizer->field((string) $name);
            $headers[$column] = $field;
            $mapping[] = ['column' => mb_substr((string) $name, 0, 100), 'field' => $field ? self::HEADERS[array_search($field, self::FIELDS, true)] : 'Ignored'];
        }
        $mapped = array_values(array_filter($headers));
        if (! in_array('display_name', $mapped, true) || ! in_array('phone', $mapped, true) || count(array_unique($mapped)) !== count($mapped)) {
            $this->fail('Include Customer Name and Phone Number headers, mapped once each. Use the Excel template if column names cannot be detected.');
        }
        $rows = [];
        $seen = [];
        foreach ($source as $index => $values) {
            if (! array_filter($values, fn ($value) => trim((string) $value) !== '')) {
                continue;
            }
            $data = [];
            foreach ($headers as $column => $field) {
                if ($field) {
                    $value = trim((string) ($values[$column] ?? ''));
                    $data[$field] = $value === '' ? null : $value;
                }
            }
            $provided = array_keys(array_filter($data, fn ($value) => $value !== null));
            [$data, $corrections] = $normalizer->normalize($data);
            $data['lifecycle_status'] ??= 'pending';
            $data['action_status'] ??= 'new';
            $data['do_not_call'] = match (strtolower(trim((string) ($data['do_not_call'] ?? 'false')))) {
                '1', 'true', 'yes', 'y', 'ya' => true,
                '0', 'false', 'no', 'n', 'tidak' => false,
                default => $data['do_not_call'] ?? null,
            };
            $validator = $this->validator($data);
            $row = ['row' => $index + 2, 'data' => $data, 'provided' => $provided, 'status' => 'valid', 'errors' => [], 'corrections' => $corrections, 'can_update' => false];
            if ($validator->fails()) {
                $row['status'] = 'invalid';
                $row['errors'] = $validator->errors()->all();
            } else {
                $data = $validator->validated();
                $row['data'] = $data;
                $keys = ['phone:'.$data['phone']];
                if (! empty($data['ic'])) {
                    $keys[] = 'ic:'.$data['ic'];
                }
                $matches = $this->matches($data, $target['id']);
                foreach ($matches as $match) {
                    $keys[] = 'customer:'.$match->id;
                }
                $earlier = array_values(array_intersect_key($seen, array_flip($keys)));
                if ($earlier) {
                    $row['status'] = 'duplicate';
                    $row['errors'] = ['Potential duplicate of spreadsheet row '.min($earlier).'. This row will be skipped.'];
                } elseif ($matches->count() > 0) {
                    $row['status'] = 'duplicate';
                    if ($matches->count() === 1) {
                        $customer = $matches->first();
                        $row['customer_id'] = $customer->id;
                        $row['version'] = $customer->version;
                        $row['existing_name'] = $customer->display_name;
                        $conflict = ! empty($data['ic']) && $customer->ic && ! hash_equals($customer->ic, $data['ic']);
                        $row['can_update'] = ! $conflict && Gate::allows('update', $customer);
                        $row['errors'] = [$conflict ? 'Phone match has a different IC. Review this customer manually.' : 'Potential match by exact phone or IC in this customer list. Skipped unless explicitly selected for update.'];
                    } else {
                        $row['errors'] = ['Multiple existing customers match. Resolve this duplicate manually; no automatic update is allowed.'];
                    }
                }
                foreach ($keys as $key) {
                    $seen[$key] ??= $row['row'];
                }
            }
            $rows[] = $row;
        }
        if (! $rows) {
            $this->fail('The file contains no customer rows.');
        }
        $summary = ['total' => count($rows), 'valid' => 0, 'invalid' => 0, 'duplicate' => 0];
        foreach ($rows as $row) {
            $summary[$row['status']]++;
        }
        $batch = CustomerImportBatch::create(['user_id' => $actor->id, 'status' => 'preview', 'payload' => ['rows' => $rows, 'mapping' => $mapping, 'list' => $target], 'report' => $this->report($rows), 'summary' => $summary, 'expires_at' => now()->addMinutes(30)]);
        app(AuditLog::class)->record($actor->id, 'customer_import.previewed', 'customer_import', $batch->id, $summary);

        return $batch;
    }

    public function find(string $id, User $actor): CustomerImportBatch
    {
        Gate::authorize('create', Customer::class);
        Gate::authorize('viewAny', Customer::class);
        $batch = CustomerImportBatch::where('user_id', $actor->id)->findOrFail($id);
        if ($batch->expires_at->isPast()) {
            $this->fail('This import has expired. Upload the spreadsheet again.');
        }

        return $batch;
    }

    /** @return array<string, mixed> */
    public function present(CustomerImportBatch $batch): array
    {
        $result = ['id' => $batch->id, 'status' => $batch->status, 'summary' => $batch->summary, 'expires_at' => $batch->expires_at->toIso8601String(), 'report_url' => '/customers/import/'.$batch->id.'/errors', 'mapping' => [], 'rows' => [], 'list' => null];
        if ($batch->customer_list_id) {
            $list = CustomerList::find($batch->customer_list_id);
            $result['list'] = $list ? ['id' => $list->id, 'name' => $list->name, 'is_new' => false] : null;
        }
        if ($batch->status === 'preview') {
            $payload = $batch->payload;
            $target = $payload['list'] ?? ['id' => null, 'name' => 'Customer upload'];
            $result['list'] = ['id' => $target['id'], 'name' => $target['name'], 'is_new' => $target['id'] === null];
            $result['mapping'] = $payload['mapping'];
            foreach ($payload['rows'] as $row) {
                $fields = $row['data'];
                $fields['ic'] = preg_match('/^[0-9]{12}$/D', $fields['ic'] ?? '') ? '••••••••'.substr($fields['ic'], -4) : (! empty($fields['ic']) ? 'Invalid IC (hidden)' : '—');
                $result['rows'][] = ['row' => $row['row'], 'fields' => $fields, 'status' => $row['status'], 'errors' => $row['errors'], 'corrections' => $row['corrections'] ?? [], 'can_update' => $row['can_update'], 'existing_name' => $row['existing_name'] ?? null];
            }
        }

        return $result;
    }

    /**
     * @param  list<int>  $updates  duplicate rows the user chose to update
     * @param  list<int>  $excluded  rows the user deselected or removed during review
     */
    public function confirm(string $id, array $updates, User $actor, array $excluded = []): CustomerImportBatch
    {
        return DB::transaction(function () use ($id, $updates, $actor, $excluded) {
            $batch = $this->find($id, $actor);
            $batch = CustomerImportBatch::where('user_id', $actor->id)->lockForUpdate()->findOrFail($batch->id);
            if ($batch->status === 'completed') {
                return $batch;
            }
            if ($batch->status !== 'preview' || ! $batch->payload) {
                $this->fail('This import is no longer available. Upload the spreadsheet again.');
            }
            $rows = $batch->payload['rows'];
            $target = $batch->payload['list'] ?? ['id' => null, 'name' => 'Customer upload'];
            $listId = $target['id'];
            if ($listId && ! CustomerList::whereKey($listId)->lockForUpdate()->exists()) {
                $this->fail('The customer list chosen for this import no longer exists. Upload the spreadsheet again.');
            }
            foreach ($updates as $number) {
                $row = collect($rows)->firstWhere('row', $number);
                if (! $row || $row['status'] !== 'duplicate' || ! $row['can_update']) {
                    $this->fail('Only explicitly permitted duplicate rows may update an existing customer.');
                }
            }
            if (array_intersect($updates, $excluded)) {
                $this->fail('A removed row cannot also be selected to update an existing customer.');
            }
            if ($updates && ! $actor->can('customers.update')) {
                abort(403);
            }
            $scope = app(TenantContext::class)->current();
            DB::table('branches')->where('organisation_id', $scope['organisation_id'])->where('id', $scope['branch_id'])->lockForUpdate()->first();
            $summary = ['total' => count($rows), 'imported' => 0, 'updated' => 0, 'skipped' => 0, 'removed' => 0, 'failed' => 0];
            foreach ($rows as &$row) {
                if (in_array($row['row'], $excluded, true)) {
                    $row['status'] = 'removed';
                    $row['errors'] = ['Removed during review. Not imported.'];
                } elseif ($row['status'] === 'invalid') {
                    $row['status'] = 'failed';
                } elseif ($row['status'] === 'duplicate' && ! in_array($row['row'], $updates, true)) {
                    $row['status'] = 'skipped';
                } else {
                    $matches = $this->matches($row['data'], $listId, true);
                    $customer = null;
                    $data = $row['data'];
                    if ($row['status'] === 'duplicate') {
                        $customer = Customer::whereKey($row['customer_id'])->lockForUpdate()->first();
                        if (! $customer || $matches->count() !== 1 || $matches->first()->id !== $customer->id || $customer->version !== $row['version']) {
                            $row['status'] = 'failed';
                            $row['errors'] = ['The matched customer changed after preview. Upload again to review current data.'];
                            $summary['failed']++;

                            continue;
                        }
                        Gate::authorize('update', $customer);
                        $data = $this->merge($customer, $row);
                    } elseif ($matches->isNotEmpty()) {
                        $row['status'] = 'skipped';
                        $row['errors'] = ['A potential duplicate appeared after preview. Skipped; upload again to review it.'];
                        $summary['skipped']++;

                        continue;
                    }
                    $validator = $this->validator($data);
                    if ($validator->fails()) {
                        $row['status'] = 'failed';
                        $row['errors'] = $validator->errors()->all();
                    } else {
                        try {
                            $values = $validator->validated();
                            if (! $customer) {
                                // Create the new list only when its first customer is saved: no empty tabs.
                                $listId ??= CustomerList::create(['name' => $target['name'], 'created_by' => $actor->id])->id;
                                $values['customer_list_id'] = $listId;
                            }
                            app(CustomerService::class)->save($customer?->id, $values, $actor->id);
                            $row['status'] = $customer ? 'updated' : 'imported';
                            $row['errors'] = [];
                        } catch (ValidationException $exception) {
                            $row['status'] = 'failed';
                            $row['errors'] = array_merge(...array_values($exception->errors()));
                        }
                    }
                }
                $summary[$row['status']]++;
            }
            unset($row);
            $batch->update(['status' => 'completed', 'customer_list_id' => $listId, 'payload' => null, 'report' => $this->report($rows), 'summary' => $summary, 'expires_at' => now()->addDay()]);
            app(AuditLog::class)->record($actor->id, 'customer_import.completed', 'customer_import', $batch->id, $summary);

            return $batch;
        });
    }

    public function discard(CustomerImportBatch $batch, User $actor): void
    {
        DB::transaction(function () use ($batch, $actor) {
            $current = CustomerImportBatch::where('user_id', $actor->id)->lockForUpdate()->findOrFail($batch->id);
            if ($current->status === 'preview') {
                $current->update(['status' => 'cancelled', 'payload' => null, 'expires_at' => now()]);
                app(AuditLog::class)->record($actor->id, 'customer_import.cancelled', 'customer_import', $batch->id);
            }
        });
    }

    /**
     * @param  array<string, mixed>  $data
     * @return Collection<int, Customer>
     */
    private function matches(array $data, ?string $listId, bool $lock = false): Collection
    {
        if (! $listId) {
            // A new list starts empty; in-file duplicates are caught separately.
            return new Collection;
        }
        $query = Customer::where('customer_list_id', $listId)->where(function ($query) use ($data) {
            $query->where('phone', $data['phone']);
            if (! empty($data['ic'])) {
                $query->orWhere('ic_last_four', substr($data['ic'], -4));
            }
        });
        if ($lock) {
            $query->lockForUpdate();
        }

        return $query->get()->filter(fn ($customer) => $customer->phone === $data['phone'] || (! empty($data['ic']) && $customer->ic && hash_equals($customer->ic, $data['ic'])))->values();
    }

    /**
     * @param  array<string, mixed>  $row
     * @return array<string, mixed>
     */
    private function merge(Customer $customer, array $row): array
    {
        $lead = $customer->leads()->latest('created_at')->first();
        $installation = $customer->installations()->oldest()->first();
        $data = ['display_name' => $customer->display_name, 'phone' => $customer->phone, 'ic' => null, 'address' => $customer->address, 'legacy_hp_code' => $customer->legacy_hp_code, 'lifecycle_status' => $customer->lifecycle_status, 'action_status' => $lead->action_status ?? 'new', 'remark' => $lead?->remark, 'do_not_call' => $customer->do_not_call, 'existing_product' => $installation?->legacy_product_name, 'installed_on' => $installation?->installed_on?->format('Y-m-d'), 'expires_on' => $installation?->expires_on?->format('Y-m-d'), 'contract_months' => $installation?->contract_months, 'version' => $row['version']];
        foreach ($row['provided'] as $field) {
            $data[$field] = $row['data'][$field];
        }

        return $data;
    }

    /**
     * @param  list<array<string, mixed>>  $rows
     * @return list<array{row: int, status: string, errors: list<string>}>
     */
    private function report(array $rows): array
    {
        return array_map(fn ($row) => ['row' => $row['row'], 'status' => $row['status'], 'errors' => $row['errors']], $rows);
    }

    /** @param array<string, mixed> $data */
    private function validator(array $data): \Illuminate\Contracts\Validation\Validator
    {
        return Validator::make($data, CustomerValidation::forData($data, isset($data['version'])), CustomerValidation::messages(), CustomerValidation::attributes());
    }

    /** Default list name: the uploaded file's name without its extension. */
    private function listName(UploadedFile $file): string
    {
        $name = trim(preg_replace('/\s+/u', ' ', pathinfo($file->getClientOriginalName(), PATHINFO_FILENAME)) ?? '');

        return mb_substr($name !== '' ? $name : 'Customer upload', 0, 150);
    }

    private function key(string $value): string
    {
        return trim(preg_replace('/[^a-z0-9]+/', '_', strtolower(ltrim($value, "\xEF\xBB\xBF"))), '_');
    }

    private function fail(string $message): never
    {
        throw ValidationException::withMessages(['file' => $message]);
    }
}
