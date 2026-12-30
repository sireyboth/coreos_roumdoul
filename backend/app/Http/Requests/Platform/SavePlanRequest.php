<?php

namespace App\Http\Requests\Platform;

use App\Services\Platform\Plans\Money;
use App\Services\Platform\Plans\PlanCatalog;
use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Validation\Rule;

class SavePlanRequest extends FormRequest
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
            'name' => ['required', 'string', 'max:255'],
            'code' => ['required', 'string', 'max:255', Rule::unique('plans', 'code')->ignore($this->route('plan'))],
            'description' => ['nullable', 'string', 'max:2000'],
            // Empty means unlimited.
            'max_employees' => ['nullable', 'integer', 'min:0', 'max:1000000'],
            'max_branches' => ['nullable', 'integer', 'min:0', 'max:100000'],
            'status' => ['required', Rule::in(PlanCatalog::STATUSES)],
            'modules' => ['present', 'array'],
            'modules.*' => ['string', 'distinct', 'exists:modules,code'],
            'prices' => ['present', 'array', 'max:2'],
            'prices.*.interval' => ['required', 'distinct', Rule::in(PlanCatalog::INTERVALS)],
            'prices.*.amount' => ['required', 'string', 'regex:'.Money::PATTERN],
            'prices.*.currency' => ['required', 'string', 'regex:/^[A-Z]{3}$/'],
        ];
    }
}
