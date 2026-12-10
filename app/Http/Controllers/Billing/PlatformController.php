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
use Inertia\Inertia;
use Inertia\Response;

final class PlatformController extends Controller
{
    public function index(Request $request): Response
    {
        $page = (int) ($request->validate(['page' => 'nullable|integer|min:1|max:1000000'])['page'] ?? 1);
        $offset = ($page - 1) * 100;
        $db = DB::connection('billing');
        $hasMore = collect(['payment_transactions', 'subscriptions', 'pending_organisation_registrations', 'organisations', 'invoices', 'billing_audit_logs', 'billing_email_outbox'])->contains(fn ($table) => $db->table($table)->offset($page * 100)->limit(1)->exists());

        app(BillingAccess::class)->audit($request->user()->id, 'platform.management_viewed', metadata: ['section' => $request->route('section') ?? 'Payments']);

        return Inertia::render('platform/billing', ['section' => $request->route('section'), 'page' => $page, 'hasMore' => $hasMore, 'configuration' => app(BillingConfiguration::class)->get(), 'ready' => app(BillingConfiguration::class)->ready(),
            'plans' => Plan::orderBy('name')->get(), 'payments' => Payment::with('subscription:id,billing_details,snapshot,cycle')->latest()->offset($offset)->limit(100)->get(), 'subscriptions' => Subscription::latest()->offset($offset)->limit(100)->get(),
            'registrations' => Registration::latest()->offset($offset)->limit(100)->get(), 'organisations' => $db->table('organisations')->orderBy('name')->offset($offset)->limit(100)->get(),
            'invoices' => Invoice::latest()->offset($offset)->limit(100)->get(['id', 'number', 'organisation_id', 'issued_at']),
            'audit' => $db->table('billing_audit_logs')->latest('id')->offset($offset)->limit(100)->get(), 'emails' => $db->table('billing_email_outbox')->latest('id')->offset($offset)->limit(100)->get(['id', 'event_key', 'status', 'attempts', 'sent_at'])]);
    }

    public function configuration(Request $r): RedirectResponse
    {
        $data = $r->validate([
            'issuer_name' => 'nullable|string|max:255', 'issuer_address' => 'nullable|string|max:1500', 'issuer_registration' => 'nullable|string|max:120', 'issuer_tax_id' => 'nullable|string|max:120',
            'invoice_prefix' => ['nullable', 'string', 'max:30', 'regex:/^[A-Za-z0-9-]+$/'],
            'payment_instructions' => 'nullable|string|max:8000', 'tax_mode' => 'nullable|in:none,configured', 'tax_basis_points' => 'nullable|integer|min:0|max:10000', 'tax_label' => 'nullable|string|max:100',
            'terms_content' => 'nullable|string|max:100000', 'privacy_content' => 'nullable|string|max:100000', 'terms_url' => 'nullable|url:https|max:1000', 'privacy_url' => 'nullable|url:https|max:1000',
            'policy_version' => 'nullable|string|max:100', 'policies_approved' => 'required|boolean', 'phone_required' => 'required|boolean',
        ]);
        if ($data['policies_approved']) {
            $r->validate(['terms_content' => 'required|string', 'privacy_content' => 'required|string', 'policy_version' => 'required|string']);
        }
        if (($data['tax_mode'] ?? null) === 'configured') {
            $r->validate(['tax_basis_points' => 'required|integer|min:0|max:10000', 'tax_label' => 'required|string', 'issuer_tax_id' => 'required|string']);
        }
        DB::connection('billing')->transaction(function () use ($r, $data) {
            $db = DB::connection('billing');
            $db->table('billing_settings')->insertOrIgnore(['id' => 1, 'configuration' => '{}', 'next_invoice_number' => 1, 'created_at' => now(), 'updated_at' => now()]);
            $previous = $db->table('billing_settings')->where('id', 1)->lockForUpdate()->first();
            $old = json_decode($previous->configuration, true);
            $policyChanged = collect(['terms_content', 'privacy_content', 'terms_url', 'privacy_url'])->contains(fn ($key) => ($old[$key] ?? null) !== ($data[$key] ?? null));
            abort_if($policyChanged && ($old['policies_approved'] ?? false) && ($old['policy_version'] ?? null) === ($data['policy_version'] ?? null), 422, 'Change the policy version when updating published policies.');
            $db->table('billing_settings')->where('id', 1)->update(['configuration' => json_encode($data, JSON_THROW_ON_ERROR), 'updated_at' => now()]);
            app(BillingAccess::class)->audit($r->user()->id, 'billing.configuration_updated', metadata: ['fields' => array_keys($data)]);
        });

        return back()->with('success', 'Billing configuration saved. Only fully configured offers are purchasable.');
    }

    public function plan(Request $r, ?string $plan = null): RedirectResponse
    {
        $data = $r->validate(['name' => 'required|string|max:120', 'description' => 'nullable|string|max:3000', 'monthly_amount' => 'nullable|integer|min:1|max:1000000000', 'yearly_amount' => 'nullable|integer|min:1|max:1000000000', 'active' => 'required|boolean', 'features' => 'required|array', 'features.*' => 'boolean', 'limits' => 'required|array:users,agents,branches', 'limits.users' => 'required|integer|min:1|max:1000000', 'limits.agents' => 'required|integer|min:1|max:1000000', 'limits.branches' => 'required|integer|min:1|max:100000', 'version' => 'nullable|integer|min:1']);
        abort_unless(collect(array_keys($data['features']))->every(fn ($key) => in_array($key, BillingConfiguration::FEATURES, true)), 422);
        abort_if($data['limits']['agents'] > $data['limits']['users'], 422, 'Agent limit cannot exceed the user limit.');
        abort_if($data['active'] && (! (($data['features']['dashboard'] ?? false)) || (empty($data['monthly_amount']) && empty($data['yearly_amount']))), 422, 'An active plan requires dashboard access and at least one price.');
        DB::connection('billing')->transaction(function () use ($r, $plan, $data) {
            $model = $plan ? Plan::whereKey($plan)->lockForUpdate()->firstOrFail() : new Plan;
            if ($plan) {
                abort_unless($model->version === ($data['version'] ?? null), 409, 'The plan changed. Refresh before editing.');
            }
            unset($data['version']);
            $model->fill([...$data, 'currency' => 'MYR', 'version' => $plan ? $model->version + 1 : 1])->save();
            app(BillingAccess::class)->audit($r->user()->id, 'plan.saved', $model->id);
        });

        return back()->with('success', 'Plan saved. Existing paid and pending orders retain their price and entitlement snapshots.');
    }

    public function review(Request $r, string $payment): RedirectResponse
    {
        $data = $r->validate(['decision' => 'required|in:paid,failed', 'note' => 'required|string|max:2000', 'amount' => 'required_if:decision,paid|nullable|integer|min:1', 'currency' => 'required_if:decision,paid|nullable|in:MYR', 'reference' => 'required_if:decision,paid|nullable|string|max:180']);
        app(BillingService::class)->review($r->user(), $payment, $data);

        return back()->with('success', 'Payment review recorded. Only verified payments activate subscriptions.');
    }

    public function organisation(Request $r, string $organisation): RedirectResponse
    {
        $data = $r->validate(['status' => 'required|in:ready,suspended', 'reason' => 'required|string|max:2000']);
        DB::connection('billing')->transaction(function () use ($r, $organisation, $data) {
            $db = DB::connection('billing');
            $org = $db->table('organisations')->where('id', $organisation)->lockForUpdate()->first();
            abort_unless($org !== null, 404);
            $db->table('organisations')->where('id', $organisation)->update(['workspace_status' => $data['status'], 'updated_at' => now()]);
            app(BillingAccess::class)->audit($r->user()->id, 'organisation.'.$data['status'], $organisation, $organisation, ['reason' => $data['reason']]);
        });

        return back()->with('success', 'Organization status updated. Subscription and membership checks still apply.');
    }

    public function refund(Request $r, string $payment): RedirectResponse
    {
        $data = $r->validate(['reason' => 'required|string|max:2000']);
        DB::connection('billing')->transaction(function () use ($r, $payment, $data) {
            $payment = Payment::whereKey($payment)->firstOrFail();
            $order = Subscription::whereKey($payment->subscription_id)->lockForUpdate()->firstOrFail();
            $payment = Payment::whereKey($payment->id)->lockForUpdate()->firstOrFail();
            if ($payment->status === 'refunded') {
                return;
            }
            abort_unless($payment->status === 'paid', 409);
            $payment->update(['status' => 'refunded', 'review_note' => $data['reason']]);
            $order->update(['status' => 'cancelled']);
            app(BillingAccess::class)->audit($r->user()->id, 'payment.external_refund_recorded', $payment->id, $order->organisation_id, ['reason' => $data['reason']]);
            app(BillingService::class)->email('refund:'.$payment->id, $order->billing_details['email'], 'Refund recorded', ['message' => 'The administrator has recorded an externally completed refund. The associated subscription is cancelled.', 'order_id' => $order->id]);
        });

        return back()->with('success', 'External refund recorded. This action does not transfer money or issue an e-Invoice credit note.');
    }

    public function invoice(Request $request, string $invoice): \Illuminate\Http\Response
    {
        $invoice = Invoice::findOrFail($invoice);

        app(BillingAccess::class)->audit($request->user()->id, 'platform.invoice_downloaded', $invoice->id, $invoice->organisation_id);

        return response(app(InvoicePdf::class)->render($invoice))->header('Content-Type', 'application/pdf')->header('Content-Disposition', 'attachment; filename="'.$invoice->number.'.pdf"')->header('Cache-Control', 'private, no-store');
    }
}
