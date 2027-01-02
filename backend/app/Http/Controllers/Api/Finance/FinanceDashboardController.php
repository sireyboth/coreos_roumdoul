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
    public function __invoke(Request $request, FinanceReport $report, FinanceSettings $settings)
    {
        $today = CarbonImmutable::parse($settings->today($request->user()));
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
        $filters['currency'] ??= $settings->for($settings->company($request->user()))->default_currency;

        return [
            ...$report->overview($filters, $today->toDateString()),
            'from' => $filters['from'],
            'to' => $filters['to'],
            'customers' => Customer::query()->orderByRaw('coalesce(name_en, name_km)')->get(['id', 'name_en', 'name_km']),
        ];
    }
}
