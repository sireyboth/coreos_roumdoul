<?php

namespace App\Http\Requests\Platform;

use App\Services\Platform\Billing\InvoiceBook;
use Illuminate\Foundation\Http\FormRequest;

class PayInvoiceRequest extends FormRequest
{
    /** The route's platform_permission middleware already decided who gets here. */
    public function authorize(): bool
    {
        return true;
    }

    /** @return array<string, array<int, mixed>> */
    public function rules(): array
    {
        return [
            'paid_on' => ['required', 'date_format:Y-m-d', 'before_or_equal:'.InvoiceBook::today()],
            'payment_method' => ['nullable', 'string', 'max:50'],
        ];
    }
}
