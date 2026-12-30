<?php

namespace App\Http\Requests\Platform;

use App\Services\Platform\Plans\Money;
use Illuminate\Foundation\Http\FormRequest;

class IssueInvoiceRequest extends FormRequest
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
            'company_id' => ['required', 'integer', 'exists:companies,id'],
            // Text as typed, so no cent is lost to a float; more than zero.
            'amount' => ['required', 'regex:'.Money::PATTERN, 'numeric', 'gt:0'],
            'period_start' => ['nullable', 'date_format:Y-m-d'],
            'period_end' => ['nullable', 'date_format:Y-m-d', 'after_or_equal:period_start'],
            'due_on' => ['required', 'date_format:Y-m-d'],
            'note' => ['nullable', 'string', 'max:255'],
        ];
    }
}
