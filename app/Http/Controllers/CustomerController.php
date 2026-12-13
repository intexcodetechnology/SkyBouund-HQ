<?php

namespace App\Http\Controllers;

use App\Http\Requests\SaveCustomerRequest;
use App\Models\Customer;
use App\Models\Lead;
use App\Models\Task;
use App\Services\AuditLog;
use App\Services\CustomerService;
use App\Services\CustomerValidation;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Gate;
use Illuminate\Validation\Rule;
use Illuminate\Validation\ValidationException;
use Inertia\Inertia;
use Inertia\Response;

class CustomerController extends Controller
{
    public function index(Request $request): Response
    {
        Gate::authorize('viewAny', Customer::class);
        $filters = $request->validate(['search' => ['nullable', 'string', 'max:100'], 'status' => ['nullable', Rule::in(array_keys(config('crm.lifecycle')))]]);
        $customers = Customer::query()->with(['leads' => fn ($q) => $q->latest(), 'installations'])
            ->when($filters['search'] ?? null, function ($query, $search) {
                $phoneSearch = $search;
                if (preg_match('/^\+?[0-9\s().-]+$/D', $search)) {
                    $digits = preg_replace('/\D/', '', $search);
                    if (str_starts_with($digits, '00')) {
                        $digits = substr($digits, 2);
                    }
                    if ($digits !== '') {
                        $phoneSearch = $digits;
                    }
                }

                // Keep this OR grouped inside the existing tenant/branch scope.
                $query->where(fn ($match) => $match
                    ->where('display_name', 'like', '%'.addcslashes($search, '%_\\').'%')
                    ->orWhere('phone', 'like', '%'.addcslashes($phoneSearch, '%_\\').'%'));
            })
            ->when($filters['status'] ?? null, fn ($q, $status) => $q->where('lifecycle_status', $status))
            ->latest()->paginate(15)->withQueryString();
        app(AuditLog::class)->record($request->user()->id, 'customer.list_viewed', 'customer', metadata: ['count' => $customers->count()]);

        return Inertia::render('customers/index', ['customers' => $customers, 'filters' => $filters, 'lifecycle' => config('crm.lifecycle'), 'outcomes' => config('crm.outcomes')]);
    }

    public function store(SaveCustomerRequest $request): RedirectResponse
    {
        app(CustomerService::class)->save(null, $request->validated(), $request->user()->id);

        return to_route('customers.index')->with(['success' => 'The customer profile was created.', 'flash_title' => 'Customer created']);
    }

    public function update(SaveCustomerRequest $request, string $customer): RedirectResponse
    {
        app(CustomerService::class)->save($customer, $request->validated(), $request->user()->id);

        return to_route('customers.index')->with(['success' => 'The customer profile was updated.', 'flash_title' => 'Customer saved']);
    }

    /** Inline "Action Status" change from the customer table: updates only the current lead outcome. */
    public function outcome(Request $request, string $customer): RedirectResponse
    {
        $data = $request->validate([
            'action_status' => ['required', Rule::in(array_keys(config('crm.outcomes')))],
            'version' => ['required', 'integer', 'min:1'],
            'organisation_id' => ['prohibited'], 'branch_id' => ['prohibited'],
        ], CustomerValidation::messages());

        return DB::transaction(function () use ($request, $customer, $data) {
            $record = Customer::query()->lockForUpdate()->findOrFail($customer);
            Gate::authorize('update', $record);
            if ($record->version !== (int) $data['version']) {
                throw ValidationException::withMessages(['version' => 'This customer changed. Reload before saving.']);
            }
            $lead = $record->leads()->latest('created_at')->lockForUpdate()->first() ?? new Lead(['customer_id' => $record->id]);
            $previous = $lead->action_status;
            $lead->action_status = $data['action_status'];
            $lead->version = $lead->exists ? $lead->version + 1 : 1;
            $lead->save();
            $record->version++;
            $record->save();
            app(AuditLog::class)->record($request->user()->id, 'customer.outcome_updated', 'customer', $record->id, ['from' => $previous, 'to' => $data['action_status']]);

            return back()->with('success', 'Action status updated to '.config('crm.outcomes')[$data['action_status']].'.');
        });
    }

    public function destroy(Request $request, string $customer): RedirectResponse
    {
        return DB::transaction(function () use ($request, $customer) {
            $data = $request->validate(['version' => ['required', 'integer', 'min:1']]);
            $record = Customer::query()->lockForUpdate()->findOrFail($customer);
            Gate::authorize('delete', $record);
            if ($record->version !== (int) $data['version']) {
                throw ValidationException::withMessages(['version' => 'This customer changed. Reload before archiving.']);
            }
            // Preserve business history and avoid stranding outstanding work.
            if (Task::whereIn('lead_id', $record->leads()->select('id'))->whereIn('status', ['open', 'in_progress'])->lockForUpdate()->first()) {
                throw ValidationException::withMessages(['archive' => 'Complete or cancel outstanding tasks before archiving.']);
            }
            $record->delete();
            app(AuditLog::class)->record($request->user()->id, 'customer.archived', 'customer', $record->id);

            return back()->with(['success' => 'Customer archived. Historical records retained.', 'flash_title' => 'Customer archived']);
        });
    }
}
