<?php

namespace App\Services;

use App\Models\Customer;
use App\Models\Lead;
use App\Models\Task;
use App\Services\Tenancy\TenantContext;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Gate;
use Illuminate\Validation\ValidationException;

final class CustomerService
{
    /**
     * @param  array<string, mixed>  $data
     * @param  'form'|'import'  $source  imports are kept out of agent work reports
     */
    public function save(?string $id, array $data, int $actorId, string $source = 'form'): Customer
    {
        return DB::transaction(function () use ($id, $data, $actorId, $source) {
            $customer = $id ? Customer::query()->lockForUpdate()->findOrFail($id) : new Customer;
            if (! $id) {
                $customer->assigned_user_id = $actorId;
            }
            Gate::authorize($id ? 'update' : 'create', $id ? $customer : Customer::class);
            if ($id) {
                if ($customer->version !== (int) $data['version']) {
                    throw ValidationException::withMessages(['version' => 'This customer changed. Reload before saving.']);
                }
            }
            $customer->fill(collect($data)->only(['display_name', 'phone', 'address', 'legacy_hp_code', 'lifecycle_status', 'do_not_call'])->all());
            if (! $id && ! empty($data['customer_list_id'])) {
                // The list is set once at creation; edits never move a customer between lists.
                $customer->customer_list_id = $data['customer_list_id'];
            }
            if (! $id && ! array_key_exists('do_not_call', $data)) {
                $customer->do_not_call = false;
            }
            if (! empty($data['ic'])) {
                $customer->ic = $data['ic'];
                $customer->ic_last_four = substr($data['ic'], -4);
            }
            $customer->version = $id ? $customer->version + 1 : 1;
            $customer->save();
            $lead = $customer->leads()->latest('created_at')->first() ?? new Lead(['customer_id' => $customer->id]);
            $previous = $lead->action_status;
            $lead->action_status = $data['action_status'];
            $lead->remark = $data['remark'] ?? null;
            $lead->version = $lead->exists ? $lead->version + 1 : 1;
            $lead->save();
            $installation = $customer->installations()->oldest()->first();
            if ($installation?->legacy_product_name && empty($data['existing_product'])) {
                throw ValidationException::withMessages(['existing_product' => 'An existing installation must retain its product name.']);
            }
            if (collect($data)->only(['existing_product', 'installed_on', 'expires_on', 'contract_months'])->filter(fn ($value) => $value !== null && $value !== '')->isNotEmpty()) {
                $values = ['legacy_product_name' => $data['existing_product'] ?? null, 'installed_on' => $data['installed_on'] ?? null, 'expires_on' => $data['expires_on'] ?? null, 'contract_months' => $data['contract_months'] ?? null];
                $installation ? $installation->update($values) : $customer->installations()->create($values);
            }
            app(AuditLog::class)->record($actorId, $id ? 'customer.updated' : 'customer.created', 'customer', $customer->id, [
                'fields' => array_keys($data),
                // Same keys as customer.outcome_updated, so reports read both alike.
                ...($previous !== $data['action_status'] ? ['from' => $previous, 'to' => $data['action_status']] : []),
                'source' => $source,
            ]);
            if (! empty($data['remind_in_months'])) {
                $this->remind($customer, $lead, (int) $data['remind_in_months'], $actorId, $data['remark'] ?? null);
            }

            return $customer;
        });
    }

    /** A call-back reminder becomes a follow-up task for the agent who set it. */
    private function remind(Customer $customer, Lead $lead, int $months, int $actorId, ?string $remark): void
    {
        $member = DB::table('branch_memberships')->where(app(TenantContext::class)->current())
            ->where('user_id', $actorId)->where('active', true)->exists();
        if (! $member) {
            throw ValidationException::withMessages(['remind_in_months' => 'Only active branch members can set a reminder.']);
        }
        $task = Task::create([
            'lead_id' => $lead->id,
            'assigned_user_id' => $actorId,
            'title' => 'Call back '.$customer->display_name,
            'description' => filled($remark) ? $remark : null,
            'due_on' => now()->addMonthsNoOverflow($months)->toDateString(),
        ]);
        app(AuditLog::class)->record($actorId, 'task.created', 'task', $task->id);
    }
}
