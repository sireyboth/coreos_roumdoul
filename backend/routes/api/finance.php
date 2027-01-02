<?php

// Finance module: customers, invoices and the payments received for them.
// Loaded by routes/api.php inside the signed-in, active-company group.

use App\Http\Controllers\Api\Finance\CustomerController;
use App\Http\Controllers\Api\Finance\FinanceDashboardController;
use App\Http\Controllers\Api\Finance\FinanceItemController;
use App\Http\Controllers\Api\Finance\FinanceSettingsController;
use App\Http\Controllers\Api\Finance\InvoiceController;
use App\Http\Controllers\Api\Finance\InvoicePaymentController;
use Illuminate\Support\Facades\Route;

Route::middleware('module:finance')->prefix('finance')->group(function () {
    Route::get('/dashboard', FinanceDashboardController::class)->middleware('company_permission:finance_reports.view');
    Route::get('/report', [FinanceDashboardController::class, 'report'])->middleware('company_permission:finance_reports.view');

    Route::get('/customers', [CustomerController::class, 'index'])->middleware('company_permission:customers.view');
    Route::get('/customers/{customer}', [CustomerController::class, 'show'])->whereNumber('customer')->middleware('company_permission:customers.view');
    Route::middleware('company_permission:customers.manage')->group(function () {
        Route::post('/customers', [CustomerController::class, 'store']);
        Route::put('/customers/{customer}', [CustomerController::class, 'update'])->whereNumber('customer');
        Route::delete('/customers/{customer}', [CustomerController::class, 'destroy'])->whereNumber('customer');
        Route::post('/customers/{customer}/logo', [CustomerController::class, 'storeLogo'])->whereNumber('customer');
        Route::delete('/customers/{customer}/logo', [CustomerController::class, 'destroyLogo'])->whereNumber('customer');
    });

    Route::get('/items', [FinanceItemController::class, 'index'])->middleware('company_permission:finance_items.view');
    Route::middleware('company_permission:finance_items.manage')->group(function () {
        Route::post('/items', [FinanceItemController::class, 'store']);
        Route::put('/items/{item}', [FinanceItemController::class, 'update'])->whereNumber('item');
        Route::delete('/items/{item}', [FinanceItemController::class, 'destroy'])->whereNumber('item');
    });

    Route::middleware('company_permission:invoices.view')->group(function () {
        Route::get('/invoices', [InvoiceController::class, 'index']);
        Route::get('/invoices/open/{token}', [InvoiceController::class, 'open']);
        Route::get('/invoices/{invoice}', [InvoiceController::class, 'show'])->whereNumber('invoice');
        Route::get('/invoices/{invoice}/html', [InvoiceController::class, 'html'])->whereNumber('invoice');
    });
    Route::middleware('company_permission:invoices.manage')->group(function () {
        Route::get('/options', [InvoiceController::class, 'options']);
        Route::post('/invoices/calculate', [InvoiceController::class, 'calculate']);
        Route::post('/invoices', [InvoiceController::class, 'store']);
        Route::put('/invoices/{invoice}', [InvoiceController::class, 'update'])->whereNumber('invoice');
        Route::delete('/invoices/{invoice}', [InvoiceController::class, 'destroy'])->whereNumber('invoice');
    });
    Route::post('/invoices/import', [InvoiceController::class, 'import'])->middleware(['company_permission:invoices.manage', 'company_permission:invoices.issue']);
    Route::post('/invoices/{invoice}/issue', [InvoiceController::class, 'issue'])->whereNumber('invoice')->middleware('company_permission:invoices.issue');
    Route::post('/invoices/{invoice}/cancel', [InvoiceController::class, 'cancel'])->whereNumber('invoice')->middleware('company_permission:invoices.cancel');

    Route::get('/payments', [InvoicePaymentController::class, 'index'])->middleware('company_permission:invoice_payments.view');
    Route::post('/invoices/{invoice}/payments', [InvoicePaymentController::class, 'store'])->whereNumber('invoice')->middleware('company_permission:invoice_payments.manage');
    Route::post('/payments/{payment}/reverse', [InvoicePaymentController::class, 'reverse'])->whereNumber('payment')->middleware('company_permission:invoice_payments.reverse');

    Route::get('/settings', [FinanceSettingsController::class, 'show'])->middleware('company_permission:finance_settings.view');
    Route::middleware('company_permission:finance_settings.manage')->group(function () {
        Route::put('/settings', [FinanceSettingsController::class, 'update']);
        Route::post('/settings/logo', [FinanceSettingsController::class, 'storeLogo']);
        Route::delete('/settings/logo', [FinanceSettingsController::class, 'destroyLogo']);
    });
    Route::middleware('company_permission:finance_settings.templates')->group(function () {
        Route::put('/settings/look', [FinanceSettingsController::class, 'updateLook']);
        Route::post('/settings/preview', [FinanceSettingsController::class, 'preview']);
    });
});
