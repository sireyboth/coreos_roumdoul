<?php

namespace App\Services\Finance;

use App\Models\Invoice;
use App\Models\User;
use Illuminate\Database\UniqueConstraintViolationException;
use Illuminate\Support\Arr;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\ValidationException;

/**
 * Brings in invoices a company sent before it used this system. Each keeps its
 * old number and is locked like any issued invoice; what was already paid
 * becomes an ordinary payment.
 */
class InvoiceImporter
{
    private const REASON = 'Imported from Excel';

    public function __construct(private InvoiceService $invoices, private InvoicePaymentService $payments) {}

    /**
     * All or nothing. Null when the company already has an invoice with this number.
     *
     * @param  array<string, mixed>  $data  validated by InvoiceImportRequest
     */
    public function import(User $user, array $data): ?Invoice
    {
        if ($this->exists($user, $data['number'])) {
            return null;
        }

        try {
            return DB::transaction(function () use ($user, $data) {
                $draft = $this->invoices->saveDraft($user, Arr::except($data, ['number', 'expected_total', 'paid_amount', 'paid_on', 'paid_method', 'client_key']));
                $this->checkTotal($draft, $data['expected_total'] ?? null);
                $invoice = $this->invoices->issue($user, $draft, $data['number'], self::REASON);

                if (Decimal::compare($data['paid_amount'] ?? 0, 0) > 0) {
                    $this->payments->record($user, $invoice, [
                        'paid_on' => $data['paid_on'],
                        'method' => $data['paid_method'],
                        'currency' => $invoice->currency,
                        'amount' => $data['paid_amount'],
                        'notes' => self::REASON,
                    ]);
                }

                return $invoice->refresh();
            });
        } catch (UniqueConstraintViolationException $e) {
            // The same number sent twice at the very same moment: the other one won.
            return $this->exists($user, $data['number']) ? null : throw $e;
        }
    }

    /** In every branch, also those this person can't see: a number is used once per company. */
    private function exists(User $user, string $number): bool
    {
        return Invoice::query()->withoutGlobalScopes()->where('company_id', $user->company_id)->where('number', $number)->exists();
    }

    private function checkTotal(Invoice $invoice, string|int|float|null $expected): void
    {
        if ($expected !== null && Decimal::compare(Decimal::money($expected, $invoice->currency), $invoice->total) !== 0) {
            throw ValidationException::withMessages(['expected_total' => [__('The products, discount and VAT come to :total, but the file says :expected.', [
                'total' => Decimal::format($invoice->total, $invoice->currency),
                'expected' => Decimal::format($expected, $invoice->currency),
            ])]]);
        }
    }
}
