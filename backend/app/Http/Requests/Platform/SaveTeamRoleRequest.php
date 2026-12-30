<?php

namespace App\Http\Requests\Platform;

use App\Support\PlatformPermissions;
use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Validation\Rule;

class SaveTeamRoleRequest extends FormRequest
{
    /** The route's permission middleware and GrantRules decide who may do what. */
    public function authorize(): bool
    {
        return true;
    }

    /** @return array<string, array<int, mixed>> */
    public function rules(): array
    {
        return [
            'name' => ['required', 'string', 'max:255'],
            'description' => ['nullable', 'string', 'max:255'],
            'permissions' => ['present', 'array'],
            'permissions.*' => ['string', 'distinct', Rule::in(PlatformPermissions::all())],
        ];
    }
}
