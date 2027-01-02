<?php

namespace App\Http\Controllers\Api\Finance;

use App\Http\Controllers\Controller;
use App\Models\Customer;
use App\Models\Invoice;
use App\Services\Finance\FinanceReport;
use App\Services\Finance\FinanceSettings;
use Carbon\CarbonImmutable;
use Illuminate\Http\Request;
use Illuminate\Validation\Rule;

class FinanceDashboardController extends Controller
{
    public function __construct(private FinanceReport $report, private FinanceSettings $settings) {}

    public function __invoke(Request $request)
    {
        [$filters, $today] = $this->filters($request);

        return [
            ...$this->report->overview($filters, $today),
            'from' => $filters['from'],
            'to' => $filters['to'],
            'customers' => Customer::query()->orderByRaw('coalesce(name_en, name_km)')->get(['id', 'name_en', 'name_km']),
        ];
    }

    /** The same numbers with what is behind them, for the PDF and Excel report. */
    public function report(Request $request)
    {
        [$filters, $today] = $this->filters($request);
        $user = $request->user();

        return [
            ...$this->report->overview($filters, $today),
            ...$this->report->breakdown($filters, $today),
            'from' => $filters['from'],
            'to' => $filters['to'],
            'today' => $today,
            // Totals are for anyone who may see reports; single invoices and payments need their own permission.
            'unpaid' => $user->hasCompanyPermission('invoices.view') ? $this->report->unpaid($filters, $today) : null,
            'invoices' => $user->hasCompanyPermission('invoices.view') ? $this->report->invoices($filters, $today) : null,
            'payments' => $user->hasCompanyPermission('invoice_payments.view') ? $this->report->payments($filters, $today) : null,
        ];
    }

    /** @return array{0: array<string, mixed>, 1: string} the filters with their defaults, and today */
    private function filters(Request $request): array
    {
        $today = CarbonImmutable::parse($this->settings->today($request->user()));
        $filters = $request->validate([
            'from' => ['nullable', 'date_format:Y-m-d'],
            'to' => ['nullable', 'date_format:Y-m-d', 'after_or_equal:from'],
            'currency' => ['nullable', Rule::in(Invoice::CURRENCIES)],
            'customer_id' => ['nullable', 'integer'],
            'type' => ['nullable', Rule::in(Invoice::TYPES)],
            'status' => ['nullable', Rule::in([...Invoice::STATUSES, 'overdue', 'open'])],
        ]);
        $filters['from'] ??= $today->startOfMonth()->toDateString();
        $filters['to'] ??= max($today->endOfMonth()->toDateString(), $filters['from']);
        $filters['currency'] ??= $this->settings->for($this->settings->company($request->user()))->default_currency;

        return [$filters, $today->toDateString()];
    }
}
