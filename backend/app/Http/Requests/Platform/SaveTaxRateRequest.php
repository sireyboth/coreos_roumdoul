<?php

namespace App\Http\Requests\Platform;

use App\Models\StatutoryRate;
use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Validation\Rule;

class SaveTaxRateRequest extends FormRequest
{
    /** The route's platform_permission middleware already decided who gets here. */
    public function authorize(): bool
    {
        return true;
    }

    /** @return array<string, array<int, mixed>> */
    public function rules(): array
    {
        $share = ['required', 'numeric', 'between:0,1'];
        $riel = ['required', 'numeric', 'min:0', 'max:1000000000'];
        $rules = [
            'kind' => ['required', Rule::in(StatutoryRate::KINDS)],
            'effective_from' => ['required', 'date_format:Y-m-d'],
            'note' => ['nullable', 'string', 'max:255'],
            'params' => ['required', 'array'],
        ];

        return $rules + ($this->input('kind') === 'nssf' ? [
            'params.wage_floor' => $riel,
            'params.wage_ceiling' => [...$riel, 'gte:params.wage_floor'],
            'params.employee' => ['present', 'array'],
            'params.employee.*' => $share,
            'params.employer' => ['present', 'array'],
            'params.employer.*' => $share,
        ] : [
            'params.brackets' => ['required', 'array', 'min:1', 'max:20'],
            'params.brackets.*.up_to' => ['nullable', 'numeric', 'min:1'],
            'params.brackets.*.rate' => $share,
            'params.dependent_allowance' => $riel,
            'params.non_resident_rate' => $share,
            'params.deduct_employee_nssf' => ['required', 'boolean'],
        ]);
    }
}
