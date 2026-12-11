<?php

namespace App\Http\Controllers\Billing;

use App\Http\Controllers\Controller;
use App\Models\Billing\Plan;
use App\Models\Billing\Registration;
use App\Models\User;
use App\Services\Billing\BillingAccess;
use App\Services\Billing\BillingConfiguration;
use Illuminate\Auth\Events\Registered;
use Illuminate\Database\UniqueConstraintViolationException;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Auth;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\Rules\Password;
use Illuminate\Validation\ValidationException;
use Inertia\Inertia;
use Inertia\Response;

final class PublicController extends Controller
{
    public function landing(): Response
    {
        return Inertia::render('public/landing');
    }

    public function features(): Response
    {
        return Inertia::render('public/features');
    }

    public function pricing(): Response
    {
        $configuration = app(BillingConfiguration::class);

        return Inertia::render('public/pricing', ['plans' => Plan::where('active', true)->get()->filter(fn ($p) => $configuration->available($p))->values(), 'signupAvailable' => $configuration->ready()]);
    }

    public function select(Request $request): RedirectResponse
    {
        if ($request->user()?->isSuperAdmin()) {
            return redirect('/platform');
        }
        $data = $request->validate(['plan_id' => 'required|uuid', 'cycle' => 'required|in:monthly,yearly']);
        $plan = Plan::whereKey($data['plan_id'])->firstOrFail();
        abort_unless(app(BillingConfiguration::class)->ready() && app(BillingConfiguration::class)->available($plan, $data['cycle']), 422, 'Signup is not available for this offer.');
        $request->session()->put('selected_offer', $data);

        return redirect($request->user() ? '/billing/checkout' : '/register');
    }

    public function register(Request $request): Response|RedirectResponse
    {
        $offer = $request->session()->get('selected_offer');
        if (! $offer) {
            return redirect('/plans');
        }
        $plan = Plan::whereKey($offer['plan_id'])->first();
        if (! $plan || ! app(BillingConfiguration::class)->ready() || ! app(BillingConfiguration::class)->available($plan, $offer['cycle'])) {
            return redirect('/plans');
        }
        $c = app(BillingConfiguration::class)->get();

        return Inertia::render('public/register', ['plan' => $plan, 'cycle' => $offer['cycle'], 'policyVersion' => $c['policy_version'], 'phoneRequired' => (bool) ($c['phone_required'] ?? false)]);
    }

    public function store(Request $request): RedirectResponse
    {
        $request->merge(['email' => mb_strtolower(trim((string) $request->input('email')))]);
        $c = app(BillingConfiguration::class)->get();
        $data = $request->validate(['name' => 'required|string|max:255', 'email' => 'required|email|max:255|unique:users,email', 'company_name' => 'required|string|max:255', 'phone' => [($c['phone_required'] ?? false) ? 'required' : 'nullable', 'string', 'max:32'], 'password' => ['required', 'string', Password::min(12)->mixedCase()->numbers()->symbols(), 'confirmed'], 'terms' => 'accepted', 'policy_version' => 'required|string|max:100']);
        $offer = $request->session()->get('selected_offer');
        abort_unless($offer && app(BillingConfiguration::class)->ready() && hash_equals($c['policy_version'], $data['policy_version']), 422, 'The published policies or selected offer changed. Review pricing and register again.');
        $plan = Plan::whereKey($offer['plan_id'])->firstOrFail();
        abort_unless(app(BillingConfiguration::class)->available($plan, $offer['cycle']), 422);
        try {
            $user = DB::connection('billing')->transaction(function () use ($data, $offer) {
                $user = User::on('billing')->create(['name' => $data['name'], 'email' => $data['email'], 'password' => $data['password']]);
                $user->forceFill(['account_status' => 'pending_verification'])->save();
                Registration::create(['user_id' => $user->id, 'plan_id' => $offer['plan_id'], 'cycle' => $offer['cycle'], 'company_name' => $data['company_name'], 'phone' => $data['phone'] ?? null, 'legal_acceptance' => ['version' => $data['policy_version'], 'accepted_at' => now()->toIso8601String()]]);
                app(BillingAccess::class)->audit($user->id, 'registration.created');

                return $user;
            });
        } catch (UniqueConstraintViolationException) {
            throw ValidationException::withMessages(['email' => 'An account with this email already exists. Please log in or reset your password.']);
        }
        Auth::login($user);
        $request->session()->regenerate();
        try {
            event(new Registered($user));
        } catch (\Throwable $error) {
            report($error);

            return redirect('/email/verify')->with('status', 'verification-delivery-failed');
        }

        return redirect('/email/verify');
    }

    public function legal(string $policy): Response|RedirectResponse
    {
        abort_unless(in_array($policy, ['terms', 'privacy'], true), 404);
        $c = app(BillingConfiguration::class)->get();
        abort_unless(($c['policies_approved'] ?? false) && ! empty($c[$policy.'_content']), 404, 'This policy has not been published.');
        if (! empty($c[$policy.'_url'])) {
            return redirect()->away($c[$policy.'_url']);
        }

        return Inertia::render('public/legal', ['title' => $policy === 'terms' ? 'Terms & Conditions' : 'Privacy Policy', 'content' => $c[$policy.'_content'], 'version' => $c['policy_version']]);
    }
}
