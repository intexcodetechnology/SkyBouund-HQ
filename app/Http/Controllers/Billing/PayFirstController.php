<?php

namespace App\Http\Controllers\Billing;

use App\Http\Controllers\Controller;
use App\Models\Billing\Invoice;
use App\Models\Billing\Payment;
use App\Models\Billing\Plan;
use App\Models\Billing\Registration;
use App\Models\Billing\Subscription;
use App\Models\User;
use App\Services\Billing\AgentCapacity;
use App\Services\Billing\BillingAccess;
use App\Services\Billing\BillingConfiguration;
use App\Services\Billing\InvoicePdf;
use App\Services\Billing\PayFirstService;
use App\Services\Billing\SubscriberBilling;
use Illuminate\Auth\Events\Registered;
use Illuminate\Database\UniqueConstraintViolationException;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Auth;
use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;
use Illuminate\Validation\Rules\Password;
use Illuminate\Validation\ValidationException;
use Inertia\Inertia;

final class PayFirstController extends Controller
{
    private function owned(Request $r, string $id): Subscription
    {
        app(PayFirstService::class)->enabled();
        if ($r->user()) {
            return app(BillingAccess::class)->order($r->user(), $id);
        }
        abort_unless($r->session()->get('pay_first_checkout') === $id, 404);

        return Subscription::findOrFail($id);
    }

    public function details(Request $r)
    {
        app(PayFirstService::class)->enabled();
        if ($r->user()?->isSuperAdmin()) {
            return redirect('/platform');
        }
        $offer = $r->session()->get('selected_offer');
        $plan = $offer ? Plan::find($offer['plan_id']) : null;
        if (! $offer || ! $plan || ! app(BillingConfiguration::class)->purchasableFor($r->user(), $plan)) {
            return redirect('/plans');
        }

        $plan = app(BillingConfiguration::class)->quotedPlan($r->user(), $plan);
        $pending = Subscription::whereKey($r->session()->get('pay_first_checkout'))->where('status', 'pending_payment')
            ->where('payment_mode', 'dummy')->where('checkout_expires_at', '>', now())
            ->where('buyer_id', $r->user()?->id)->first();

        return Inertia::render('public/subscribe', ['plan' => $plan, 'cycle' => $offer['cycle'],
            'checkoutDetails' => $pending ? array_intersect_key($pending->billing_details, array_flip(['name', 'email', 'company', 'phone'])) : null,
            'customer' => $r->user() ? ['name' => $r->user()->name, 'email' => $r->user()->email] : null]);
    }

    public function create(Request $r)
    {
        app(PayFirstService::class)->enabled();
        $r->merge(['email' => mb_strtolower(trim((string) $r->input('email')))]);
        $data = $r->validate(['name' => 'required|string|max:255', 'email' => 'required|email|max:255', 'company' => 'required|string|max:255', 'phone' => 'nullable|string|max:32']);
        if (! $r->user() && User::where('email', $data['email'])->exists()) {
            return redirect('/login')->with('notice', 'Sign in to securely continue subscription management.');
        }
        if ($r->user()) {
            $data['email'] = $r->user()->email;
        }
        $offer = $r->session()->get('selected_offer');
        abort_unless($offer, 422);
        // Repeated form submissions reuse an unexpired checkout belonging to this session.
        $existing = Subscription::whereKey($r->session()->get('pay_first_checkout'))
            ->where('status', 'pending_payment')->where('payment_mode', 'dummy')->first();
        if ($existing && $existing->checkout_expires_at?->isFuture() && $existing->plan_id === $offer['plan_id'] && $existing->cycle === $offer['cycle'] && $existing->billing_details === [...$data, 'address' => '', 'registration_number' => '']) {
            return redirect('/checkout/'.$existing->id);
        }
        $order = app(PayFirstService::class)->create(Plan::findOrFail($offer['plan_id']), $offer['cycle'], $data, $r->user());
        $r->session()->put('pay_first_checkout', $order->id);

        return redirect('/checkout/'.$order->id);
    }

    public function show(Request $r, string $order)
    {
        $order = app(AgentCapacity::class)->resumeCheckout($this->owned($r, $order));
        $timer = null;
        if ($order->purchase_type === 'extra_users' && $order->status === 'pending_payment') {
            // Each opening of the page gets its own id, so a late "leave" from before a refresh is ignored.
            $timer = ['view' => (string) Str::uuid(), 'seconds' => (int) ceil(now()->diffInSeconds($order->checkout_expires_at))];
            Cache::put('checkout-view:'.$order->id, $timer['view'], now()->addMinutes(AgentCapacity::PAYMENT_MINUTES + 5));
        }
        $token = $r->session()->get('onboarding.'.$order->id);

        return Inertia::render('public/dummy-bank', ['order' => $order, 'timer' => $timer,
            'backupAvailable' => $order->organisation_id && app(SubscriberBilling::class)->state($order->organisation_id)['preferences']['backup_methods'],
            'payment' => Payment::where('subscription_id', $order->id)->latest('id')->first(),
            'invoice' => Invoice::where('subscription_id', $order->id)->first(['id', 'number']),
            'registrationUrl' => $token && $order->status === 'pending_registration' ? '/onboarding/'.$order->id.'/'.$token : null]);
    }

    /** Sent by the browser when the payment page is closed, refreshed or left for another page. */
    public function leave(Request $r, string $order)
    {
        $checkout = $this->owned($r, $order);
        $data = $r->validate(['view' => 'required|uuid', 'final' => 'required|boolean']);
        if (Cache::get('checkout-view:'.$checkout->id) === $data['view']) {
            $data['final'] ? app(AgentCapacity::class)->cancelCheckout($checkout, 'left') : app(AgentCapacity::class)->leaveCheckout($checkout);
        }

        return response()->noContent();
    }

    public function cancel(Request $r, string $order)
    {
        $checkout = $this->owned($r, $order);
        abort_unless($checkout->purchase_type === 'extra_users', 404);
        $checkout = app(AgentCapacity::class)->cancelCheckout($checkout, 'cancelled');

        return redirect('/agents')->with('success', $checkout->status === 'cancelled' ? 'Payment cancelled. No extra agents were added.' : null);
    }

    /** An extra-agent payment that ran out or was cancelled goes back to its page, which explains what happened. */
    private function closed(Subscription $checkout): bool
    {
        return $checkout->purchase_type === 'extra_users' && ($checkout->status === 'cancelled' || ($checkout->status === 'pending_payment' && ! $checkout->checkout_expires_at?->isFuture()));
    }

    public function bank(Request $r, string $order)
    {
        $data = $r->validate(['bank' => 'required|in:Demo Bank A,Demo Bank B,Demo Bank C,Demo Bank D']);
        app(PayFirstService::class)->attempt($this->owned($r, $order), $data['bank']);

        return redirect('/checkout/'.$order);
    }

    public function payment(Request $r, string $order)
    {
        $checkout = $this->owned($r, $order);
        if ($this->closed($checkout)) {
            return redirect('/checkout/'.$order);
        }
        // Never accept or flash arbitrary card fields. The browser submits only these synthetic selectors.
        abort_if(array_diff(array_keys($r->all()), ['payment_method', 'bank', 'test_profile', 'scenario', 'use_saved_methods', 'backup_scenario', '_token']), 422, 'Only synthetic test selectors are accepted.');
        $data = $r->validate([
            'payment_method' => 'required|in:dummy_card,dummy_fpx',
            'bank' => 'nullable|required_if:payment_method,dummy_fpx|in:Demo Bank A,Demo Bank B,Demo Bank C,Demo Bank D',
            'test_profile' => 'nullable|required_if:payment_method,dummy_card|in:skybound_synthetic_card_v1',
            'scenario' => 'nullable|required_if:payment_method,dummy_card|in:paid,declined,failed,cancelled,pending',
            'use_saved_methods' => 'sometimes|boolean', 'backup_scenario' => 'nullable|required_if:use_saved_methods,true|in:paid,declined,failed,cancelled,pending',
        ]);
        DB::connection('billing')->transaction(function () use ($data, $checkout, $r) {
            $service = app(PayFirstService::class);
            // A repeated card request after settlement must not create another payment.
            $locked = Subscription::whereKey($checkout->id)->lockForUpdate()->firstOrFail();
            if ($locked->status !== 'pending_payment' && Payment::where('subscription_id', $locked->id)->where('status', 'paid')->exists()) {
                return;
            }
            $saved = null;
            $backup = null;
            if ($data['use_saved_methods'] ?? false) {
                $state = app(SubscriberBilling::class)->state($locked->organisation_id);
                abort_unless($locked->organisation_id && $data['payment_method'] === 'dummy_card' && $state['preferences']['backup_methods'] && count($state['methods']) >= 2, 422, 'Saved-card backup simulation is unavailable.');
                $saved = collect($state['methods'])->firstWhere('id', $state['default_method_id']);
                $backup = collect($state['methods'])->first(fn ($method) => $method['id'] !== $state['default_method_id']);
                abort_unless($saved && $backup, 422);
                $pending = Payment::where('subscription_id', $locked->id)->where('status', 'pending')->first();
                if ($pending && str_starts_with($pending->review_note ?? '', 'Backup test card')) {
                    return;
                }
            }
            $payment = $service->attempt($locked, $data['bank'] ?? null, $data['payment_method']);
            if ($data['payment_method'] === 'dummy_card') {
                if ($saved) {
                    $payment->update(['review_note' => 'Default test card •••• '.$saved['last_four']]);
                }
                $settled = $service->settle($locked, $payment->id, $data['scenario']);
                if ($backup && $payment->fresh()->status === 'failed') {
                    $fallback = $service->attempt($locked, null, 'dummy_card');
                    $fallback->update(['review_note' => 'Backup test card •••• '.$backup['last_four']]);
                    $settled = $service->settle($locked, $fallback->id, $data['backup_scenario']);
                    app(BillingAccess::class)->audit($r->user()?->id, 'dummy.backup_method_simulated', $fallback->id, $locked->organisation_id, ['default_method_id' => $saved['id'], 'backup_method_id' => $backup['id']]);
                }
                if ($settled->status === 'pending_registration' && $service->issuedToken) {
                    $r->session()->put('onboarding.'.$locked->id, $service->issuedToken);
                }
            }
        }, 3);

        return redirect('/checkout/'.$order);
    }

    public function outcome(Request $r, string $order)
    {
        $checkout = $this->owned($r, $order);
        if ($this->closed($checkout)) {
            return redirect('/checkout/'.$order);
        }
        abort_if(array_diff(array_keys($r->all()), ['payment_id', 'outcome', '_token']), 422);
        $data = $r->validate(['payment_id' => 'required|uuid', 'outcome' => 'required|in:paid,declined,failed,cancelled,pending']);
        $service = app(PayFirstService::class);
        $order = $service->settle($checkout, $data['payment_id'], $data['outcome']);
        if ($order->status === 'pending_registration' && ! $r->session()->has('onboarding.'.$order->id)) {
            // Rotate and store only in this checkout session; recovery is sent to the verified payment email.
            $token = $service->issuedToken ?? DB::connection('billing')->transaction(function () use ($service, $order) {
                return $service->invite(Subscription::whereKey($order->id)->lockForUpdate()->firstOrFail());
            });
            $r->session()->put('onboarding.'.$order->id, $token);
        }

        return redirect('/checkout/'.$order->id);
    }

    public function onboarding(Request $r, string $order, string $token)
    {
        abort_if($r->user(), 403, 'Sign out before completing a new account registration.');
        $order = app(PayFirstService::class)->tokenOrder($order, $token);
        $c = app(BillingConfiguration::class)->get();

        return Inertia::render('public/paid-register', ['order' => $order, 'token' => $token, 'policyVersion' => $c['policy_version']]);
    }

    public function register(Request $r, string $order, string $token)
    {
        abort_if($r->user(), 403);
        $data = $r->validate(['password' => ['required', 'string', 'max:255', Password::min(12)->mixedCase()->numbers()->symbols(), 'confirmed'], 'terms' => 'accepted', 'policy_version' => 'required|string|max:100']);
        $c = app(BillingConfiguration::class)->get();
        abort_unless(($c['policies_approved'] ?? false) && hash_equals($c['policy_version'] ?? '', $data['policy_version']), 422, 'Review the current policies before registering.');
        try {
            $user = DB::connection('billing')->transaction(function () use ($order, $token, $data) {
                $locked = Subscription::whereKey($order)->lockForUpdate()->firstOrFail();
                $locked = app(PayFirstService::class)->tokenOrder($locked->id, $token);
                // Database unique email plus the locked payment prevent duplicate identities and token replay.
                abort_if(User::on('billing')->where('email', $locked->billing_details['email'])->exists(), 409, 'Use Subscriber Login or password recovery for this email.');
                $user = User::on('billing')->create(['name' => $locked->billing_details['name'], 'email' => $locked->billing_details['email'], 'password' => $data['password']]);
                $user->forceFill(['account_status' => 'pending_verification'])->save();
                $registration = Registration::create(['user_id' => $user->id, 'plan_id' => $locked->plan_id, 'cycle' => $locked->cycle,
                    'company_name' => $locked->billing_details['company'], 'phone' => $locked->billing_details['phone'] ?? null,
                    'legal_acceptance' => ['version' => $data['policy_version'], 'accepted_at' => now()->toIso8601String()]]);
                $locked->update(['buyer_id' => $user->id, 'registration_id' => $registration->id, 'status' => 'pending_verification', 'onboarding_token_hash' => null, 'onboarding_expires_at' => null]);
                app(BillingAccess::class)->audit($user->id, 'paid.registration_completed', $locked->id);

                return $user;
            }, 3);
        } catch (UniqueConstraintViolationException) {
            throw ValidationException::withMessages(['email' => 'Use Subscriber Login or password recovery to continue.']);
        }
        Auth::login($user);
        $r->session()->regenerate();
        try {
            event(new Registered($user));
        } catch (\Throwable $e) {
            report($e);

            return redirect('/email/verify')->with('status', 'verification-delivery-failed');
        }

        return redirect('/email/verify');
    }

    public function resume(Request $r)
    {
        app(PayFirstService::class)->enabled();
        $data = $r->validate(['email' => 'required|email|max:255']);
        DB::connection('billing')->transaction(function () use ($data) {
            $order = Subscription::where('status', 'pending_registration')->where('payment_mode', 'dummy')
                ->where('billing_details->email', mb_strtolower(trim($data['email'])))->latest()->lockForUpdate()->first();
            if ($order && Payment::where('subscription_id', $order->id)->where('status', 'paid')->where('provider', 'dummy')->exists()) {
                app(PayFirstService::class)->invite($order);
            }
        });

        return redirect('/subscription/resume')->with('success', 'If a paid registration is awaiting completion, a secure link has been queued to that email address.');
    }

    public function document(Request $r, string $order)
    {
        $order = $this->owned($r, $order);
        $invoice = Invoice::where('subscription_id', $order->id)->firstOrFail();

        $type = $r->validate(['type' => 'nullable|in:invoice,receipt'])['type'] ?? 'invoice';

        return response(app(InvoicePdf::class)->render($invoice, $type))->header('Content-Type', 'application/pdf')->header('Content-Disposition', 'attachment; filename="'.$invoice->number.($type === 'receipt' ? '-receipt' : '').'.pdf"')->header('Cache-Control', 'private, no-store');
    }
}
