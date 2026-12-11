<?php

namespace App\Http\Controllers\Billing;

use App\Http\Controllers\Controller;
use App\Models\Billing\Invoice;
use App\Models\Billing\Payment;
use App\Models\Billing\Plan;
use App\Models\Billing\Registration;
use App\Models\Billing\Subscription;
use App\Services\Billing\BillingAccess;
use App\Services\Billing\BillingConfiguration;
use App\Services\Billing\BillingService;
use App\Services\Billing\InvoicePdf;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;
use Inertia\Inertia;
use Inertia\Response;

final class BillingController extends Controller
{
    public function index(Request $r): Response
    {
        $ids = app(BillingAccess::class)->organisationIds($r->user());
        $orders = Subscription::where(fn ($q) => $q->whereIn('organisation_id', $ids)->orWhere(fn ($own) => $own->whereNull('organisation_id')->where('buyer_id', $r->user()->id)))->latest()->get();

        return Inertia::render('billing/index', ['orders' => $orders, 'organisations' => DB::connection('billing')->table('organisations')->whereIn('id', $ids)->get(), 'registration' => Registration::where('user_id', $r->user()->id)->first(), 'invoices' => Invoice::whereIn('organisation_id', $ids)->latest()->get(['id', 'number', 'issued_at', 'organisation_id']), 'payments' => Payment::whereIn('subscription_id', $orders->pluck('id'))->latest()->get(['id', 'subscription_id', 'status', 'submitted_reference', 'review_note', 'amount', 'created_at']), 'billingProfiles' => DB::connection('billing')->table('workspace_settings')->whereIn('organisation_id', $ids)->get()->mapWithKeys(fn ($row) => [$row->organisation_id => json_decode($row->settings, true)['billing'] ?? null])]);
    }

    public function checkout(Request $r): Response|RedirectResponse
    {
        $registration = Registration::where('user_id', $r->user()->id)->first();
        $offer = $r->session()->get('selected_offer', $registration ? ['plan_id' => $registration->plan_id, 'cycle' => $registration->cycle] : null);
        $plan = $offer ? Plan::whereKey($offer['plan_id'])->first() : null;
        if (! $plan) {
            return redirect('/pricing');
        }

        return Inertia::render('billing/checkout', ['plan' => $plan, 'cycle' => $offer['cycle'], 'configurationReady' => app(BillingConfiguration::class)->ready() && app(BillingConfiguration::class)->available($plan, $offer['cycle']), 'configuration' => array_intersect_key(app(BillingConfiguration::class)->get(), array_flip(['tax_mode', 'tax_basis_points', 'tax_label', 'payment_instructions'])), 'registration' => $registration, 'organisations' => DB::connection('billing')->table('organisations')->whereIn('id', app(BillingAccess::class)->organisationIds($r->user()))->get()]);
    }

    public function place(Request $r): RedirectResponse
    {
        $data = $r->validate(['plan_id' => 'required|uuid', 'cycle' => 'required|in:monthly,yearly', 'organisation_id' => 'nullable|uuid', 'company' => 'required|string|max:255', 'address' => 'required|string|max:1500', 'email' => 'required|email|max:255', 'registration_number' => 'required|string|max:120', 'tax_id' => 'nullable|string|max:120']);
        $order = app(BillingService::class)->checkout($r->user(), Plan::whereKey($data['plan_id'])->firstOrFail(), $data['cycle'], array_intersect_key($data, array_flip(['company', 'address', 'email', 'registration_number', 'tax_id'])), $data['organisation_id'] ?? null);

        return redirect('/billing/orders/'.$order->id);
    }

    public function show(Request $r, string $order): Response
    {
        $order = app(BillingAccess::class)->order($r->user(), $order);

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

        return response(app(InvoicePdf::class)->render($invoice))->header('Content-Type', 'application/pdf')->header('Content-Disposition', 'attachment; filename="'.$invoice->number.'.pdf"')->header('Cache-Control', 'private, no-store');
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
        $data = $r->validate(['company' => 'required|string|max:255', 'address' => 'required|string|max:1500', 'email' => 'required|email|max:255', 'registration_number' => 'required|string|max:120', 'tax_id' => 'nullable|string|max:120']);
        DB::connection('billing')->transaction(function () use ($r, $organisation, $data) {
            $db = DB::connection('billing');
            $db->table('organisations')->where('id', $organisation)->lockForUpdate()->firstOrFail();
            $row = $db->table('workspace_settings')->where('organisation_id', $organisation)->first();
            $settings = $row ? json_decode($row->settings, true) : [];
            $settings['billing'] = $data;
            $db->table('workspace_settings')->updateOrInsert(['organisation_id' => $organisation], ['settings' => json_encode($settings, JSON_THROW_ON_ERROR), 'updated_at' => now(), 'created_at' => $row->created_at ?? now()]);
            app(BillingAccess::class)->audit($r->user()->id, 'billing.details_updated', $organisation, $organisation);
        });

        return back()->with('success', 'Billing profile updated. Existing orders and invoices remain unchanged. Review these details during your next checkout.');
    }
}
