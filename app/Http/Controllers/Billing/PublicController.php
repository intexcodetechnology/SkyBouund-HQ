<?php

namespace App\Http\Controllers\Billing;

use App\Http\Controllers\Controller;
use App\Models\Billing\Plan;
use App\Services\Billing\BillingConfiguration;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;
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

    public function pricing(Request $request): Response
    {
        $configuration = app(BillingConfiguration::class);

        $plans = $configuration->publicPlans()->filter(fn ($plan) => $configuration->available($plan))->values();

        $cycle = $request->session()->get('selected_offer.cycle', 'monthly');

        return Inertia::render('public/pricing', ['plans' => $configuration->ready() || $configuration->dummyEnabled() ? $plans : [], 'signupAvailable' => $configuration->ready() && $configuration->dummyEnabled(), 'testMode' => $configuration->dummyEnabled(), 'selectedCycle' => $cycle === 'yearly' && $plans->contains(fn ($p) => $p->yearly_amount > 0) ? 'yearly' : 'monthly']);
    }

    public function select(Request $request): RedirectResponse
    {
        if ($request->user()?->isSuperAdmin()) {
            return redirect('/platform');
        }
        $data = $request->validate(['plan_id' => 'required|uuid', 'cycle' => 'required|in:monthly,yearly']);
        $plan = Plan::whereKey($data['plan_id'])->firstOrFail();
        abort_unless(app(BillingConfiguration::class)->dummyEnabled() && app(BillingConfiguration::class)->isPublic($plan) && app(BillingConfiguration::class)->ready() && app(BillingConfiguration::class)->available($plan, $data['cycle']), 422, 'Signup is not available for this offer.');
        $request->session()->put('selected_offer', $data);

        return redirect('/checkout');
    }

    public function startCheckout(Request $request): RedirectResponse
    {
        if ($request->user()?->isSuperAdmin()) {
            return redirect('/platform');
        }
        $data = $request->validate(['cycle' => 'sometimes|in:monthly,yearly', 'plan_id' => 'sometimes|uuid']);
        $configuration = app(BillingConfiguration::class);
        if (empty($data['plan_id']) && $configuration->publicPlans()->count() > 1) {
            return redirect('/plans');
        }
        $plan = isset($data['plan_id']) ? Plan::findOrFail($data['plan_id']) : $configuration->standardPlan();
        $cycle = $data['cycle'] ?? ($plan && $configuration->available($plan, 'monthly') ? 'monthly' : 'yearly');
        if (! $configuration->dummyEnabled() || ! $configuration->ready() || ! $plan || ! $configuration->purchasableFor($request->user(), $plan) || ! $configuration->available($plan, $cycle)) {
            return back()->withErrors(['checkout' => 'Subscription checkout is currently unavailable for this billing interval. Please try another available interval or contact the platform administrator.']);
        }
        $request->session()->put('selected_offer', ['plan_id' => $plan->id, 'cycle' => $cycle]);

        return redirect('/checkout');
    }

    public function register(Request $request): RedirectResponse
    {
        return redirect('/checkout');
    }

    public function store(Request $request): RedirectResponse
    {
        abort(422, 'Complete payment before creating your subscriber account.');
    }

    public function legal(Request $request, string $policy): Response|RedirectResponse
    {
        abort_unless(in_array($policy, ['terms', 'privacy'], true), 404);
        if ($request->query('preview') === 'draft') {
            abort_unless(app()->environment('local'), 404);

            return Inertia::render('public/legal', [
                'title' => $policy === 'terms' ? 'Terms & Conditions' : 'Privacy Policy',
                'content' => file_get_contents(resource_path('policies/'.$policy.'-draft.md')),
                'version' => 'Draft — not published',
                'draft' => true,
                'policy' => $policy,
                'lastUpdated' => '2026-12-14',
                'effectiveDate' => null,
            ]);
        }
        $c = app(BillingConfiguration::class)->get();
        abort_unless(($c['policies_approved'] ?? false) && ! empty($c[$policy.'_content']), 404, 'This policy has not been published.');
        if (! empty($c[$policy.'_url'])) {
            return redirect()->away($c[$policy.'_url']);
        }

        return Inertia::render('public/legal', [
            'title' => $c[$policy.'_title'] ?? ($policy === 'terms' ? 'Terms & Conditions' : 'Privacy Policy'),
            'content' => $c[$policy.'_content'], 'version' => $c['policy_version'],
            'policy' => $policy, 'draft' => false,
            'lastUpdated' => $c[$policy.'_updated_at'] ?? null,
            'effectiveDate' => $c[$policy.'_effective_date'] ?? null,
        ]);
    }
}
