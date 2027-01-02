<?php

namespace App\Http\Requests\Finance;

use App\Models\Invoice;
use App\Models\InvoicePayment;
use App\Services\Finance\FinanceSettings;
use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Validation\Rule;

/** Money received for an invoice. The balance is checked in InvoicePaymentService, once the invoice is locked. */
class PaymentRequest extends FormRequest
{
    public function authorize(): bool
    {
        return true; // The routes check module and permission.
    }

    /** @return array<string, array<int, mixed>> */
    public function rules(): array
    {
        $today = app(FinanceSettings::class)->today($this->user());

        return [
            'paid_on' => ['required', 'date_format:Y-m-d', "before_or_equal:{$today}"],
            'method' => ['required', Rule::in(InvoicePayment::METHODS)],
            'currency' => ['required', Rule::in(Invoice::CURRENCIES)],
            'amount' => ['required', 'numeric', 'decimal:0,2', 'min:0', 'max:999999999999999'],
            'exchange_rate' => ['nullable', 'numeric', 'decimal:0,2', 'min:1000', 'max:20000'],
            'withheld_amount' => ['nullable', 'numeric', 'decimal:0,2', 'min:0', 'max:99999999999'],
            'reference' => ['nullable', 'string', 'max:100'],
            'received_by' => ['nullable', 'string', 'max:120'],
            'notes' => ['nullable', 'string', 'max:500'],
            'client_key' => ['nullable', 'string', 'max:64'],
        ];
    }
}
