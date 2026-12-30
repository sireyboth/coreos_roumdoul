<?php

namespace App\Services\Platform\Plans;

use App\Models\Module;
use App\Models\Plan;
use App\Models\PlanPrice;
use App\Services\AuditLogger;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\ValidationException;

/**
 * The plans companies can be put on. A change here reaches every company on the
 * plan at once: its modules and limits are read from the plan on each request.
 */
class PlanCatalog
{
    public const STATUSES = ['active', 'inactive'];

    public const INTERVALS = ['monthly', 'yearly'];

    /** @return array<int, array<string, mixed>> */
    public function all(): array
    {
        return Plan::query()->with(['modules', 'prices'])->orderBy('id')->get()
            ->map(fn (Plan $plan) => $this->present($plan))
            ->all();
    }

    /** @return array<int, array{code: string, name: string, status: string}> */
    public function modules(): array
    {
        return Module::query()->orderBy('id')->get()
            ->map(fn (Module $module) => ['code' => $module->code, 'name' => $module->name, 'status' => $module->status])
            ->all();
    }

    /** @return array<string, mixed> */
    public function present(Plan $plan): array
    {
        $plan->loadMissing(['modules', 'prices']);

        return [
            'id' => $plan->id,
            'name' => $plan->name,
            'code' => $plan->code,
            'description' => $plan->description,
            'max_employees' => $plan->max_employees,
            'max_branches' => $plan->max_branches,
            'status' => $plan->status,
            'modules' => $plan->modules->pluck('code')->values()->all(),
            'prices' => $plan->prices->sortBy('interval')->values()
                ->map(fn (PlanPrice $price) => [
                    'id' => $price->id,
                    'interval' => $price->interval,
                    'amount' => Money::fromCents($price->price_cents),
                    'currency' => $price->currency,
                ])->all(),
            'companies_count' => $this->companiesOn($plan),
        ];
    }

    /**
     * @param  array<string, mixed>  $data  validated by SavePlanRequest
     */
    public function save(Plan $plan, array $data): Plan
    {
        return DB::transaction(function () use ($plan, $data) {
            $before = $plan->exists ? $this->snapshot($plan) : [];

            $plan->fill([
                'name' => $data['name'],
                'code' => $data['code'],
                'description' => $data['description'] ?? null,
                'max_employees' => $data['max_employees'] ?? null,
                'max_branches' => $data['max_branches'] ?? null,
                'status' => $data['status'],
            ])->save();

            $plan->modules()->sync(Module::query()->whereIn('code', $data['modules'])->pluck('id'));
            $this->savePrices($plan, $data['prices']);

            $plan->unsetRelation('modules')->unsetRelation('prices');
            AuditLogger::record($before ? 'plan.updated' : 'plan.created', $plan, $this->snapshot($plan), beforeData: $before);

            return $plan;
        });
    }

    /**
     * Prices are updated in place, so subscriptions keep pointing at them.
     *
     * @param  array<int, array{interval: string, amount: string, currency: string}>  $prices
     */
    private function savePrices(Plan $plan, array $prices): void
    {
        $removed = $plan->prices()->whereNotIn('interval', array_column($prices, 'interval'))->get();

        foreach ($removed as $price) {
            if (DB::table('subscriptions')->where('plan_price_id', $price->id)->exists()) {
                throw ValidationException::withMessages([
                    'prices' => [__('A company is billed on the :interval price, so it can\'t be removed.', ['interval' => __($price->interval)])],
                ]);
            }
            $price->delete();
        }

        foreach ($prices as $price) {
            $plan->prices()->updateOrCreate(
                ['interval' => $price['interval']],
                ['price_cents' => Money::toCents($price['amount']), 'currency' => $price['currency']],
            );
        }
    }

    /** Companies whose current (latest) subscription is on this plan. */
    private function companiesOn(Plan $plan): int
    {
        return DB::table('subscriptions')
            ->join('companies', 'companies.id', '=', 'subscriptions.company_id')
            ->whereNull('companies.deleted_at')
            ->where('subscriptions.plan_id', $plan->id)
            ->whereIn('subscriptions.id', fn ($query) => $query->selectRaw('max(id)')->from('subscriptions')->groupBy('company_id'))
            ->count();
    }

    /** @return array<string, mixed>  what the audit log keeps */
    private function snapshot(Plan $plan): array
    {
        $shown = $this->present($plan);
        unset($shown['id'], $shown['companies_count']);

        return $shown;
    }
}
