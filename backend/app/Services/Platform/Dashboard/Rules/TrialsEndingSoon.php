<?php

namespace App\Services\Platform\Dashboard\Rules;

use App\Models\Company;

class TrialsEndingSoon implements Rule
{
    use DescribesCompany;

    private const DAYS = 7;

    public function key(): string
    {
        return 'trials_ending';
    }

    public function permission(): string
    {
        return 'companies.view';
    }

    public function items(): array
    {
        return Company::query()
            ->where('status', 'trial')
            ->whereBetween('trial_ends_at', [now(), now()->addDays(self::DAYS)])
            ->orderBy('trial_ends_at')
            ->get()
            ->map(fn (Company $company) => $this->item($company, [
                'date' => $company->trial_ends_at?->copy()->setTimezone($company->timezone)->toDateString(),
            ]))
            ->all();
    }
}
