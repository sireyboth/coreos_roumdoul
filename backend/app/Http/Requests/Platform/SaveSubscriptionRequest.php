<?php

namespace App\Http\Requests\Platform;

use App\Services\Platform\Subscriptions\SubscriptionManager;
use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Validation\Rule;

class SaveSubscriptionRequest extends FormRequest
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
            'plan_id' => ['required', 'integer', 'exists:plans,id'],
            'plan_price_id' => ['nullable', 'integer'],
            'status' => ['required', Rule::in(SubscriptionManager::STATUSES)],
            'starts_on' => ['nullable', 'date_format:Y-m-d'],
            'ends_on' => ['nullable', 'date_format:Y-m-d', ...($this->filled('starts_on') ? ['after_or_equal:starts_on'] : [])],
            'trial_ends_on' => ['nullable', 'date_format:Y-m-d'],
        ];
    }
}
