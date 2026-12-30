<?php

use App\Http\Controllers\Api\Platform\AuditLogController;
use App\Http\Controllers\Api\Platform\AuthController;
use App\Http\Controllers\Api\Platform\BillingController;
use App\Http\Controllers\Api\Platform\CompanyController;
use App\Http\Controllers\Api\Platform\DashboardController;
use App\Http\Controllers\Api\Platform\ExchangeRateController;
use App\Http\Controllers\Api\Platform\ModuleController;
use App\Http\Controllers\Api\Platform\PlanController;
use App\Http\Controllers\Api\Platform\SubscriptionController;
use App\Http\Controllers\Api\Platform\TaxRateController;
use App\Http\Controllers\Api\Platform\TeamController;
use App\Http\Middleware\EnsurePlatformAdmin;
use Illuminate\Support\Facades\Route;

// The admin/ app's API: our platform team only. It has its own sign-in
// (auth:platform_api), so a company user's token never works here, and a
// platform token never works on company routes.
Route::prefix('platform')->group(function () {
    Route::post('/auth/login', [AuthController::class, 'login'])->middleware('throttle:login');

    Route::middleware(['auth:platform_api', EnsurePlatformAdmin::class])->group(function () {
        Route::get('/auth/me', [AuthController::class, 'me']);
        Route::post('/auth/logout', [AuthController::class, 'logout']);
        // Each finding and figure is filtered by the permission of the page it comes from.
        Route::get('/dashboard', [DashboardController::class, 'index']);
        Route::get('/dashboard/overview', [DashboardController::class, 'overview']);

        Route::get('/modules', [ModuleController::class, 'index'])->middleware('platform_permission:modules.view');
        Route::middleware('platform_permission:modules.manage')->group(function () {
            Route::post('/modules', [ModuleController::class, 'store']);
            Route::put('/modules/{module}', [ModuleController::class, 'update'])->whereNumber('module');
        });

        Route::middleware('platform_permission:billing.view')->group(function () {
            Route::get('/billing/invoices', [BillingController::class, 'index']);
            Route::get('/billing/companies', [BillingController::class, 'companies']);
        });
        Route::middleware('platform_permission:billing.manage')->group(function () {
            Route::post('/billing/invoices', [BillingController::class, 'store']);
            Route::post('/billing/invoices/{invoice}/pay', [BillingController::class, 'pay'])->whereNumber('invoice');
            Route::post('/billing/invoices/{invoice}/void', [BillingController::class, 'void'])->whereNumber('invoice');
        });

        Route::middleware('platform_permission:companies.view')->group(function () {
            Route::get('/companies', [CompanyController::class, 'index']);
            Route::get('/companies/{company}', [CompanyController::class, 'show'])->whereNumber('company');
        });

        Route::get('/plans', [PlanController::class, 'index'])->middleware('platform_permission:plans.view');
        Route::middleware('platform_permission:plans.manage')->group(function () {
            Route::post('/plans', [PlanController::class, 'store']);
            Route::put('/plans/{plan}', [PlanController::class, 'update'])->whereNumber('plan');
        });

        Route::middleware('platform_permission:subscriptions.view')->group(function () {
            Route::get('/subscriptions', [SubscriptionController::class, 'index']);
            Route::get('/subscriptions/companies', [SubscriptionController::class, 'companies']);
            Route::get('/subscriptions/companies/{company}', [SubscriptionController::class, 'show'])->whereNumber('company');
        });
        Route::put('/subscriptions/companies/{company}', [SubscriptionController::class, 'update'])
            ->whereNumber('company')
            ->middleware('platform_permission:subscriptions.manage');

        Route::middleware('platform_permission:audit_logs.view')->group(function () {
            Route::get('/audit-logs', [AuditLogController::class, 'index']);
            Route::get('/audit-logs/{log}', [AuditLogController::class, 'show'])->whereNumber('log');
        });

        Route::get('/tax-rates', [TaxRateController::class, 'index'])->middleware('platform_permission:statutory_rates.view');
        Route::middleware('platform_permission:statutory_rates.manage')->group(function () {
            Route::post('/tax-rates', [TaxRateController::class, 'store']);
            Route::put('/tax-rates/{rate}', [TaxRateController::class, 'update'])->whereNumber('rate');
        });

        Route::get('/exchange-rates', [ExchangeRateController::class, 'index'])->middleware('platform_permission:tax_exchange_rates.view');
        Route::middleware('platform_permission:tax_exchange_rates.manage')->group(function () {
            Route::post('/exchange-rates', [ExchangeRateController::class, 'store']);
            Route::put('/exchange-rates/{rate}', [ExchangeRateController::class, 'update'])->whereNumber('rate');
            Route::delete('/exchange-rates/{rate}', [ExchangeRateController::class, 'destroy'])->whereNumber('rate');
        });

        Route::get('/team', [TeamController::class, 'index'])->middleware('platform_permission:team.view');
        Route::middleware('platform_permission:team.manage')->group(function () {
            Route::post('/team/members', [TeamController::class, 'storeMember']);
            Route::put('/team/members/{member}', [TeamController::class, 'updateMember'])->whereNumber('member');
            Route::post('/team/roles', [TeamController::class, 'storeRole']);
            Route::put('/team/roles/{role}', [TeamController::class, 'updateRole'])->whereNumber('role');
        });
    });
});
