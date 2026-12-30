<?php

namespace App\Services\Platform\Dashboard\Rules;

use App\Models\Company;
use Illuminate\Database\Eloquent\Builder;

/** Companies that can't add another employee or branch: a reason to offer a bigger plan. */
class AtPlanLimit implements Rule
{
    use DescribesCompany;

    public function key(): string
    {
        return 'plan_limit';
    }

    public function permission(): string
    {
        return 'companies.view';
    }

    public function items(): array
    {
        $companies = Company::query()
            ->whereNotIn('status', ['suspended', 'cancelled'])
            ->whereHas('subscription')
            ->with('subscription.plan')
            // The whole headcount, as the limit itself counts it (Company::employeeCount).
            ->withCount(['branches', 'employees' => fn (Builder $query) => $query->withoutGlobalScope('branch_access')])
            ->orderBy('name')
            ->get();

        $items = [];

        foreach ($companies as $company) {
            $plan = $company->subscription?->plan;
            $checks = [
                'employees' => [(int) $company->getAttribute('employees_count'), $plan?->getAttribute('max_employees')],
                'branches' => [(int) $company->getAttribute('branches_count'), $plan?->getAttribute('max_branches')],
            ];

            foreach ($checks as $resource => [$used, $limit]) {
                if ($limit !== null && $used >= $limit) {
                    $items[] = $this->item($company, ['resource' => $resource, 'used' => $used, 'limit' => (int) $limit]);
                }
            }
        }

        return $items;
    }
}
