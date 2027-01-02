<?php

namespace App\Services\Finance;

use App\Models\Invoice;
use App\Models\InvoicePayment;
use App\Models\User;
use App\Services\AuditLogger;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\ValidationException;

/** Records money received and reverses mistakes. The invoice's paid, withheld and balance always come from the rows here. */
class InvoicePaymentService
{
    /**
     * Cash in the other currency rarely converts to the exact cent: notes start at
     * 100 riel. A difference smaller than that settles the invoice.
     */
    private const ROUNDING_RIEL = 100;

    public function __construct(private InvoiceService $invoices, private InvoiceCalculator $calculator, private FinanceSettings $settings) {}

    /** @param  array<string, mixed>  $data  validated by PaymentRequest */
    public function record(User $user, Invoice $invoice, array $data): InvoicePayment
    {
        return DB::transaction(function () use ($user, $invoice, $data) {
            $invoice = $this->invoices->lock($invoice);

            // Checked after the lock, so a double click waits for the first and finds it.
            if (! empty($data['client_key']) && $same = InvoicePayment::query()->where('client_key', $data['client_key'])->first()) {
                return $same;
            }
            if (! in_array($invoice->status, Invoice::OPEN, true)) {
                throw ValidationException::withMessages(['invoice' => [__('Payments can only be added to an issued invoice that is not fully paid.')]]);
            }

            $withheld = Decimal::money($data['withheld_amount'] ?? 0, $invoice->currency);
            $left = Decimal::money(Decimal::sub($invoice->balance, $withheld), $invoice->currency);
            $amount = Decimal::money($data['amount'], $data['currency']);
            $rate = $data['exchange_rate'] ?? $invoice->exchange_rate;
            $applied = $this->calculator->convert($amount, $data['currency'], $invoice->currency, $rate);

            if ($data['currency'] !== $invoice->currency && $this->closeEnough($applied, $left, $invoice->currency, $rate)) {
                $applied = $left;
            }
            if (Decimal::compare($applied, $left) > 0) {
                throw ValidationException::withMessages(['amount' => [__('That is more than the balance of :balance.', ['balance' => Decimal::format($invoice->balance, $invoice->currency)])]]);
            }
            if (Decimal::compare(Decimal::add($applied, $withheld), 0) <= 0) {
                throw ValidationException::withMessages(['amount' => [__('Enter an amount.')]]);
            }

            $payment = InvoicePayment::query()->create([
                'company_id' => $invoice->company_id,
                'invoice_id' => $invoice->id,
                'paid_on' => $data['paid_on'],
                'method' => $data['method'],
                'currency' => $data['currency'],
                'amount' => $amount,
                'exchange_rate' => $rate,
                'applied_amount' => $applied,
                'withheld_amount' => $withheld,
                'reference' => $data['reference'] ?? null,
                'received_by' => $data['received_by'] ?? $user->name,
                'notes' => $data['notes'] ?? null,
                'client_key' => $data['client_key'] ?? null,
                'created_by' => $user->id,
            ]);
            $this->settle($invoice);
            $this->log('invoice_payment.recorded', $payment, $invoice);

            return $payment;
        });
    }

    /** Undoes a payment with a second row below zero. The first stays as it was. */
    public function reverse(User $user, InvoicePayment $payment, string $reason): InvoicePayment
    {
        return DB::transaction(function () use ($user, $payment, $reason) {
            $invoice = $this->invoices->lock($payment->invoice);

            if ($payment->reverses_id || $payment->reversal()->exists()) {
                throw ValidationException::withMessages(['payment' => [__('This payment is already reversed.')]]);
            }

            $reversal = InvoicePayment::query()->create([
                ...$payment->only(['company_id', 'invoice_id', 'method', 'currency', 'exchange_rate', 'reference']),
                'reverses_id' => $payment->id,
                // Dated today, not on the original day: a month already reported doesn't change.
                'paid_on' => $this->settings->today($user),
                'amount' => Decimal::money(Decimal::mul($payment->amount, -1), $payment->currency),
                'applied_amount' => Decimal::money(Decimal::mul($payment->applied_amount, -1), $invoice->currency),
                'withheld_amount' => Decimal::money(Decimal::mul($payment->withheld_amount, -1), $invoice->currency),
                'received_by' => $user->name,
                'reason' => $reason,
                'created_by' => $user->id,
            ]);
            $this->settle($invoice);
            $this->log('invoice_payment.reversed', $payment, $invoice, $reason);

            return $reversal;
        });
    }

    /** Adds the rows up again rather than adjusting the old total, so the two can't drift apart. */
    private function settle(Invoice $invoice): void
    {
        $rows = InvoicePayment::query()->where('invoice_id', $invoice->id)->get(['applied_amount', 'withheld_amount']);
        $paid = Decimal::money(Decimal::add(...$rows->pluck('applied_amount')->all()), $invoice->currency);
        $withheld = Decimal::money(Decimal::add(...$rows->pluck('withheld_amount')->all()), $invoice->currency);
        $balance = Decimal::money(Decimal::sub(Decimal::sub($invoice->total, $paid), $withheld), $invoice->currency);

        // Money given back for a cancelled invoice doesn't make it owed again.
        if ($invoice->status === 'cancelled') {
            $invoice->update(['amount_paid' => $paid, 'amount_withheld' => $withheld]);

            return;
        }

        $invoice->update([
            'amount_paid' => $paid,
            'amount_withheld' => $withheld,
            'balance' => $balance,
            'status' => match (true) {
                Decimal::compare($balance, 0) <= 0 => 'paid',
                Decimal::compare($balance, $invoice->total) < 0 => 'partly_paid',
                default => 'issued',
            },
        ]);
    }

    private function closeEnough(string $applied, string $left, string $currency, string|int|float $rate): bool
    {
        $difference = ltrim(Decimal::sub($applied, $left), '-');
        $riel = $currency === 'KHR' ? $difference : Decimal::mul($difference, $rate);

        return Decimal::compare($left, 0) > 0 && Decimal::compare($riel, self::ROUNDING_RIEL) < 0;
    }

    private function log(string $event, InvoicePayment $payment, Invoice $invoice, ?string $reason = null): void
    {
        // Logged on the invoice, so the row carries its number and its branch.
        AuditLogger::record($event, $invoice, [
            'number' => $invoice->number,
            'paid_on' => $payment->paid_on->toDateString(),
            ...$payment->only(['method', 'currency', 'amount', 'applied_amount', 'withheld_amount', 'reference']),
            'balance' => $invoice->balance,
        ], reason: $reason);
    }
}
