<?php

namespace App\Http\Controllers\Billing;

use App\Http\Controllers\Controller;
use App\Models\Billing\Invoice;
use App\Models\Billing\Payment;
use App\Models\Billing\Plan;
use App\Models\Billing\Subscription;
use App\Services\Billing\BillingAccess;
use App\Services\Billing\BillingConfiguration;
use App\Services\Billing\BillingService;
use App\Services\Billing\InvoicePdf;
use App\Services\Billing\PayFirstService;
use App\Services\Billing\PlatformPresentation;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\ValidationException;
use Inertia\Inertia;
use Inertia\Response;

final class PlatformController extends Controller
{
    public function index(Request $request): Response
    {
        $section = $request->route('section') ?? 'Payments';
        $presentation = app(PlatformPresentation::class);
        $configuration = app(BillingConfiguration::class);
        $data = match ($section) {
            'Plans', 'Configuration' => ['rows' => [], 'stats' => [], 'filters' => [], 'total' => 0, 'page' => 1, 'hasMore' => false],
            default => $presentation->management($request, $section),
        };
        app(BillingAccess::class)->audit($request->user()->id, 'platform.management_viewed', metadata: ['section' => $section]);

        // Each Super Admin menu has its own page file (resources/js/pages/super-admin).
        $page = match ($section) {
            'Organizations' => 'organizations',
            'Plans', 'Subscriptions' => 'subscriptions-plans',
            'Configuration' => 'configuration',
            default => 'payments-invoices',
        };

        return Inertia::render('super-admin/'.$page, [
            ...$data, 'section' => $section, 'configuration' => $section === 'Configuration' ? array_intersect_key($configuration->get(), array_flip(['issuer_name', 'issuer_address', 'issuer_registration', 'issuer_tax_id', 'invoice_prefix', 'payment_instructions', 'tax_mode', 'tax_basis_points', 'tax_label', 'terms_content', 'privacy_content', 'terms_url', 'privacy_url', 'policy_version', 'terms_title', 'privacy_title', 'terms_effective_date', 'privacy_effective_date', 'terms_updated_at', 'privacy_updated_at', 'policies_approved', 'phone_required', 'extra_agent_monthly_amount', 'region_timezone', 'region_date_format', 'region_time_format', 'region_phone_country_code'])) : [], 'ready' => $configuration->ready(),
            'plans' => in_array($section, ['Plans', 'Configuration']) ? $configuration->catalogPlans() : [],
            'orderedPlanIds' => $section === 'Plans' ? $configuration->orderedPlanIds() : [],
            'archivedPlans' => $section === 'Plans' ? $configuration->archivedPlans() : [],
            'timezones' => $section === 'Configuration' ? timezone_identifiers_list() : [],
            'systemStatus' => ['dummy_enabled' => $configuration->dummyEnabled(), 'mail_configured' => ! in_array(config('mail.default'), ['log', 'array'], true),
                'infrastructure' => $section === 'Configuration' ? ['database' => DB::connection('billing')->getDriverName(), 'timezone' => config('app.timezone'), 'storage' => config('filesystems.default'), 'queue' => config('queue.default'), 'mailer' => config('mail.default'), 'session' => config('session.driver')] : [],
                'email_queue' => $section === 'Configuration' ? DB::connection('billing')->table('billing_email_outbox')->select('status', DB::raw('COUNT(*) as total'))->groupBy('status')->pluck('total', 'status') : [],
                'single_owner' => DB::connection('billing')->table('users')->where('platform_role', 'super_admin')->count() === 1, 'currency' => 'MYR'],
        ]);
    }

    public function configuration(Request $r): RedirectResponse
    {
        $data = $r->validate([
            'issuer_name' => 'nullable|string|max:255', 'issuer_address' => 'nullable|string|max:1500', 'issuer_registration' => 'nullable|string|max:120', 'issuer_tax_id' => 'nullable|string|max:120',
            'invoice_prefix' => ['nullable', 'string', 'max:30', 'regex:/^[A-Za-z0-9-]+$/'],
            'payment_instructions' => 'nullable|string|max:8000', 'tax_mode' => 'nullable|in:none,configured', 'tax_basis_points' => 'nullable|integer|min:0|max:10000', 'tax_label' => 'nullable|string|max:100',
            'terms_content' => 'nullable|string|max:100000', 'privacy_content' => 'nullable|string|max:100000', 'terms_url' => 'nullable|url:https|max:1000', 'privacy_url' => 'nullable|url:https|max:1000',
            'terms_title' => 'nullable|string|max:120', 'privacy_title' => 'nullable|string|max:120',
            'terms_effective_date' => 'nullable|date_format:Y-m-d', 'privacy_effective_date' => 'nullable|date_format:Y-m-d',
            'terms_updated_at' => 'nullable|date_format:Y-m-d', 'privacy_updated_at' => 'nullable|date_format:Y-m-d',
            'policy_version' => 'nullable|string|max:100', 'policies_approved' => 'required|boolean', 'phone_required' => 'required|boolean',
            'extra_agent_monthly_amount' => 'sometimes|integer|min:1|max:1000000000',
            'region_timezone' => 'sometimes|required|timezone', 'region_date_format' => 'sometimes|required|in:DD/MM/YYYY,MM/DD/YYYY,YYYY-MM-DD',
            'region_time_format' => 'sometimes|required|in:12,24', 'region_phone_country_code' => ['sometimes', 'required', 'regex:/^[1-9][0-9]{0,3}$/'],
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
            $policyChanged = collect(['terms_content', 'privacy_content', 'terms_url', 'privacy_url', 'terms_title', 'privacy_title', 'terms_effective_date', 'privacy_effective_date', 'terms_updated_at', 'privacy_updated_at'])->contains(fn ($key) => ($old[$key] ?? null) !== ($data[$key] ?? null));
            abort_if($policyChanged && ($old['policies_approved'] ?? false) && ($old['policy_version'] ?? null) === ($data['policy_version'] ?? null), 422, 'Change the policy version when updating published policies.');
            $db->table('billing_settings')->where('id', 1)->update(['configuration' => json_encode([...$old, ...$data], JSON_THROW_ON_ERROR), 'updated_at' => now()]);
            app(BillingAccess::class)->audit($r->user()->id, 'billing.configuration_updated', metadata: ['fields' => array_keys($data)]);
        });

        return back()->with('success', 'Billing configuration saved. Only fully configured offers are purchasable.');
    }

    public function plan(Request $r, ?string $plan = null): RedirectResponse
    {
        $data = $r->validate(['terms' => 'nullable|string|max:8000', 'name' => 'required|string|max:120', 'description' => 'nullable|string|max:3000', 'monthly_amount' => 'nullable|integer|min:1|max:1000000000', 'yearly_amount' => 'nullable|integer|min:1|max:1000000000', 'active' => 'sometimes|boolean', 'features' => 'required|array', 'features.*' => 'boolean', 'limits' => 'required|array:users,agents,branches', 'limits.users' => 'required|integer|min:1|max:1000000', 'limits.agents' => 'required|integer|min:1|max:1000000', 'limits.branches' => 'required|integer|min:1|max:100000', 'version' => 'nullable|integer|min:1']);
        abort_unless(collect(array_keys($data['features']))->every(fn ($key) => in_array($key, BillingConfiguration::FEATURES, true)), 422);
        abort_if($data['limits']['agents'] > $data['limits']['users'], 422, 'Agent limit cannot exceed the user limit.');
        DB::connection('billing')->transaction(function () use ($r, $plan, $data) {
            DB::connection('billing')->table('billing_settings')->insertOrIgnore(['id' => 1, 'configuration' => '{}', 'next_invoice_number' => 1, 'created_at' => now(), 'updated_at' => now()]);
            DB::connection('billing')->table('billing_settings')->where('id', 1)->lockForUpdate()->first();
            $model = $plan ? Plan::whereKey($plan)->whereNull('archived_at')->lockForUpdate()->firstOrFail() : new Plan;
            if ($plan) {
                abort_unless($model->version === ($data['version'] ?? null), 409, 'The plan changed. Refresh before editing.');
            }
            // Publishing is a separate action: a new plan is an unpublished draft, an edit keeps the plan's state.
            $data['active'] ??= $plan ? $model->active : false;
            abort_if($data['active'] && (! (($data['features']['dashboard'] ?? false)) || (empty($data['monthly_amount']) && empty($data['yearly_amount']))), 422, 'An active plan requires dashboard access and at least one price.');
            unset($data['version']);
            $model->fill([...$data, 'currency' => 'MYR', 'version' => $plan ? $model->version + 1 : 1]);
            if (! $plan) {
                $model->published = false;
            }
            $model->save();
            app(BillingAccess::class)->audit($r->user()->id, $plan ? 'plan.saved' : 'plan.created', $model->id);
        });

        return back()->with('success', $plan
            ? 'Plan saved. Existing paid and pending orders retain their price and entitlement snapshots.'
            : 'Plan created as a draft. Press Publish to show it on the public Plans page.');
    }

    /** Shows a plan on the public Plans page, or hides it. Existing subscribers keep their terms and can still renew. */
    public function publishPlan(Request $r, string $plan): RedirectResponse
    {
        $data = $r->validate(['published' => 'required|boolean', 'version' => 'required|integer|min:1']);
        $configuration = app(BillingConfiguration::class);
        DB::connection('billing')->transaction(function () use ($r, $plan, $data, $configuration) {
            $db = DB::connection('billing');
            $db->table('billing_settings')->insertOrIgnore(['id' => 1, 'configuration' => '{}', 'next_invoice_number' => 1, 'created_at' => now(), 'updated_at' => now()]);
            $db->table('billing_settings')->where('id', 1)->lockForUpdate()->first();
            $model = Plan::whereKey($plan)->whereNull('archived_at')->lockForUpdate()->firstOrFail();
            abort_unless($model->version === (int) $data['version'], 409, 'The plan changed. Refresh before publishing.');
            $changes = ['published' => $data['published'], 'version' => $model->version + 1];
            if ($data['published']) {
                // Publishing approves the plan for sale, so it must be complete enough to buy.
                $changes['active'] = true;
                if (! $configuration->available((clone $model)->fill($changes))) {
                    throw ValidationException::withMessages(['published' => 'Add dashboard access and at least one price before publishing this plan.']);
                }
            }
            // Unpublishing leaves the plan active, so subscribers who bought it can still renew on their terms.
            $model->update($changes);
            app(BillingAccess::class)->audit($r->user()->id, $data['published'] ? 'plan.published' : 'plan.unpublished', $model->id, metadata: ['name' => $model->name]);
        });

        if (! $data['published']) {
            return back()->with('success', 'Plan unpublished. It no longer appears on the public Plans page; existing subscribers keep their terms.');
        }

        return back()->with('success', $configuration->ready()
            ? 'Plan published. It now appears on the public Plans page.'
            : 'Plan published. It will appear on the public Plans page once System Configuration is complete.');
    }

    /** Returns an archived plan to the catalogue as an unpublished draft. Publishing it again is a separate action. */
    public function unarchivePlan(Request $r, string $plan): RedirectResponse
    {
        $version = (int) $r->validate(['version' => 'required|integer|min:1'])['version'];
        DB::connection('billing')->transaction(function () use ($r, $plan, $version) {
            $model = Plan::whereKey($plan)->whereNotNull('archived_at')->lockForUpdate()->firstOrFail();
            abort_unless($model->version === $version, 409, 'The plan changed. Refresh before unarchiving.');
            // "active" is left alone, so subscribers who bought the plan can still renew.
            $model->update(['archived_at' => null, 'published' => false, 'version' => $model->version + 1]);
            app(BillingAccess::class)->audit($r->user()->id, 'plan.unarchived', $model->id, metadata: ['name' => $model->name]);
        });

        return back()->with('success', 'Plan unarchived as a draft. Press Publish to show it on the public Plans page.');
    }

    /** Deletes a plan nobody has ordered; a plan with orders is archived so its history and renewals stay intact. */
    public function destroyPlan(Request $r, string $plan): RedirectResponse
    {
        $version = (int) $r->validate(['version' => 'required|integer|min:1'])['version'];
        $archived = DB::connection('billing')->transaction(function () use ($r, $plan, $version) {
            $db = DB::connection('billing');
            $db->table('billing_settings')->insertOrIgnore(['id' => 1, 'configuration' => '{}', 'next_invoice_number' => 1, 'created_at' => now(), 'updated_at' => now()]);
            $db->table('billing_settings')->where('id', 1)->lockForUpdate()->first();
            $model = Plan::whereKey($plan)->whereNull('archived_at')->lockForUpdate()->firstOrFail();
            abort_unless($model->version === $version, 409, 'The plan changed. Refresh before deleting.');
            // The page hides Delete for these; an order may still arrive after the page was loaded.
            $used = in_array($model->id, app(BillingConfiguration::class)->orderedPlanIds(), true);
            if ($used) {
                $model->update(['archived_at' => now(), 'published' => false, 'version' => $model->version + 1]);
                app(BillingAccess::class)->audit($r->user()->id, 'plan.archived', $model->id, metadata: ['name' => $model->name]);
            } else {
                $model->delete();
                app(BillingAccess::class)->audit($r->user()->id, 'plan.deleted', $model->id, metadata: ['name' => $model->name]);
            }

            return $used;
        });

        return back()->with('success', $archived
            ? 'This plan has existing orders, so it was archived instead of deleted. Existing subscribers keep the terms they purchased.'
            : 'Plan deleted.');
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
            $org = $db->table('organisations')->where('id', $organisation)->where('workspace_status', '!=', 'deleted')->lockForUpdate()->first();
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
            abort_if($order->purchase_type === 'extra_users', 422, 'Capacity-purchase refunds require capacity reconciliation before they can be recorded.');
            $payment = Payment::whereKey($payment->id)->lockForUpdate()->firstOrFail();
            if ($payment->provider === 'dummy') {
                app(PayFirstService::class)->enabled();
            }
            if ($payment->status === 'refunded') {
                return;
            }
            abort_unless($payment->status === 'paid', 409);
            $payment->update(['status' => 'refunded', 'review_note' => $data['reason']]);
            $order->update(['status' => 'cancelled']);
            app(BillingAccess::class)->audit($r->user()->id, $payment->provider === 'dummy' ? 'dummy.payment_refunded' : 'payment.external_refund_recorded', $payment->id, $order->organisation_id, ['reason' => $data['reason']]);
            app(BillingService::class)->email('refund:'.$payment->id, $order->billing_details['email'], 'Refund recorded', ['message' => $payment->provider === 'dummy' ? 'TEST refund recorded. No money moved. The associated test subscription is cancelled.' : 'The administrator has recorded an externally completed refund. The associated subscription is cancelled.', 'order_id' => $order->id]);
        });

        return back()->with('success', 'Refund status recorded. This action does not transfer money or issue an e-Invoice credit note.');
    }

    public function invoice(Request $request, string $invoice): \Illuminate\Http\Response
    {
        $invoice = Invoice::findOrFail($invoice);

        app(BillingAccess::class)->audit($request->user()->id, 'platform.invoice_downloaded', $invoice->id, $invoice->organisation_id);

        $type = $request->validate(['type' => 'nullable|in:invoice,receipt'])['type'] ?? 'invoice';

        return response(app(InvoicePdf::class)->render($invoice, $type))->header('Content-Type', 'application/pdf')->header('Content-Disposition', ($request->boolean('view') ? 'inline' : 'attachment').'; filename="'.$invoice->number.($type === 'receipt' ? '-receipt' : '').'.pdf"')->header('Cache-Control', 'private, no-store');
    }
}
