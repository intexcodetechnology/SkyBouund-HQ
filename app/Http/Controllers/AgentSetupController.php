<?php

namespace App\Http\Controllers;

use App\Models\User;
use Illuminate\Auth\Events\Verified;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Auth;
use Illuminate\Validation\Rules\Password;
use Inertia\Inertia;
use Inertia\Response;

/**
 * The page an invited agent reaches from their invitation email: opening the signed link proves
 * they own the address, and they choose their own name and password before signing in.
 */
class AgentSetupController extends Controller
{
    private function invited(int $id, string $hash): User
    {
        $user = User::on('billing')->find($id);
        abort_unless($user && $user->agent_code && hash_equals(sha1($user->getEmailForVerification()), $hash), 403, 'This invitation link is not valid.');

        return $user;
    }

    private function done(): RedirectResponse
    {
        return redirect()->route('login')->with('status', 'Your account is already set up. Sign in with your email and password.');
    }

    public function show(int $id, string $hash): Response|RedirectResponse
    {
        $user = $this->invited($id, $hash);
        if ($user->hasVerifiedEmail()) {
            return $this->done();
        }

        return Inertia::render('auth/agent-setup', [
            'email' => $user->email,
            'agentCode' => $user->agent_code,
            'passwordRules' => 'At least 12 characters, with upper and lower case letters, a number and a symbol.',
        ]);
    }

    public function store(Request $r, int $id, string $hash): RedirectResponse
    {
        $user = $this->invited($id, $hash);
        if ($user->hasVerifiedEmail()) {
            return $this->done();
        }
        $data = $r->validate([
            'name' => ['required', 'string', 'max:255'],
            'password' => ['required', 'confirmed', Password::min(12)->mixedCase()->numbers()->symbols()],
        ]);
        $user->forceFill(['name' => trim($data['name']), 'password' => $data['password'], 'password_change_required' => false, 'email_verified_at' => now()])->save();
        event(new Verified($user));

        // Someone else signed in on this browser (e.g. the Admin testing the link) must not stay signed in.
        if (Auth::check()) {
            Auth::guard('web')->logout();
            $r->session()->invalidate();
            $r->session()->regenerateToken();
        }

        return redirect()->route('login')->with('status', 'Your account is ready. Sign in with your email and the password you just chose.');
    }
}
