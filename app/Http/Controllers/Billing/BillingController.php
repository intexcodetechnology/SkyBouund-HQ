<?php

namespace App\Http\Controllers\Billing;

use App\Http\Controllers\Controller;
use App\Models\Billing\Invoice;
use App\Models\Billing\Payment;
use App\Models\Billing\Plan;
use App\Models\Billing\Registration;
use App\Models\Billing\Subscription;
use App\Models\Customer;
use App\Services\AgentTeam;
use App\Services\Billing\AgentCapacity;
use App\Services\Billing\BillingAccess;
use App\Services\Billing\BillingConfiguration;
use App\Services\Billing\BillingHistory;
use App\Services\Billing\BillingService;
use App\Services\Billing\InvoicePdf;
use App\Services\Billing\SubscriberBilling;
use App\Services\Tenancy\TenantContext;
use Illuminate\Database\Eloquent\Collection;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;
use Inertia\Inertia;
use Inertia\Response;

final class BillingController extends Controller
{
    /** @return array{0: list<string>, 1: string|null, 2: Collection<int, Subscription>} The Admin's organizations, the selected one and its orders. */
    private function selection(Request $r): array
    {
        $ids = app(BillingAccess::class)->organisationIds($r->user());
        $r->validate(['organisation' => 'nullable|uuid']);
        $selected = $r->filled('organisation') ? $r->string('organisation')->value() : ($ids[0] ?? null);
        abort_if($selected && ! in_array($selected, $ids, true), 404);
        if ($selected) {
            app(AgentCapacity::class)->cancelExpired($selected);
        }

        return [$ids, $selected, Subscription::where(fn ($q) => $q->where('organisation_id', $selected)->when(! $selected, fn ($q) => $q->where('buyer_id', $r->user()->id)))->latest()->orderByDesc('id')->get()];
    }

    public function index(Request $r): Response
    {
        $access = app(BillingAccess::class);
        [$ids, $selected, $orders] = $this->selection($r);
        $billingHistory = app(BillingHistory::class);
        $filters = $billingHistory->filters($r);
        $current = ($selected ? $access->current($selected) : null) ?? $orders->first(fn ($order) => $order->purchase_type !== 'extra_users' && in_array($order->status, ['active', 'expired', 'cancelled', 'suspended'], true)) ?? $orders->first();
        $history = $billingHistory->query($orders->pluck('id')->all(), $filters, $billingHistory->timezone($selected))->paginate(10)->withQueryString();
        $configuration = app(BillingConfiguration::class);
        $plan = $current && $current->purchase_type === 'subscription' ? Plan::find($current->plan_id) : $configuration->standardPlan();
        $state = app(SubscriberBilling::class)->state($selected);
        if ($plan) {
            $plan = $configuration->quotedPlan($r->user(), $plan);
        }

        return Inertia::render('billing/index', [
            'orders' => $orders, 'currentSubscription' => $current,
            'organisations' => DB::connection('billing')->table('organisations')->whereIn('id', $ids)->get(),
            'selectedOrganisation' => $selected, 'registration' => Registration::where('user_id', $r->user()->id)->first(),
            'payments' => $history->items(), 'transactionPagination' => ['current_page' => $history->currentPage(), 'last_page' => $history->lastPage(), 'total' => $history->total(), 'links' => $history->linkCollection()],
            'billingState' => $state,
            'capacityUsage' => $current && $current->purchase_type === 'subscription' ? app(AgentCapacity::class)->usage($current, $r->user()->id) : null,
            'historyFilters' => $filters,
            'seatPlan' => $selected ? $this->seatPlan($selected) : null,
            'team' => $this->team($r, $selected),
            'availablePlan' => $configuration->ready() && $configuration->dummyEnabled() && $plan && $configuration->available($plan) ? $plan : null,
            'dummyEnabled' => $configuration->dummyEnabled(),
            'mailConfigured' => ! in_array(config('mail.default'), ['log', 'array'], true),
        ]);
    }

    /** @return array<string, mixed>|null What the Admin pays for seats now and from the next renewal. */
    private function seatPlan(string $org): ?array
    {
        $current = app(BillingAccess::class)->current($org);
        if (! $current || $current->purchase_type !== 'subscription') {
            return null;
        }
        $capacity = app(AgentCapacity::class);
        $extras = $capacity->extras($current);
        $renewal = $capacity->renewal($current);

        return ['extra' => $extras['quantity'], 'included' => $capacity->limits($current)['users'] - $extras['quantity'],
            'removable' => $capacity->removable($current), 'reduction' => (int) $current->seat_reduction,
            'rate' => (int) (app(BillingConfiguration::class)->get()['extra_agent_monthly_amount'] ?? 0), 'dummy_enabled' => app(BillingConfiguration::class)->dummyEnabled(),
            'renewal_amount' => $renewal['subtotal'], 'renewal_users' => $renewal['limits']['users'], 'renews_on' => $current->period_end?->toIso8601String()];
    }

    /**
     * The users who report to this Admin in the open workspace branch, or null when the selected
     * organization is not the open workspace.
     *
     * @return array<int, array<string, mixed>>|null
     */
    private function team(Request $r, ?string $org): ?array
    {
        if (! $org || ! $r->attributes->has('workspace') || app(TenantContext::class)->current()['organisation_id'] !== $org) {
            return null;
        }
        $scope = app(TenantContext::class)->current();
        $members = app(AgentTeam::class)->members($r->user());
        $customers = Customer::whereIn('assigned_user_id', $members)->groupBy('assigned_user_id')->selectRaw('assigned_user_id, COUNT(*) AS total')->pluck('total', 'assigned_user_id');

        return DB::connection('billing')->table('branch_memberships as m')->join('users as u', 'u.id', '=', 'm.user_id')
            ->leftJoin('users as mg', 'mg.id', '=', 'm.manager_user_id')->leftJoin('workspace_groups as g', 'g.id', '=', 'm.group_id')
            ->where('m.organisation_id', $scope['organisation_id'])->where('m.branch_id', $scope['branch_id'])->whereIn('u.id', $members)
            ->select('u.id', 'u.name', 'u.email', 'u.phone', 'u.job_title', 'u.department', 'u.location', 'u.email_verified_at', 'u.last_login_at', 'm.created_at as joined_at', 'm.group_id', 'g.name as group_name', 'm.manager_user_id', 'mg.name as manager_name')
            ->selectRaw('COALESCE(u.user_code, u.agent_code) AS code')
            ->selectRaw("CASE WHEN m.active = 0 THEN 'suspended' ELSE u.account_status END AS status")
            ->orderBy('u.name')->orderBy('u.id')->get()
            ->map(fn ($u) => [...(array) $u, 'customers' => (int) ($customers[$u->id] ?? 0)])->values()->all();
    }

    /** Add seats (paid now through checkout) or give up extra seats from the next renewal. */
    public function seats(Request $r, string $organisation): \Symfony\Component\HttpFoundation\Response
    {
        abort_unless(in_array($organisation, app(BillingAccess::class)->organisationIds($r->user()), true), 404);
        $data = $r->validate(['action' => 'required|in:add,reduce', 'quantity' => ['required', 'integer', $r->input('action') === 'add' ? 'min:1' : 'min:0', 'max:1000']]);
        $capacity = app(AgentCapacity::class);
        if ($data['action'] === 'add') {
            $current = app(BillingAccess::class)->current($organisation);
            abort_unless($current && $current->purchase_type === 'subscription', 409, 'An active subscription is required.');

            return redirect('/checkout/'.$capacity->checkout($r->user(), $current, (int) $data['quantity'])->id);
        }
        $capacity->reduce($r->user(), $organisation, (int) $data['quantity']);

        return back()->with('success', $data['quantity'] ? $data['quantity'].' extra seat(s) will be removed at your next renewal. You can use them until then.' : 'All extra seats will be kept at your next renewal.');
    }

    public function historyPdf(Request $r): \Illuminate\Http\Response
    {
        [, $selected, $orders] = $this->selection($r);
        $history = app(BillingHistory::class);
        $filters = $history->filters($r);
        $timezone = $history->timezone($selected);
        $query = $history->query($orders->pluck('id')->all(), $filters, $timezone);
        $html = view('billing.history', [
            'organisation' => DB::connection('billing')->table('organisations')->where('id', $selected)->value('name') ?? $r->user()->name,
            'email' => app(SubscriberBilling::class)->state($selected)['profile']['email'] ?? $r->user()->email,
            'filters' => $filters, 'types' => BillingHistory::TYPES, 'timezone' => $timezone, 'generated' => now()->setTimezone($timezone)->format('d M Y H:i'),
            'total' => (clone $query)->count(), 'hasTest' => (clone $query)->where('provider', 'dummy')->exists(),
            'paidTotal' => (int) (clone $query)->reorder()->where('status', 'paid')->sum('amount'),
            'payments' => (clone $query)->limit(BillingHistory::PDF_LIMIT)->get(),
        ])->render();
        $pdf = app(InvoicePdf::class)->document($html);
        app(BillingAccess::class)->audit($r->user()->id, 'billing.history_exported', $selected, $selected, array_filter($filters));

        return response($pdf)->header('Content-Type', 'application/pdf')->header('Content-Disposition', 'attachment; filename="billing-history-'.now()->setTimezone($timezone)->format('Ymd').'.pdf"')->header('Cache-Control', 'private, no-store');
    }

    public function preferences(Request $r, string $organisation): RedirectResponse
    {
        $data = $r->validate(['email_receipts' => 'sometimes|required|boolean', 'backup_methods' => 'sometimes|required|boolean']);
        abort_if(! $data, 422);
        app(SubscriberBilling::class)->preferences($r->user(), $organisation, $data);

        return back()->with('success', 'Billing preferences saved.');
    }

    public function paymentMethod(Request $r, string $organisation): RedirectResponse
    {
        abort_if(array_diff(array_keys($r->all()), ['action', 'method_id', 'profile', '_token']), 422, 'Only predefined fictional test methods are accepted.');
        $data = $r->validate(['action' => 'required|in:add,default,remove', 'method_id' => 'nullable|required_unless:action,add|uuid', 'profile' => 'nullable|required_if:action,add|in:demo-card-a,demo-card-b,demo-card-c']);
        app(SubscriberBilling::class)->method($r->user(), $organisation, $data['action'], $data['method_id'] ?? null, $data['profile'] ?? null);

        return back()->with('success', 'Fictional payment method updated. No card credentials were collected.');
    }

    public function resume(Request $r, string $order): RedirectResponse
    {
        $order = app(BillingAccess::class)->order($r->user(), $order);
        DB::connection('billing')->transaction(function () use ($order, $r) {
            $order = Subscription::whereKey($order->id)->lockForUpdate()->firstOrFail();
            abort_unless($order->status === 'active' && $order->period_end?->isFuture(), 409);
            $order->update(['cancel_at_period_end' => false]);
            app(BillingAccess::class)->audit($r->user()->id, 'subscription.renewal_resumed', $order->id, $order->organisation_id);
        });

        return back()->with('success', 'Cancellation removed. Renewals still require an authorized payment; no automatic charge is scheduled.');
    }

    public function transaction(Request $r, string $payment): Response
    {
        $payment = Payment::findOrFail($payment);
        $order = app(BillingAccess::class)->order($r->user(), $payment->subscription_id);

        return Inertia::render('billing/transaction', ['payment' => $payment, 'order' => $order,
            'invoice' => Invoice::where('payment_id', $payment->id)->first(['id', 'number', 'issued_at', 'document'])]);
    }

    public function checkout(Request $r): RedirectResponse
    {
        return redirect('/checkout');
    }

    public function place(Request $r): RedirectResponse
    {
        $offer = $r->validate(['plan_id' => 'required|uuid', 'cycle' => 'required|in:monthly,yearly']);
        $r->session()->put('selected_offer', $offer);
        $r->merge(['name' => $r->user()->name]);

        return app(PayFirstController::class)->create($r);
    }

    public function show(Request $r, string $order): Response|RedirectResponse
    {
        $order = app(BillingAccess::class)->order($r->user(), $order);
        if ($order->payment_mode === 'dummy') {
            return redirect('/checkout/'.$order->id);
        }

        return Inertia::render('billing/order', ['order' => $order, 'payments' => Payment::where('subscription_id', $order->id)->latest()->get(), 'invoice' => Invoice::where('subscription_id', $order->id)->first(['id', 'number']), 'activationWorkspace' => $order->organisation_id ? DB::connection('billing')->table('organisations')->where('id', $order->organisation_id)->first(['name', 'workspace_status']) : null]);
    }

    public function submit(Request $r, string $order): RedirectResponse
    {
        $data = $r->validate(['reference' => 'required|string|max:180']);
        $order = app(BillingAccess::class)->order($r->user(), $order);
        $payment = app(BillingService::class)->submit($order, $data['reference']);
        app(BillingAccess::class)->audit($r->user()->id, 'payment.submitted', $payment->id, $order->organisation_id);

        return back()->with('success', 'Payment reference submitted. Access remains pending until an administrator verifies payment.');
    }

    public function cancel(Request $r, string $order): RedirectResponse
    {
        $order = app(BillingAccess::class)->order($r->user(), $order);
        DB::connection('billing')->transaction(function () use ($order, $r) {
            $order = Subscription::whereKey($order->id)->lockForUpdate()->firstOrFail();
            if ($order->status === 'pending_payment') {
                abort_if(Payment::where('subscription_id', $order->id)->whereIn('status', ['pending', 'processing', 'paid'])->exists(), 409, 'A submitted payment is under review. Contact billing before cancelling.');
                $order->update(['status' => 'cancelled']);
            } elseif ($order->status === 'active') {
                $order->update(['cancel_at_period_end' => true]);
            } else {
                abort(409);
            }
            app(BillingAccess::class)->audit($r->user()->id, 'subscription.cancellation_requested', $order->id, $order->organisation_id);
            app(BillingService::class)->email('cancel:'.$order->id, $order->billing_details['email'], 'Subscription cancellation', ['message' => $order->status === 'active' ? 'Cancellation is scheduled at the end of the paid period. Your prepaid access is retained until then.' : 'Your unpaid checkout was cancelled. You may select a plan and resume checkout later.', 'order_id' => $order->id]);
        });

        return back()->with('success', 'Cancellation recorded. Any current prepaid period remains available until its end date.');
    }

    public function invoice(Request $r, string $invoice): \Illuminate\Http\Response
    {
        $invoice = Invoice::whereKey($invoice)->whereIn('organisation_id', app(BillingAccess::class)->organisationIds($r->user()))->firstOrFail();

        $type = $r->validate(['type' => 'nullable|in:invoice,receipt'])['type'] ?? 'invoice';

        return response(app(InvoicePdf::class)->render($invoice, $type))->header('Content-Type', 'application/pdf')->header('Content-Disposition', 'attachment; filename="'.$invoice->number.($type === 'receipt' ? '-receipt' : '').'.pdf"')->header('Cache-Control', 'private, no-store');
    }

    public function workspace(Request $r, string $organisation): RedirectResponse
    {
        abort_unless(in_array($organisation, app(BillingAccess::class)->organisationIds($r->user()), true), 404);
        $data = $r->validate(['company_name' => 'required|string|max:255', 'phone' => 'nullable|string|max:32']);
        DB::connection('billing')->transaction(function () use ($r, $organisation, $data) {
            abort_unless(app(BillingAccess::class)->current($organisation) !== null, 403);
            DB::connection('billing')->table('organisations')->where('id', $organisation)->update(['name' => $data['company_name'], 'updated_at' => now()]);
            DB::connection('billing')->table('workspace_settings')->updateOrInsert(['organisation_id' => $organisation], ['settings' => json_encode([...json_decode(DB::connection('billing')->table('workspace_settings')->where('organisation_id', $organisation)->value('settings') ?? '{}', true), ...$data], JSON_THROW_ON_ERROR), 'updated_at' => now(), 'created_at' => now()]);
            app(BillingAccess::class)->audit($r->user()->id, 'workspace.updated', $organisation, $organisation);
        });

        return back()->with('success', 'Workspace settings saved.');
    }

    public function branch(Request $r, string $organisation): RedirectResponse
    {
        abort_unless(in_array($organisation, app(BillingAccess::class)->organisationIds($r->user()), true), 404);
        $name = $r->validate(['name' => 'required|string|max:255'])['name'];
        DB::connection('billing')->transaction(function () use ($r, $organisation, $name) {
            $db = DB::connection('billing');
            $org = $db->table('organisations')->where('id', $organisation)->lockForUpdate()->first();
            $current = app(BillingAccess::class)->current($organisation);
            abort_unless($org->workspace_status === 'ready' && $current, 403);
            abort_if($db->table('branches')->where('organisation_id', $organisation)->count() >= $current->snapshot['limits']['branches'], 422, 'The branch limit has been reached.');
            $id = (string) Str::uuid();
            $db->table('branches')->insert(['id' => $id, 'organisation_id' => $organisation, 'name' => $name, 'created_at' => now(), 'updated_at' => now()]);
            $db->table('branch_memberships')->insert(['user_id' => $r->user()->id, 'organisation_id' => $organisation, 'branch_id' => $id, 'active' => true, 'created_at' => now(), 'updated_at' => now()]);
            app(BillingAccess::class)->audit($r->user()->id, 'branch.created', $id, $organisation);
        }, 3);

        return back()->with('success', 'Branch created.');
    }

    public function billingDetails(Request $r, string $organisation): RedirectResponse
    {
        abort_unless(in_array($organisation, app(BillingAccess::class)->organisationIds($r->user()), true), 404);
        $data = $r->validate(['company' => 'required|string|max:255', 'address' => 'required|string|max:1500', 'email' => 'required|email|max:255', 'registration_number' => 'nullable|string|max:120', 'tax_id' => 'nullable|string|max:120', 'name' => 'sometimes|required|string|max:255', 'phone' => 'nullable|string|max:32']);
        app(SubscriberBilling::class)->update($r->user(), $organisation, function ($settings) use ($data) {
            $settings['billing'] = $data;

            return $settings;
        });
        app(BillingAccess::class)->audit($r->user()->id, 'billing.details_updated', $organisation, $organisation);

        return back()->with('success', 'Billing profile updated. Existing orders and invoices remain unchanged. Review these details during your next checkout.');
    }
}
