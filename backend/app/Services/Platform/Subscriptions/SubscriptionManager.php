<?php

namespace App\Services\Platform\Subscriptions;

use App\Models\Company;
use App\Models\Plan;
use App\Models\Subscription;
use App\Services\Platform\Plans\PlanCatalog;
use App\Services\Platform\SearchTerm;
use Carbon\CarbonInterface;
use Illuminate\Contracts\Pagination\LengthAwarePaginator;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Support\Carbon;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\ValidationException;

/**
 * Which plan each company is on. A company's newest subscription is the current
 * one (Company::subscription); older rows are its history.
 *
 * The status is a record only: it does not by itself block a company or remove
 * its modules. That is decided by the company's own status and its plan.
 */
class SubscriptionManager
{
    public const STATUSES = ['trialing', 'active', 'past_due', 'cancelled'];

    private const PER_PAGE = 25;

    public function __construct(private readonly PlanCatalog $plans) {}

    /** Every company's current subscription. */
    public function paginate(?string $search, ?string $status): LengthAwarePaginator
    {
        $like = SearchTerm::like($search);

        return Subscription::query()
            ->whereIn('id', fn ($query) => $query->selectRaw('max(id)')->from('subscriptions')->groupBy('company_id'))
            ->whereHas('company', fn (Builder $company) => $like ? $this->matching($company, $like) : $company)
            ->when($status, fn (Builder $query) => $query->where('status', $status))
            ->with(['company', 'plan', 'planPrice'])
            ->latest('id')
            ->paginate(self::PER_PAGE)
            ->through(fn (Subscription $subscription) => $this->present($subscription, $subscription->company));
    }

    /** @return array<string, mixed> */
    public function forCompany(Company $company): array
    {
        $history = Subscription::query()
            ->where('company_id', $company->id)
            ->with(['plan', 'planPrice'])
            ->latest('id')
            ->get()
            ->map(fn (Subscription $subscription) => $this->present($subscription, $company));

        return [
            'company' => $this->identify($company),
            'current' => $history->first(),
            'history' => $history->slice(1)->values()->all(),
            // The choices for the form, so it needs no plans permission of its own.
            'plans' => $this->plans->all(),
        ];
    }

    /**
     * Changes the current subscription, or starts a new one when there is none
     * or the current one was cancelled (so the cancelled one stays as history).
     *
     * @param  array<string, mixed>  $data  validated by SaveSubscriptionRequest
     */
    public function save(Company $company, array $data): void
    {
        DB::transaction(function () use ($company, $data) {
            // Two people saving at once must not create two subscriptions.
            Company::query()->whereKey($company->id)->lockForUpdate()->first();

            $current = Subscription::query()->where('company_id', $company->id)->latest('id')->first();
            $isNew = ! $current || ($current->status === 'cancelled' && $data['status'] !== 'cancelled');
            $subscription = $isNew ? new Subscription(['company_id' => $company->id]) : $current;

            $this->checkPlan($subscription, $data);

            $subscription->fill([
                'plan_id' => $data['plan_id'],
                'plan_price_id' => $data['plan_price_id'] ?? null,
                'status' => $data['status'],
                'starts_at' => $this->moment($subscription->starts_at, $data['starts_on'] ?? null, $company, false),
                'ends_at' => $this->moment($subscription->ends_at, $data['ends_on'] ?? null, $company, true),
                'trial_ends_at' => $this->moment($subscription->trial_ends_at, $data['trial_ends_on'] ?? null, $company, true),
                'cancelled_at' => $data['status'] === 'cancelled' ? ($subscription->cancelled_at ?? now()) : null,
            ])->save();
        });
    }

    /** @param  array<string, mixed>  $data */
    private function checkPlan(Subscription $subscription, array $data): void
    {
        $plan = Plan::query()->findOrFail($data['plan_id']);

        // A company may stay on a retired plan, but can't be moved onto one.
        if ($plan->status !== 'active' && (int) $subscription->plan_id !== $plan->id) {
            throw ValidationException::withMessages(['plan_id' => [__('This plan is not offered any more.')]]);
        }

        $priceId = $data['plan_price_id'] ?? null;
        if ($priceId && ! $plan->prices()->whereKey($priceId)->exists()) {
            throw ValidationException::withMessages(['plan_price_id' => [__('That price belongs to another plan.')]]);
        }
    }

    /**
     * A date typed on screen, as a moment in the company's own time zone. An
     * unchanged date keeps the time already stored.
     */
    private function moment(?CarbonInterface $stored, ?string $date, Company $company, bool $endOfDay): ?CarbonInterface
    {
        if ($date === null) {
            return null;
        }

        if ($stored && $this->date($stored, $company) === $date) {
            return $stored;
        }

        $day = Carbon::parse($date, $company->timezone);

        return ($endOfDay ? $day->endOfDay() : $day->startOfDay())->setTimezone(config('app.timezone'));
    }

    private function date(?CarbonInterface $moment, Company $company): ?string
    {
        return $moment?->copy()->setTimezone($company->timezone)->format('Y-m-d');
    }

    /** @return array<string, mixed> */
    private function present(Subscription $subscription, Company $company): array
    {
        $price = $subscription->planPrice;

        return [
            'id' => $subscription->id,
            'company' => $this->identify($company),
            'plan_id' => $subscription->plan_id,
            'plan' => $subscription->plan?->name,
            'plan_price_id' => $subscription->plan_price_id,
            'interval' => $price?->interval,
            'status' => $subscription->status,
            'starts_on' => $this->date($subscription->starts_at, $company),
            'ends_on' => $this->date($subscription->ends_at, $company),
            'trial_ends_on' => $this->date($subscription->trial_ends_at, $company),
            'cancelled_on' => $this->date($subscription->cancelled_at, $company),
        ];
    }

    /** @return array{id: int, name: string, company_code: string|null} */
    private function identify(Company $company): array
    {
        return ['id' => $company->id, 'name' => $company->name, 'company_code' => $company->company_code];
    }

    /**
     * @template T of Builder<Company>
     *
     * @param  T  $query
     * @return T
     */
    private function matching(Builder $query, string $like): Builder
    {
        return $query->where(fn (Builder $inner) => $inner
            ->whereRaw("lower(name) like ? escape '\\'", [$like])
            ->orWhereRaw("lower(coalesce(company_code, '')) like ? escape '\\'", [$like]));
    }
}
