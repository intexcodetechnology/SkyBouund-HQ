<?php

use App\Http\Controllers\Billing\PublicController;
use App\Http\Controllers\CustomerController;
use App\Http\Controllers\CustomerImportController;
use App\Http\Controllers\ProductController;
use App\Http\Controllers\ReportController;
use App\Http\Controllers\TaskController;
use App\Http\Controllers\WhatsAppTemplateController;
use App\Http\Controllers\WorkspaceController;
use App\Http\Middleware\RequireActiveAccount;
use App\Http\Middleware\RequireSubscriberAccount;
use App\Http\Middleware\UseTenantWorkspace;
use Illuminate\Support\Facades\Route;
use Inertia\Inertia;
use Laravel\Fortify\Features;

Route::get('/', [PublicController::class, 'landing'])->name('home');
Route::get('/super-admin/login', fn () => Inertia::render('auth/login', [
    'portal' => 'super_admin',
    'canResetPassword' => Features::enabled(Features::resetPasswords()),
    'status' => session('status'),
]))->middleware('guest')->name('super-admin.login');
require __DIR__.'/billing.php';
Route::middleware(['auth', 'verified', RequireActiveAccount::class])->group(function () {
    Route::post('workspace/branch', [WorkspaceController::class, 'switchBranch'])->middleware(RequireSubscriberAccount::class)->name('workspace.branch');
    Route::middleware(UseTenantWorkspace::class)->group(function () {
        Route::get('dashboard', [WorkspaceController::class, 'dashboard'])->name('dashboard');
        Route::get('auto-dialing', [WorkspaceController::class, 'dialer'])->name('autodial');
        Route::get('customers', [CustomerController::class, 'index'])->name('customers.index');
        Route::post('customers', [CustomerController::class, 'store'])->name('customers.store');
        Route::get('customers/import-template', [CustomerImportController::class, 'template'])->name('customers.import-template');
        Route::post('customers/import', [CustomerImportController::class, 'preview'])->middleware('throttle:6,1')->name('customers.import');
        Route::get('customers/import/{batch}', [CustomerImportController::class, 'show'])->whereUuid('batch');
        Route::post('customers/import/{batch}/confirm', [CustomerImportController::class, 'confirm'])->whereUuid('batch')->middleware('throttle:10,1');
        Route::get('customers/import/{batch}/errors', [CustomerImportController::class, 'errors'])->whereUuid('batch');
        Route::delete('customers/import/{batch}', [CustomerImportController::class, 'discard'])->whereUuid('batch');
        Route::patch('customers/{customer}/outcome', [CustomerController::class, 'outcome'])->whereUuid('customer')->middleware('throttle:60,1')->name('customers.outcome');
        Route::patch('customers/{customer}', [CustomerController::class, 'update'])->whereUuid('customer')->name('customers.update');
        Route::delete('customers/{customer}', [CustomerController::class, 'destroy'])->whereUuid('customer')->name('customers.destroy');
        Route::get('catalogue-template', [TaskController::class, 'index'])->name('tasks.index');
        // Former address of the Catalogue & Template page; keeps old links working.
        Route::get('tasks', fn () => redirect('/catalogue-template'));
        Route::post('tasks', [TaskController::class, 'store'])->name('tasks.store');
        Route::put('tasks/whatsapp-template', [WhatsAppTemplateController::class, 'update'])->middleware('throttle:30,1')->name('tasks.whatsapp-template');
        Route::patch('tasks/{task}', [TaskController::class, 'update'])->whereUuid('task')->name('tasks.update');
        Route::get('products', [ProductController::class, 'index'])->name('products.index');
        Route::post('products', [ProductController::class, 'store'])->name('products.store');
        Route::patch('products/{product}', [ProductController::class, 'update'])->whereUuid('product')->name('products.update');
        Route::delete('products/{product}', [ProductController::class, 'destroy'])->whereUuid('product')->name('products.destroy');
        Route::get('agents', [WorkspaceController::class, 'agents'])->name('agents.index');
        Route::get('reports', [ReportController::class, 'index'])->name('reports.index');
        Route::get('reports/work.csv', [ReportController::class, 'workCsv'])->middleware('throttle:30,1')->name('reports.work-csv');
        Route::get('reports/performance.csv', [ReportController::class, 'performanceCsv'])->middleware('throttle:30,1')->name('reports.performance-csv');
        Route::get('reports/work.pdf', [ReportController::class, 'workPdf'])->middleware('throttle:10,1')->name('reports.work-pdf');
    });
    Route::middleware(UseTenantWorkspace::class.':configuration')->group(function () {
        Route::get('system-settings/logo', [\App\Http\Controllers\WorkspaceSettingsController::class, 'logo']);
        Route::get('system-settings', [\App\Http\Controllers\WorkspaceSettingsController::class, 'index'])->name('system.settings');
        Route::get('system-settings/{section}', [\App\Http\Controllers\WorkspaceSettingsController::class, 'index']);
        Route::post('system-settings/{section}', [\App\Http\Controllers\WorkspaceSettingsController::class, 'save'])->middleware('throttle:30,1');
    });
});
require __DIR__.'/settings.php';
