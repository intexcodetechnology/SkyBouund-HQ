<?php

namespace App\Http\Controllers\Settings;

use App\Http\Controllers\Controller;
use Illuminate\Http\Request;
use Illuminate\Support\Str;
use Illuminate\Validation\Rules\Password;
use Inertia\Inertia;

final class TemporaryPasswordController extends Controller
{
    public function edit(Request $r)
    {
        abort_unless($r->user()->password_change_required, 404);

        return Inertia::render('auth/temporary-password');
    }

    public function update(Request $r)
    {
        abort_unless($r->user()->password_change_required, 404);
        $data = $r->validate(['current_password' => 'required|current_password', 'password' => ['required', 'confirmed', 'different:current_password', Password::min(12)->mixedCase()->numbers()->symbols()]]);
        $r->user()->forceFill(['password' => $data['password'], 'password_change_required' => false, 'remember_token' => Str::random(60)])->save();
        $r->session()->regenerate();

        return redirect('/dashboard')->with('success', 'Password changed.');
    }
}
