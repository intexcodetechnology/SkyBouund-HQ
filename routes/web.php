<?php

use App\Http\Controllers\AgentManagementController;
use App\Http\Controllers\AgentSetupController;
use App\Http\Controllers\AgentWorkController;
use App\Http\Controllers\Billing\PublicController;
use App\Http\Controllers\CustomerController;
use App\Http\Controllers\CustomerImportController;
use App\Http\Controllers\ProductController;
use App\Http\Controllers\ProductImageController;
use App\Http\Controllers\ProductImportController;
use App\Http\Controllers\ReportController;
use App\Http\Controllers\TaskController;
use App\Http\Controllers\WhatsAppTemplateController;
use App\Http\Controllers\WorkspaceController;
use App\Http\Controllers\WorkspaceSettingsController;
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
// Invited agents verify their email and choose their own name and password here.
Route::get('agent-setup/{id}/{hash}', [AgentSetupController::class, 'show'])->whereNumber('id')->middleware(['signed', 'throttle:30,1'])->name('agent.setup');
Route::post('agent-setup/{id}/{hash}', [AgentSetupController::class, 'store'])->whereNumber('id')->middleware(['signed', 'throttle:10,1']);
Route::middleware(['auth', 'verified', RequireActiveAccount::class])->group(function () {
    Route::post('workspace/branch', [WorkspaceController::class, 'switchBranch'])->middleware(RequireSubscriberAccount::class)->name('workspace.branch');
    Route::middleware(UseTenantWorkspace::class)->group(function () {
        Route::get('dashboard', [WorkspaceController::class, 'dashboard'])->name('dashboard');
        Route::get('auto-dialing', [WorkspaceController::class, 'dialer'])->name('autodial');
        Route::post('auto-dialing/attempts', [AgentWorkController::class, 'attempt'])->middleware('throttle:120,1');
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
        Route::patch('customers/{customer}/assignment', [AgentManagementController::class, 'assignCustomer'])->whereUuid('customer');
        Route::delete('customers/{customer}', [CustomerController::class, 'destroy'])->whereUuid('customer')->name('customers.destroy');
        Route::get('catalogue-template', [TaskController::class, 'index'])->name('tasks.index');
        // Former address of the Catalogue & Template page; keeps old links working.
        Route::get('tasks', fn () => redirect('/catalogue-template'));
        Route::post('tasks', [TaskController::class, 'store'])->name('tasks.store');
        Route::put('tasks/whatsapp-template', [WhatsAppTemplateController::class, 'update'])->middleware('throttle:30,1')->name('tasks.whatsapp-template');
        Route::patch('tasks/{task}', [TaskController::class, 'update'])->whereUuid('task')->name('tasks.update');
        Route::get('products', [ProductController::class, 'index'])->name('products.index');
        Route::get('products/import-template', [ProductImportController::class, 'template']);
        Route::post('products/import/preview', [ProductImportController::class, 'preview'])->middleware('throttle:6,1');
        Route::post('products/import/confirm', [ProductImportController::class, 'confirm'])->middleware('throttle:6,1');
        Route::post('products', [ProductController::class, 'store'])->name('products.store');
        Route::get('products/{product}/image', [ProductImageController::class, 'show'])->whereUuid('product');
        Route::post('products/{product}/image', [ProductImageController::class, 'store'])->whereUuid('product')->middleware('throttle:10,1');
        Route::patch('products/{product}', [ProductController::class, 'update'])->whereUuid('product')->name('products.update');
        Route::delete('products/{product}', [ProductController::class, 'destroy'])->whereUuid('product')->name('products.destroy');
        Route::get('dashboard/reminders/live', [AgentWorkController::class, 'live'])->middleware('throttle:120,1');
        Route::post('dashboard/reminders/{reminder}/done', [AgentWorkController::class, 'complete'])->whereUuid('reminder');
        Route::get('reports', [ReportController::class, 'index'])->name('reports.index');
        Route::get('reports/work.csv', [ReportController::class, 'workCsv'])->middleware('throttle:30,1')->name('reports.work-csv');
        Route::get('reports/work.xlsx', [ReportController::class, 'workExcel'])->middleware('throttle:10,1');
        Route::get('reports/performance.csv', [ReportController::class, 'performanceCsv'])->middleware('throttle:30,1')->name('reports.performance-csv');
        Route::get('reports/work.pdf', [ReportController::class, 'workPdf'])->middleware('throttle:10,1')->name('reports.work-pdf');
    });
    Route::middleware(UseTenantWorkspace::class.':configuration')->group(function () {
        Route::get('agents', [AgentManagementController::class, 'index'])->name('agents.index');
        Route::post('agents', [AgentManagementController::class, 'store'])->middleware('throttle:10,1');
        Route::post('agents/{agent}/status', [AgentManagementController::class, 'status'])->whereNumber('agent');
        Route::patch('agents/{agent}', [AgentManagementController::class, 'update'])->whereNumber('agent');
        Route::delete('agents/{agent}', [AgentManagementController::class, 'destroy'])->whereNumber('agent')->middleware('throttle:20,1');
        Route::post('agents/{agent}/verification', [AgentManagementController::class, 'resendVerification'])->whereNumber('agent')->middleware('throttle:5,1');
        Route::post('agents/{agent}/password-reset', [AgentManagementController::class, 'resetPassword'])->whereNumber('agent')->middleware('throttle:5,1');
        Route::post('agents/{agent}/reminder', [AgentManagementController::class, 'remind'])->whereNumber('agent')->middleware('throttle:20,1');
        Route::get('agents/{agent}/customers', [AgentManagementController::class, 'customers'])->whereNumber('agent');
        Route::get('agents/{agent}', [AgentWorkController::class, 'show'])->whereNumber('agent')->name('agents.show');
        Route::post('agents/{agent}/nudge', [AgentWorkController::class, 'nudge'])->whereNumber('agent')->middleware('throttle:30,1');
        Route::post('agents/groups', [AgentManagementController::class, 'group']);
        Route::patch('agents/groups/{group}', [AgentManagementController::class, 'renameGroup'])->whereUuid('group');
        Route::delete('agents/groups/{group}', [AgentManagementController::class, 'deleteGroup'])->whereUuid('group');
        Route::post('agents/extra-capacity', [AgentManagementController::class, 'purchase'])->middleware('throttle:10,1');
        Route::get('system-settings/logo', [WorkspaceSettingsController::class, 'logo']);
        Route::get('system-settings', [WorkspaceSettingsController::class, 'index'])->name('system.settings');
        Route::get('system-settings/{section}', [WorkspaceSettingsController::class, 'index']);
        Route::post('system-settings/{section}', [WorkspaceSettingsController::class, 'save'])->middleware('throttle:30,1');
    });
});
require __DIR__.'/settings.php';
