<?php

use App\Http\Controllers\Settings\AppearanceController;
use App\Http\Controllers\Settings\AvatarController;
use App\Http\Controllers\Settings\EmailController;
use App\Http\Controllers\Settings\ProfileController;
use App\Http\Controllers\Settings\SecurityController;
use App\Http\Controllers\Settings\TemporaryPasswordController;
use App\Http\Middleware\UseTenantWorkspace;
use Illuminate\Auth\Middleware\RequirePassword;
use Illuminate\Support\Facades\Route;

Route::middleware(['auth'])->group(function () {
    Route::get('settings/temporary-password', [TemporaryPasswordController::class, 'edit']);
    Route::post('settings/temporary-password', [TemporaryPasswordController::class, 'update'])->middleware('throttle:6,1');
    Route::redirect('settings', '/settings/profile');

    Route::get('settings/profile', [ProfileController::class, 'edit'])->middleware(UseTenantWorkspace::class.':navigation')->name('profile.edit');
    Route::patch('settings/profile', [ProfileController::class, 'update'])->name('profile.update');

    Route::get('settings/profile/avatar', [AvatarController::class, 'show'])->name('profile.avatar.show');
    Route::post('settings/profile/avatar', [AvatarController::class, 'update'])->middleware('throttle:20,1')->name('profile.avatar.update');
    Route::delete('settings/profile/avatar', [AvatarController::class, 'destroy'])->name('profile.avatar.destroy');

    Route::put('settings/email', [EmailController::class, 'update'])->middleware('throttle:6,1')->name('profile.email.update');
    Route::delete('settings/email', [EmailController::class, 'destroy'])->name('profile.email.destroy');
    Route::get('settings/email/confirm/{id}/{hash}', [EmailController::class, 'confirm'])->middleware(['signed', 'throttle:6,1'])->name('profile.email.confirm');
    Route::patch('settings/appearance', [AppearanceController::class, 'update'])->name('appearance.update');
});

Route::middleware(['auth', 'verified'])->group(function () {
    Route::delete('settings/profile', [ProfileController::class, 'destroy'])->name('profile.destroy');

    Route::get('settings/security', [SecurityController::class, 'edit'])
        ->middleware([RequirePassword::class, UseTenantWorkspace::class.':navigation'])
        ->name('security.edit');

    Route::put('settings/password', [SecurityController::class, 'update'])
        ->middleware('throttle:6,1')
        ->name('user-password.update');

    Route::get('settings/appearance', [AppearanceController::class, 'edit'])
        ->middleware(UseTenantWorkspace::class.':navigation')
        ->name('appearance.edit');
});

Route::get('.well-known/passkey-endpoints', function () {
    return response()->json([
        'enroll' => route('security.edit'),
        'manage' => route('security.edit'),
    ]);
})->name('well-known.passkeys');
