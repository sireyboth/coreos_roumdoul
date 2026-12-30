<?php

namespace App\Services\Platform\Dashboard\Rules;

use App\Models\Company;

/**
 * Companies still "active" although their subscription has run out. Nothing
 * blocks these automatically, so somebody has to decide.
 */
class ExpiredButActive implements Rule
{
    use DescribesCompany;

    public function key(): string
    {
        return 'expired_active';
    }

    public function permission(): string
    {
        return 'companies.view';
    }

    public function items(): array
    {
        $items = [];
        $companies = Company::query()->where('status', 'active')->with('subscription')->orderBy('name')->get();

        foreach ($companies as $company) {
            $subscription = $company->subscription;
            $ended = match (true) {
                $subscription === null => null,
                $subscription->status === 'cancelled' => $subscription->cancelled_at ?? $subscription->ends_at,
                (bool) $subscription->ends_at?->isPast() => $subscription->ends_at,
                $subscription->status === 'trialing' && (bool) $subscription->trial_ends_at?->isPast() => $subscription->trial_ends_at,
                default => null,
            };

            if ($ended) {
                $items[] = $this->item($company, ['date' => $ended->copy()->setTimezone($company->timezone)->toDateString()]);
            }
        }

        return $items;
    }
}
