<?php

namespace App\Services\Finance;

use App\Models\Customer;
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
        $invoices = fn () => $this->dated($filters, $today);
        $owed = fn (string $status) => $this->owed($filters, $today, $status);
        $payments = fn (string $from, string $to) => $this->paid([...$filters, 'from' => $from, 'to' => $to], $today);

        $counts = $invoices()->toBase()->selectRaw('status, count(*) as n')->groupBy('status')->pluck('n', 'status');
        $end = CarbonImmutable::parse($filters['to'])->startOfMonth();

        return [
            'currency' => $currency,
            'invoiced' => $sum($this->billed($filters, $today), 'total'),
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
                    'invoiced' => $sum($this->billed([...$filters, 'from' => $from, 'to' => $to], $today), 'total'),
                    'received' => $sum($payments($from, $to), 'applied_amount'),
                ];
            })->all(),
        ];
    }

    /**
     * The overview's totals split up: VAT, each customer, each payment method, and how late the unpaid money is.
     *
     * @param  array<string, mixed>  $filters
     * @return array<string, mixed>
     */
    public function breakdown(array $filters, string $today): array
    {
        $currency = $filters['currency'];
        $money = fn (mixed $value) => Decimal::money($value ?? 0, $currency);
        $billed = $this->billed($filters, $today)->toBase()->selectRaw('customer_id, count(*) as n, sum(total) as total, sum(vat_amount) as vat')->groupBy('customer_id')->get()->keyBy('customer_id');
        $received = $this->paid($filters, $today)->join('invoices', 'invoices.id', '=', 'invoice_payments.invoice_id')->toBase()
            ->selectRaw('invoices.customer_id, sum(invoice_payments.applied_amount) as total')->groupBy('invoices.customer_id')->pluck('total', 'customer_id');
        $owed = $this->owed($filters, $today)->toBase()->selectRaw('customer_id, sum(balance) as total')->groupBy('customer_id')->pluck('total', 'customer_id');
        $ids = $billed->keys()->merge($received->keys())->merge($owed->keys())->unique();

        $aging = array_fill_keys(['current', 'days_30', 'days_60', 'days_90', 'older'], '0');
        foreach ($this->owed($filters, $today)->toBase()->selectRaw('due_date, sum(balance) as total')->groupBy('due_date')->get() as $row) {
            $late = $this->daysLate((string) $row->due_date, $today);
            $bucket = match (true) {
                $late === 0 => 'current',
                $late <= 30 => 'days_30',
                $late <= 60 => 'days_60',
                $late <= 90 => 'days_90',
                default => 'older',
            };
            $aging[$bucket] = Decimal::add($aging[$bucket], $row->total);
        }

        return [
            'vat' => $money($this->billed($filters, $today)->sum('vat_amount')),
            'aging' => array_map($money, $aging),
            'methods' => $this->paid($filters, $today)->toBase()->selectRaw('method, sum(applied_amount) as total')->groupBy('method')->orderBy('method')->get()
                ->map(fn (object $row) => ['method' => $row->method, 'received' => $money($row->total)])->all(),
            'by_customer' => Customer::query()->whereIn('id', $ids)->get(['id', 'name_en', 'name_km'])
                ->map(fn (Customer $customer) => [
                    ...$customer->only(['id', 'name_en', 'name_km']),
                    'invoices' => (int) ($billed[$customer->id]->n ?? 0),
                    'invoiced' => $money($billed[$customer->id]->total ?? 0),
                    'received' => $money($received[$customer->id] ?? 0),
                    'outstanding' => $money($owed[$customer->id] ?? 0),
                ])
                ->sort(fn (array $a, array $b) => Decimal::compare($b['invoiced'], $a['invoiced']) ?: Decimal::compare($b['outstanding'], $a['outstanding']) ?: $a['id'] <=> $b['id'])
                ->values()->all(),
        ];
    }

    /**
     * Every invoice issued in the dates. Cancelled ones are listed, but count in no total.
     *
     * @param  array<string, mixed>  $filters
     * @return array<int, array<string, mixed>>
     */
    public function invoices(array $filters, string $today): array
    {
        return $this->rows($this->dated($filters, $today)->where('status', '!=', 'draft')->orderBy('issue_date'), $today);
    }

    /**
     * Who still owes today, whatever dates are chosen: the longest overdue first.
     *
     * @param  array<string, mixed>  $filters
     * @return array<int, array<string, mixed>>
     */
    public function unpaid(array $filters, string $today): array
    {
        return $this->rows($this->owed($filters, $today)->orderBy('due_date'), $today);
    }

    /**
     * Money received in the dates. A reversed payment and its reversal are both here, so the list adds up.
     *
     * @param  array<string, mixed>  $filters
     * @return array<int, array<string, mixed>>
     */
    public function payments(array $filters, string $today): array
    {
        return $this->paid($filters, $today)->with(['invoice:id,number,customer_id', 'invoice.customer:id,name_en,name_km'])->orderBy('paid_on')->orderBy('id')->get()
            ->map(fn (InvoicePayment $payment) => [
                ...$payment->only(['id', 'method', 'reference', 'reverses_id', 'applied_amount', 'withheld_amount']),
                'paid_on' => $payment->paid_on->toDateString(),
                'number' => $payment->invoice->number,
                'customer' => $payment->invoice->customer->only(['name_en', 'name_km']),
            ])->all();
    }

    /**
     * @param  Builder<Invoice>  $query
     * @return array<int, array<string, mixed>>
     */
    private function rows(Builder $query, string $today): array
    {
        // Without the saved copy of each printed invoice, which is large.
        return $query->orderBy('id')->with('customer:id,name_en,name_km')
            ->get(['id', 'number', 'customer_id', 'type', 'status', 'currency', 'issue_date', 'due_date', 'vat_amount', 'total', 'amount_paid', 'amount_withheld', 'balance'])
            ->map(fn (Invoice $invoice) => [
                ...$invoice->only(['id', 'number', 'type', 'status', 'vat_amount', 'total', 'balance']),
                'issue_date' => $invoice->issue_date->toDateString(),
                'due_date' => $invoice->due_date->toDateString(),
                'is_overdue' => $invoice->isOverdue($today),
                'days_late' => $invoice->isOverdue($today) ? $this->daysLate($invoice->due_date->toDateString(), $today) : 0,
                'paid_before_cancelling' => $invoice->paidBeforeCancelling(),
                'customer' => $invoice->customer->only(['name_en', 'name_km']),
            ])->all();
    }

    private function daysLate(string $due, string $today): int
    {
        return max(0, (int) CarbonImmutable::parse(substr($due, 0, 10))->diffInDays(CarbonImmutable::parse($today)));
    }

    /**
     * @param  array<string, mixed>  $filters
     * @return Builder<Invoice>
     */
    private function dated(array $filters, string $today): Builder
    {
        return $this->matching(Invoice::query(), $filters, $today)->whereDate('issue_date', '>=', $filters['from'])->whereDate('issue_date', '<=', $filters['to']);
    }

    /**
     * @param  array<string, mixed>  $filters
     * @return Builder<Invoice>
     */
    private function billed(array $filters, string $today): Builder
    {
        return $this->dated($filters, $today)->whereNotIn('status', ['draft', 'cancelled']);
    }

    /**
     * @param  array<string, mixed>  $filters
     * @return Builder<Invoice>
     */
    private function owed(array $filters, string $today, string $status = 'open'): Builder
    {
        return $this->matching($this->matching(Invoice::query(), $filters, $today), ['status' => $status], $today);
    }

    /**
     * @param  array<string, mixed>  $filters
     * @return Builder<InvoicePayment>
     */
    private function paid(array $filters, string $today): Builder
    {
        return InvoicePayment::query()
            ->whereHas('invoice', fn (Builder $q) => $this->matching($q, $filters, $today))
            ->whereDate('paid_on', '>=', $filters['from'])->whereDate('paid_on', '<=', $filters['to']);
    }

    /**
     * @template TModel of \Illuminate\Database\Eloquent\Model
     *
     * @param  Builder<TModel>  $query
     * @param  array<string, mixed>  $filters
     * @return Builder<TModel>
     */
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
