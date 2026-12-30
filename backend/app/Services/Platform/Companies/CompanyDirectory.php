<?php

namespace App\Services\Platform\Companies;

use App\Models\Company;
use App\Services\Platform\SearchTerm;
use Illuminate\Contracts\Pagination\LengthAwarePaginator;
use Illuminate\Database\Eloquent\Builder;

/**
 * Reads across every company, which only Services/Platform may do. Returns
 * chosen fields only, so a new company column isn't exposed by accident.
 */
class CompanyDirectory
{
    public const STATUSES = ['trial', 'active', 'suspended', 'cancelled'];

    private const PER_PAGE = 25;

    public function paginate(?string $search, ?string $status): LengthAwarePaginator
    {
        $like = SearchTerm::like($search);

        return Company::query()
            ->when($like, fn (Builder $query) => $query->where(fn (Builder $inner) => $inner
                ->whereRaw("lower(name) like ? escape '\\'", [$like])
                ->orWhereRaw("lower(coalesce(company_code, '')) like ? escape '\\'", [$like])
                ->orWhereRaw("lower(coalesce(email, '')) like ? escape '\\'", [$like])))
            ->when($status, fn (Builder $query) => $query->where('status', $status))
            ->with('subscription.plan')
            ->withCount(['employees', 'branches'])
            ->latest('id')
            ->paginate(self::PER_PAGE)
            ->through(fn (Company $company) => $this->summary($company));
    }

    /**
     * A short list for choosing a company in a form or the header search.
     *
     * @return array<int, array{id: int, name: string, company_code: string|null}>
     */
    public function find(string $search): array
    {
        $like = SearchTerm::like($search);

        return Company::query()
            ->when($like, fn (Builder $query) => $query->where(fn (Builder $inner) => $inner
                ->whereRaw("lower(name) like ? escape '\\'", [$like])
                ->orWhereRaw("lower(coalesce(company_code, '')) like ? escape '\\'", [$like])))
            ->orderBy('name')
            ->limit(10)
            ->get()
            ->map(fn (Company $company) => ['id' => $company->id, 'name' => $company->name, 'company_code' => $company->company_code])
            ->all();
    }

    /** @return array<string, mixed> */
    public function detail(Company $company): array
    {
        $company->load('subscription.plan')->loadCount(['employees', 'branches']);
        $plan = $company->subscription?->plan;

        return $this->summary($company) + [
            'email' => $company->email,
            'phone' => $company->phone,
            'industry' => $company->industry,
            'timezone' => $company->timezone,
            'default_currency' => $company->default_currency,
            'subscription_status' => $company->subscription?->status,
            'max_employees' => $plan?->max_employees,
            'max_branches' => $plan?->max_branches,
            'modules' => $company->moduleAccess(),
        ];
    }

    /** @return array<string, mixed> */
    private function summary(Company $company): array
    {
        return [
            'id' => $company->id,
            'name' => $company->name,
            'company_code' => $company->company_code,
            'status' => $company->status,
            'trial_expired' => $company->isTrialExpired(),
            'trial_ends_at' => $company->trial_ends_at?->toIso8601String(),
            'plan' => $company->subscription?->plan?->name,
            'employees_count' => (int) $company->getAttribute('employees_count'),
            'branches_count' => (int) $company->getAttribute('branches_count'),
            'created_at' => $company->created_at?->toIso8601String(),
        ];
    }
}
