<?php

namespace App\Services\Platform\Dashboard\Rules;

use App\Models\Company;

/** A company on trial may have no plan yet; an active one should have one. */
class ActiveWithoutPlan implements Rule
{
    use DescribesCompany;

    public function key(): string
    {
        return 'no_plan';
    }

    public function permission(): string
    {
        return 'companies.view';
    }

    public function items(): array
    {
        return Company::query()
            ->where('status', 'active')
            ->whereDoesntHave('subscription')
            ->orderBy('name')
            ->get()
            ->map(fn (Company $company) => $this->item($company))
            ->all();
    }
}
