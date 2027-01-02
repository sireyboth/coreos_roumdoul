<?php

namespace App\Http\Requests\Finance;

use App\Models\InvoicePayment;
use App\Services\Finance\FinanceSettings;
use Illuminate\Validation\Rule;

/** An invoice sent before the company used this system: a normal invoice, plus its old number and what was paid. */
class InvoiceImportRequest extends InvoiceRequest
{
    /** @return array<string, array<int, mixed>> */
    public function rules(): array
    {
        $today = app(FinanceSettings::class)->today($this->user());

        return [
            ...parent::rules(),
            'number' => ['required', 'string', 'max:40'],
            'issue_date' => ['required', 'date_format:Y-m-d', "before_or_equal:{$today}"],
            // The total on the old invoice, to compare with the one worked out here.
            'expected_total' => ['nullable', 'numeric', 'decimal:0,2', 'min:0', 'max:99999999999'],
            // In the invoice's own currency.
            'paid_amount' => ['nullable', 'numeric', 'decimal:0,2', 'min:0', 'max:99999999999'],
            'paid_on' => ['nullable', Rule::requiredIf(fn () => $this->wasPaid()), 'date_format:Y-m-d', "before_or_equal:{$today}"],
            'paid_method' => ['nullable', Rule::requiredIf(fn () => $this->wasPaid()), Rule::in(InvoicePayment::METHODS)],
        ];
    }

    public function wasPaid(): bool
    {
        return is_numeric($this->input('paid_amount')) && $this->input('paid_amount') > 0;
    }
}
