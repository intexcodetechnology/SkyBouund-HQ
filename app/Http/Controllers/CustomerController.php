<?php

namespace App\Http\Controllers;

use App\Http\Requests\SaveCustomerRequest;
use App\Models\Customer;
use App\Models\CustomerList;
use App\Models\Lead;
use App\Models\ProductModel;
use App\Models\Task;
use App\Services\AgentTeam;
use App\Services\AuditLog;
use App\Services\CustomerService;
use App\Services\CustomerValidation;
use App\Services\Tenancy\TenantContext;
use App\Services\WorkspaceAuthority;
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
    /** Customer list sort options: key => label. */
    public const SORTS = ['newest' => 'Newest first', 'oldest' => 'Oldest first', 'name' => 'Name A–Z', 'name_desc' => 'Name Z–A'];

    public function index(Request $request): Response
    {
        Gate::authorize('viewAny', Customer::class);
        $filters = $request->validate([
            'search' => ['nullable', 'string', 'max:100'],
            'agent' => ['nullable', 'integer'],
            'status' => ['nullable', Rule::in(array_keys(config('crm.lifecycle')))],
            'outcome' => ['nullable', Rule::in(array_keys(config('crm.outcomes')))],
            'dnc' => ['nullable', Rule::in(['yes', 'no'])],
            'installed' => ['nullable', Rule::in(['yes', 'no'])],
            'sort' => ['nullable', Rule::in(array_keys(self::SORTS))],
            // all | manual (no list) | a customer list id (one upload)
            'list' => ['nullable', 'string', 'max:36'],
        ]);
        $sort = $filters['sort'] ?? 'newest';
        $admin = app(WorkspaceAuthority::class)->admin($request->user());
        if ($filters['agent'] ?? null) {
            abort_unless($admin && ((int) $filters['agent'] === $request->user()->id || app(AgentTeam::class)->contains($request->user(), (int) $filters['agent'])), 403);
        }
        $lists = CustomerList::query()->withCount('customers')->latest()->orderByDesc('id')->get(['id', 'name', 'created_at']);
        $manualCount = Customer::whereNull('customer_list_id')->count();
        // One list per upload. Default to the list holding the most recently added
        // customer (imported or added by hand); a search from
        // another page (dashboard, auto-dialing) looks across every list.
        $list = $filters['list'] ?? null;
        if ($list !== 'all' && $list !== 'manual' && ! $lists->contains('id', $list)) {
            $latest = Customer::query()->latest()->orderByDesc('id')->first(['id', 'customer_list_id', 'created_at']);
            $list = ! empty($filters['search']) || ! $latest ? 'all' : ($latest->customer_list_id ?? 'manual');
        }
        $customers = Customer::query()->with(['leads' => fn ($q) => $q->latest(), 'installations'])
            ->when($filters['agent'] ?? null, fn ($q, $agent) => $q->where('assigned_user_id', $agent))
            ->when($list === 'manual', fn ($q) => $q->whereNull('customer_list_id'))
            ->when($list !== 'all' && $list !== 'manual', fn ($q) => $q->where('customer_list_id', $list))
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
                    ->orWhere('phone', 'like', '%'.addcslashes($phoneSearch, '%_\\').'%')
                    ->orWhere('legacy_hp_code', 'like', '%'.addcslashes($search, '%_\\').'%'));
            })
            ->when($filters['status'] ?? null, fn ($q, $status) => $q->where('lifecycle_status', $status))
            // Customers currently carry one lead case; the UI edits the latest one.
            ->when($filters['outcome'] ?? null, fn ($q, $outcome) => $q->whereHas('leads', fn ($lead) => $lead->where('action_status', $outcome)))
            ->when($filters['dnc'] ?? null, fn ($q, $dnc) => $q->where('do_not_call', $dnc === 'yes'))
            ->when($filters['installed'] ?? null, fn ($q, $installed) => $installed === 'yes'
                ? $q->whereHas('installations', fn ($i) => $i->whereNotNull('installed_on'))
                : $q->whereDoesntHave('installations', fn ($i) => $i->whereNotNull('installed_on')))
            ->when($sort === 'newest', fn ($q) => $q->latest()->orderByDesc('id'))
            ->when($sort === 'oldest', fn ($q) => $q->oldest()->orderBy('id'))
            ->when($sort === 'name', fn ($q) => $q->orderBy('display_name'))
            ->when($sort === 'name_desc', fn ($q) => $q->orderByDesc('display_name'))
            ->paginate(15)->withQueryString();
        app(AuditLog::class)->record($request->user()->id, 'customer.list_viewed', 'customer', metadata: ['count' => $customers->count()]);

        return Inertia::render(app(WorkspaceAuthority::class)->page('customers', ['agent']), [
            'customers' => $customers,
            'agentOptions' => $admin ? DB::table('branch_memberships as m')->join('users as u', 'u.id', '=', 'm.user_id')->where('m.organisation_id', app(TenantContext::class)->current()['organisation_id'])->where('m.branch_id', app(TenantContext::class)->current()['branch_id'])->get(['u.id', 'u.name']) : [],
            'filters' => [
                'search' => $filters['search'] ?? '', 'status' => $filters['status'] ?? '', 'outcome' => $filters['outcome'] ?? '',
                'dnc' => $filters['dnc'] ?? '', 'installed' => $filters['installed'] ?? '', 'sort' => $sort, 'list' => $list,
                'agent' => (string) ($filters['agent'] ?? ''),
            ],
            'lists' => $lists->map(fn (CustomerList $item) => ['id' => $item->id, 'name' => $item->name, 'created_at' => $item->created_at->toIso8601String(), 'count' => $item->customers_count])->values(),
            'manual_count' => $manualCount,
            'sorts' => self::SORTS,
            'lifecycle' => config('crm.lifecycle'),
            'outcomes' => config('crm.outcomes'),
            'catalogProducts' => ProductModel::where('is_active', true)->orderBy('name')->get(['id', 'name', 'model_code', 'contract_months']),
        ]);
    }

    public function store(SaveCustomerRequest $request): RedirectResponse
    {
        $customer = app(CustomerService::class)->save(null, $request->validated(), $request->user()->id);

        // Return to the tab the customer was added to.
        return to_route('customers.index', ['list' => $customer->customer_list_id ?? 'manual'])->with(['success' => 'The customer profile was created.', 'flash_title' => 'Customer created']);
    }

    public function update(SaveCustomerRequest $request, string $customer): RedirectResponse
    {
        app(CustomerService::class)->save($customer, $request->validated(), $request->user()->id);

        return back()->with(['success' => 'The customer profile was updated.', 'flash_title' => 'Customer saved']);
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
                throw ValidationException::withMessages(['version' => 'This customer changed. Reload before deleting.']);
            }
            // Permanent delete after user confirmation. Foreign keys restrict deletes,
            // so remove children first: tasks → leads and installations → customer.
            $leadIds = $record->leads()->lockForUpdate()->pluck('id');
            $tasks = Task::whereIn('lead_id', $leadIds)->lockForUpdate()->delete();
            $leads = $record->leads()->delete();
            $installations = $record->installations()->delete();
            $record->forceDelete();
            // Audit keeps who/when and counts only; no customer details remain.
            app(AuditLog::class)->record($request->user()->id, 'customer.deleted', 'customer', $record->id, ['leads' => $leads, 'installations' => $installations, 'tasks' => $tasks]);

            return back()->with(['success' => $record->display_name.' was permanently deleted.', 'flash_title' => 'Customer deleted']);
        });
    }
}
