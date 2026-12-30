<?php

namespace App\Http\Requests\Platform;

use App\Services\Platform\Team\TeamMembers;
use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Validation\Rule;
use Illuminate\Validation\Rules\Password;

class SaveTeamMemberRequest extends FormRequest
{
    /** The route's permission middleware and GrantRules decide who may do what. */
    public function authorize(): bool
    {
        return true;
    }

    /** @return array<string, array<int, mixed>> */
    public function rules(): array
    {
        $member = $this->route('member');

        return [
            'name' => ['required', 'string', 'max:255'],
            'email' => ['required', 'email', 'max:255', Rule::unique('platform_admins', 'email')->ignore($member)],
            'status' => ['required', Rule::in(TeamMembers::STATUSES)],
            'role_ids' => ['present', 'array'],
            'role_ids.*' => ['integer', 'distinct', 'exists:platform_roles,id'],
            // Required for someone new; left empty it stays as it is.
            'password' => [$member ? 'nullable' : 'required', 'string', Password::min(12)],
            'current_password' => ['nullable', 'string'],
        ];
    }
}
