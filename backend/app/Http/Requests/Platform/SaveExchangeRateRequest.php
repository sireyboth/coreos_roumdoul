<?php

namespace App\Http\Requests\Platform;

use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Validation\Rule;

class SaveExchangeRateRequest extends FormRequest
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
            'month' => ['required', 'regex:/^\d{4}-(0[1-9]|1[0-2])$/', Rule::unique('tax_exchange_rates', 'month')->ignore($this->route('rate'))],
            'rate' => ['required', 'numeric', 'decimal:0,2', 'between:1000,10000'],
        ];
    }
}
