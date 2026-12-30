<?php

namespace App\Http\Requests\Platform;

use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Validation\Rule;

class SaveModuleRequest extends FormRequest
{
    /** The route's platform_permission middleware already decided who gets here. */
    public function authorize(): bool
    {
        return true;
    }

    /** @return array<string, array<int, mixed>> */
    public function rules(): array
    {
        $creating = $this->route('module') === null;

        return [
            'name' => ['required', 'string', 'max:255'],
            // Only for a new module: the code of an existing one never changes.
            'code' => $creating ? ['required', 'string', 'max:100', 'regex:/^[a-z][a-z0-9_]*$/', Rule::unique('modules', 'code')] : ['prohibited'],
            'description' => ['nullable', 'string', 'max:1000'],
            'status' => ['required', Rule::in(['active', 'inactive'])],
        ];
    }
}
