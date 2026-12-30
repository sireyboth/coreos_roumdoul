<?php

namespace App\Services\Platform\Dashboard;

use App\Models\Company;
use App\Models\PlatformAdmin;
use App\Models\PlatformInvoice;
use App\Models\Subscription;
use App\Services\Platform\AuditLogs\AuditTrail;
use App\Services\Platform\Billing\InvoiceBook;
use App\Services\Platform\Companies\CompanyDirectory;
use App\Services\Platform\Plans\Money;
use Carbon\CarbonImmutable;
use Illuminate\Database\Eloquent\Builder;

/**
 * The home page's figures and charts. Each section needs the permission of the
 * page it summarises, and is null without it. Months are our team's months.
 */
class Overview
{
    /** How many months the charts cover, this one included. */
    private const MONTHS = 12;

    private const TIMEZONE = 'Asia/Phnom_Penh';

    private const LARGEST = 5;

    private const RECENT = 6;

    public function __construct(private readonly InvoiceBook $invoices, private readonly AuditTrail $trail) {}

    /** @return array<string, array<array-key, mixed>|null> */
    public function for(PlatformAdmin $admin): array
    {
        $keys = $this->monthKeys();

        return [
            'companies' => $admin->hasPermission('companies.view') ? $this->companies($keys) : null,
            'subscriptions' => $admin->hasPermission('subscriptions.view') ? $this->subscriptions() : null,
            'billing' => $admin->hasPermission('billing.view') ? $this->billing($keys) : null,
            'activity' => $admin->hasPermission('audit_logs.view') ? $this->trail->recent(self::RECENT) : null,
        ];
    }

    /**
     * @param  array<int, string>  $keys
     * @return array<string, mixed>
     */
    private function companies(array $keys): array
    {
        $byStatus = Company::query()->toBase()->selectRaw('status, count(*) as total')->groupBy('status')->pluck('total', 'status');
        $start = $this->startOf($keys[0]);

        $new = array_fill_keys($keys, 0);
        foreach (Company::query()->where('created_at', '>=', $start)->pluck('created_at') as $createdAt) {
            $month = $this->monthOf($createdAt);
            if (isset($new[$month])) {
                $new[$month]++;
            }
        }

        $running = Company::query()->where('created_at', '<', $start)->count();
        $growth = [];
        foreach ($new as $month => $count) {
            $running += $count;
            $growth[] = ['month' => $month, 'new' => $count, 'total' => $running];
        }

        // The whole headcount, as the plan limit counts it (Company::employeeCount).
        $headcount = ['employees' => fn (Builder $query) => $query->withoutGlobalScope('branch_access')];
        $largest = Company::query()
            ->whereNotIn('status', ['suspended', 'cancelled'])
            ->with('subscription.plan')
            ->withCount($headcount)
            ->orderByDesc('employees_count')
            ->orderBy('name')
            ->limit(self::LARGEST)
            ->get();

        return [
            'total' => (int) $byStatus->sum(),
            'new_this_month' => $new[$keys[count($keys) - 1]],
            'by_status' => array_map(
                fn (string $status) => ['status' => $status, 'count' => (int) ($byStatus[$status] ?? 0)],
                CompanyDirectory::STATUSES,
            ),
            'growth' => $growth,
            'largest' => $largest->map(fn (Company $company) => [
                'id' => $company->id,
                'name' => $company->name,
                'plan' => $company->subscription?->plan?->name,
                'employees' => (int) $company->getAttribute('employees_count'),
                'max_employees' => $company->subscription?->plan?->getAttribute('max_employees'),
            ])->all(),
        ];
    }

    /**
     * Monthly recurring revenue: what running subscriptions are worth a month
     * at their plan's price, a yearly price counted as a twelfth. It is not
     * what was invoiced. Trials, ended subscriptions and closed companies are out.
     *
     * @return array<string, mixed>
     */
    private function subscriptions(): array
    {
        $current = Subscription::query()
            ->whereIn('id', fn ($query) => $query->selectRaw('max(id)')->from('subscriptions')->groupBy('company_id'))
            ->whereIn('status', ['active', 'past_due'])
            ->where(fn (Builder $query) => $query->whereNull('ends_at')->orWhere('ends_at', '>', now()))
            ->whereHas('company', fn (Builder $company) => $company->whereNotIn('status', ['suspended', 'cancelled']))
            ->with(['plan', 'planPrice'])
            ->get();

        $plans = [];
        foreach ($current as $subscription) {
            $price = $subscription->planPrice;
            $cents = (int) $price?->getAttribute('price_cents');
            $id = $subscription->plan_id;

            $plans[$id] ??= ['plan' => $subscription->plan?->name, 'companies' => 0, 'yearly_cents' => 0];
            $plans[$id]['companies']++;
            // Added up as cents a year, so twelfths are rounded once, not per company.
            $plans[$id]['yearly_cents'] += $price?->getAttribute('interval') === 'yearly' ? $cents : $cents * 12;
        }

        usort($plans, fn (array $a, array $b) => [$b['yearly_cents'], $b['companies']] <=> [$a['yearly_cents'], $a['companies']]);

        return [
            'mrr' => $this->perMonth(array_sum(array_column($plans, 'yearly_cents'))),
            'running' => $current->count(),
            'currency' => 'USD',
            'plans' => array_map(fn (array $plan) => [
                'plan' => $plan['plan'],
                'companies' => $plan['companies'],
                'mrr' => $this->perMonth($plan['yearly_cents']),
            ], $plans),
        ];
    }

    /**
     * @param  array<int, string>  $keys
     * @return array<string, mixed>
     */
    private function billing(array $keys): array
    {
        // Voided invoices were never owed.
        $issued = array_fill_keys($keys, 0);
        $rows = PlatformInvoice::query()->where('status', '!=', 'void')->where('created_at', '>=', $this->startOf($keys[0]))->get(['created_at', 'amount_cents']);
        foreach ($rows as $invoice) {
            $month = $this->monthOf($invoice->created_at);
            if (isset($issued[$month])) {
                $issued[$month] += $invoice->amount_cents;
            }
        }

        $collected = array_fill_keys($keys, 0);
        $rows = PlatformInvoice::query()->where('status', 'paid')->where('paid_on', '>=', $keys[0].'-01')->get(['paid_on', 'amount_cents']);
        foreach ($rows as $invoice) {
            $month = substr((string) $invoice->getAttribute('paid_on'), 0, 7);
            if (isset($collected[$month])) {
                $collected[$month] += $invoice->amount_cents;
            }
        }

        $last = count($keys) - 1;

        return $this->invoices->totals() + [
            'collected_this_month' => Money::fromCents($collected[$keys[$last]]),
            'collected_last_month' => Money::fromCents($collected[$keys[$last - 1]]),
            'months' => array_map(fn (string $month) => [
                'month' => $month,
                'issued' => Money::fromCents($issued[$month]),
                'collected' => Money::fromCents($collected[$month]),
            ], $keys),
            'aging' => $this->aging(),
        ];
    }

    /**
     * Unpaid invoices by how late they are.
     *
     * @return array<int, array{bucket: string, count: int, amount: string}>
     */
    private function aging(): array
    {
        $today = CarbonImmutable::parse(InvoiceBook::today());
        $buckets = array_fill_keys(['not_due', 'days_1_30', 'days_31_60', 'days_over_60'], ['count' => 0, 'cents' => 0]);

        foreach (PlatformInvoice::query()->where('status', 'open')->get(['due_on', 'amount_cents']) as $invoice) {
            $late = (int) CarbonImmutable::parse(substr($invoice->due_on, 0, 10))->diffInDays($today, false);
            $bucket = match (true) {
                $late <= 0 => 'not_due',
                $late <= 30 => 'days_1_30',
                $late <= 60 => 'days_31_60',
                default => 'days_over_60',
            };
            $buckets[$bucket]['count']++;
            $buckets[$bucket]['cents'] += $invoice->amount_cents;
        }

        $rows = [];
        foreach ($buckets as $bucket => $sum) {
            $rows[] = ['bucket' => $bucket, 'count' => $sum['count'], 'amount' => Money::fromCents($sum['cents'])];
        }

        return $rows;
    }

    /** @return array<int, string> "YYYY-MM", oldest first, this month last */
    private function monthKeys(): array
    {
        $first = CarbonImmutable::now(self::TIMEZONE)->startOfMonth();

        return array_map(fn (int $back) => $first->subMonths($back)->format('Y-m'), range(self::MONTHS - 1, 0));
    }

    private function startOf(string $month): CarbonImmutable
    {
        return CarbonImmutable::parse($month.'-01', self::TIMEZONE)->setTimezone(config('app.timezone'));
    }

    private function monthOf(\DateTimeInterface $moment): string
    {
        return CarbonImmutable::instance($moment)->setTimezone(self::TIMEZONE)->format('Y-m');
    }

    /** Cents a year as an amount a month, half a cent rounded up. */
    private function perMonth(int $yearlyCents): string
    {
        return Money::fromCents(intdiv($yearlyCents + 6, 12));
    }
}
