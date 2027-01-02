<?php

namespace App\Services\Finance;

use App\Models\Invoice;
use App\Models\InvoicePayment;
use Carbon\CarbonImmutable;
use Illuminate\Database\Eloquent\Builder;

/**
 * The Finance overview, in one currency at a time: dollars and riel are never
 * added together. "Invoiced" is what was billed, by issue date; "received" is
 * money that came in, by payment date. They are different things and rarely equal.
 * "Outstanding" and "overdue" are what customers owe today, whatever dates are
 * chosen: an old unpaid invoice must not disappear when a new month starts.
 */
class FinanceReport
{
    private const MONTHS = 6;

    /**
     * @param  array<string, mixed>  $filters  from, to, currency, and optionally customer_id, type, status
     * @return array<string, mixed>
     */
    public function overview(array $filters, string $today): array
    {
        $currency = $filters['currency'];
        $between = [$filters['from'], $filters['to']];
        $sum = fn (Builder $query, string $column) => Decimal::money($query->sum($column), $currency);
        $invoices = fn () => $this->matching(Invoice::query(), $filters, $today)->whereDate('issue_date', '>=', $between[0])->whereDate('issue_date', '<=', $between[1]);
        $billed = fn () => $invoices()->whereNotIn('status', ['draft', 'cancelled']);
        $owed = fn (string $status) => $this->matching($this->matching(Invoice::query(), $filters, $today), ['status' => $status], $today);
        $payments = fn (string $from, string $to) => InvoicePayment::query()
            ->whereHas('invoice', fn (Builder $q) => $this->matching($q, $filters, $today))
            ->whereDate('paid_on', '>=', $from)->whereDate('paid_on', '<=', $to);

        $counts = $invoices()->toBase()->selectRaw('status, count(*) as n')->groupBy('status')->pluck('n', 'status');
        $end = CarbonImmutable::parse($filters['to'])->startOfMonth();

        return [
            'currency' => $currency,
            'invoiced' => $sum($billed(), 'total'),
            'received' => $sum($payments(...$between), 'applied_amount'),
            'withheld' => $sum($payments(...$between), 'withheld_amount'),
            'outstanding' => $sum($owed('open'), 'balance'),
            'overdue' => $sum($owed('overdue'), 'balance'),
            'overdue_count' => $owed('overdue')->count(),
            'counts' => [
                ...collect(Invoice::STATUSES)->mapWithKeys(fn ($status) => [$status => (int) ($counts[$status] ?? 0)]),
                'overdue' => $this->matching($invoices(), ['status' => 'overdue'], $today)->count(),
            ],
            'months' => collect(range(self::MONTHS - 1, 0))->map(function (int $back) use ($end, $filters, $today, $sum, $payments) {
                $month = $end->subMonthsNoOverflow($back);
                [$from, $to] = [$month->toDateString(), $month->endOfMonth()->toDateString()];

                return [
                    'month' => $month->format('Y-m'),
                    'invoiced' => $sum($this->matching(Invoice::query(), $filters, $today)->whereNotIn('status', ['draft', 'cancelled'])->whereDate('issue_date', '>=', $from)->whereDate('issue_date', '<=', $to), 'total'),
                    'received' => $sum($payments($from, $to), 'applied_amount'),
                ];
            })->all(),
        ];
    }

    /** @param  array<string, mixed>  $filters */
    public function matching(Builder $query, array $filters, string $today): Builder
    {
        return $query
            ->when($filters['currency'] ?? null, fn (Builder $q, $value) => $q->where('currency', $value))
            ->when($filters['customer_id'] ?? null, fn (Builder $q, $value) => $q->where('customer_id', $value))
            ->when($filters['type'] ?? null, fn (Builder $q, $value) => $q->where('type', $value))
            ->when($filters['status'] ?? null, fn (Builder $q, $value) => match ($value) {
                'overdue' => $q->whereIn('status', Invoice::OPEN)->whereDate('due_date', '<', $today),
                'open' => $q->whereIn('status', Invoice::OPEN),
                default => $q->where('status', $value),
            });
    }
}
