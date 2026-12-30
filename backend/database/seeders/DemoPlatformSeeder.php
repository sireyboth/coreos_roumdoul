<?php

namespace Database\Seeders;

use App\Models\Branch;
use App\Models\Company;
use App\Models\Employee;
use App\Models\Plan;
use App\Models\PlatformAdmin;
use App\Models\PlatformInvoice;
use App\Models\Subscription;
use App\Services\Platform\Billing\InvoiceBook;
use Carbon\CarbonImmutable;
use Closure;
use Illuminate\Database\Seeder;
use Illuminate\Support\Carbon;
use Illuminate\Support\Facades\DB;
use RuntimeException;

/**
 * Made-up companies, subscriptions and invoices, to see the admin app with data
 * in it. Never part of DatabaseSeeder; run it by name on an empty local database:
 *
 *   php artisan db:seed --class=DemoPlatformSeeder
 *
 * Every company has a DEMO- code and an example.com address. The past year is
 * played back in date order, so invoice numbers and audit logs read naturally.
 */
class DemoPlatformSeeder extends Seeder
{
    /**
     * name, industry, joined (months ago), status, plan, interval, employees, branches, unpaid invoices
     *
     * @var array<int, array{string, string, int, string, string|null, string, int, int, int}>
     */
    private const COMPANIES = [
        ['Mekong Lantern Hotel', 'Hospitality', 15, 'active', 'demo-business', 'monthly', 186, 6, 0],
        ['Golden Lotus Garment', 'Manufacturing', 14, 'active', 'demo-business', 'yearly', 412, 4, 0],
        ['Riverside Fresh Mart', 'Retail', 13, 'active', 'growth', 'monthly', 94, 7, 0],
        ['Sugar Palm Cafe', 'Food and drink', 12, 'active', 'growth', 'monthly', 58, 5, 0],
        ['Tonle Logistics', 'Logistics', 11, 'active', 'growth', 'monthly', 121, 3, 3],
        ['Blue Kingfisher Pharmacy', 'Healthcare', 10, 'active', 'growth', 'yearly', 47, 4, 0],
        ['Little Naga Learning Centre', 'Education', 10, 'cancelled', 'growth', 'monthly', 22, 1, 0],
        ['Rice Field Kitchen', 'Food and drink', 9, 'active', 'starter', 'monthly', 25, 1, 0],
        ['Phka Romduol Beauty', 'Beauty', 9, 'active', 'growth', 'monthly', 36, 2, 0],
        ['Stone Bridge Construction', 'Construction', 8, 'active', 'demo-business', 'monthly', 238, 5, 2],
        ['Monsoon Digital Studio', 'Technology', 7, 'active', 'growth', 'monthly', 31, 1, 0],
        ['Cardamom Trekking', 'Tourism', 7, 'suspended', 'growth', 'monthly', 18, 2, 2],
        ['Silk Thread Tailors', 'Retail', 6, 'active', 'starter', 'monthly', 12, 1, 0],
        ['Green Bamboo Farm Supply', 'Agriculture', 6, 'active', 'growth', 'monthly', 63, 4, 1],
        ['Harvest Moon Bakery', 'Food and drink', 5, 'active', 'growth', 'monthly', 44, 3, 0],
        ['Clear Water Dental', 'Healthcare', 4, 'active', 'growth', 'monthly', 19, 2, 0],
        ['Sunrise Motor Parts', 'Automotive', 4, 'active', 'growth', 'yearly', 72, 3, 0],
        ['Pepper Coast Resort', 'Hospitality', 3, 'active', 'demo-business', 'monthly', 143, 2, 0],
        ['Seven Steps Fitness', 'Sports', 3, 'active', 'starter', 'monthly', 9, 1, 0],
        ['White Heron Security', 'Services', 2, 'active', 'growth', 'monthly', 88, 1, 1],
        ['Orchid Lane Florist', 'Retail', 2, 'active', null, 'monthly', 7, 1, 0],
        ['Paper Boat Printing', 'Services', 1, 'active', 'growth', 'monthly', 27, 1, 0],
        ['Lucky Buffalo Noodles', 'Food and drink', 0, 'trial', 'growth', 'monthly', 16, 2, 0],
        ['Night Market Mobile', 'Retail', 0, 'trial', 'growth', 'monthly', 11, 1, 0],
        ['Coconut Row Laundry', 'Services', 0, 'trial', 'starter', 'monthly', 5, 1, 0],
    ];

    private CarbonImmutable $now;

    /** @var array<int, array{CarbonImmutable, Closure}> what happened, and when */
    private array $events = [];

    public function run(InvoiceBook $invoices): void
    {
        if (! app()->environment('local', 'testing')) {
            throw new RuntimeException('Demo data is for a local database only.');
        }
        if (Company::query()->withTrashed()->exists()) {
            throw new RuntimeException('This database already has companies. Demo data only goes into an empty one.');
        }

        // Invoices need an issuer; the link is removed again below, as this person issued nothing.
        $adminId = PlatformAdmin::query()->orderBy('id')->value('id')
            ?? throw new RuntimeException('Create a platform admin first: php artisan platform:make-admin');

        $this->now = CarbonImmutable::now();

        try {
            DB::transaction(function () use ($invoices, $adminId) {
                $this->plans();
                foreach (self::COMPANIES as $index => $row) {
                    $this->plan($index, $row, $invoices, (int) $adminId);
                }

                usort($this->events, fn (array $a, array $b) => $a[0] <=> $b[0]);
                foreach ($this->events as [$when, $happen]) {
                    Carbon::setTestNow($when);
                    CarbonImmutable::setTestNow($when);
                    $happen();
                }
            });
        } finally {
            Carbon::setTestNow();
            CarbonImmutable::setTestNow();
        }
    }

    private function plans(): void
    {
        if (! Plan::query()->whereIn('code', ['starter', 'growth'])->exists()) {
            $this->call([ModuleSeeder::class, PlanSeeder::class]);
        }

        $business = Plan::query()->firstOrCreate(['code' => 'demo-business'], [
            'name' => 'Business',
            'description' => 'Demo plan for larger companies.',
            'max_employees' => 500,
            'max_branches' => 30,
            'status' => 'active',
        ]);
        $business->prices()->firstOrCreate(['interval' => 'monthly'], ['price_cents' => 12900, 'currency' => 'USD']);
        $business->prices()->firstOrCreate(['interval' => 'yearly'], ['price_cents' => 129000, 'currency' => 'USD']);
        $business->modules()->sync(DB::table('modules')->whereIn('code', ['attendance', 'hr', 'payroll', 'id_cards', 'birthdays'])->pluck('id'));
    }

    /** @param  array{string, string, int, string, string|null, string, int, int, int}  $row */
    private function plan(int $index, array $row, InvoiceBook $invoices, int $adminId): void
    {
        [$name, $industry, $monthsAgo, $status, $planCode, $interval, $employees, $branches, $unpaid] = $row;

        $thisMonth = $this->now->startOfMonth();
        // Spread over the month; a trial started in the last few days.
        $joined = $status === 'trial'
            ? $this->now->subDays(9 + $index % 5)
            : $thisMonth->subMonths($monthsAgo)->addDays(($index * 7) % 26)->setTime(2 + $index % 7, ($index * 13) % 60);
        $trialEnds = $status === 'trial' ? $joined->addDays(14) : null;

        /** @var Company|null $company */
        $company = null;
        $price = $planCode ? Plan::query()->where('code', $planCode)->firstOrFail()->prices()->where('interval', $interval)->firstOrFail() : null;

        $this->at($joined, function () use (&$company, $name, $industry, $index, $status, $trialEnds, $employees, $branches, $price) {
            $company = $this->company($index, $name, $industry, $status, $trialEnds, $employees, $branches);
            if ($price) {
                Subscription::query()->create([
                    'company_id' => $company->id,
                    'plan_id' => $price->getAttribute('plan_id'),
                    'plan_price_id' => $price->getKey(),
                    'status' => $status === 'trial' ? 'trialing' : 'active',
                    'starts_at' => now(),
                    'trial_ends_at' => $trialEnds,
                    // One contract that ran out while the company stayed active.
                    'ends_at' => $name === 'Harvest Moon Bakery' ? $this->now->subDays(6) : null,
                ]);
            }
        });

        $cents = (int) $price?->getAttribute('price_cents');
        if ($cents > 0 && $status !== 'trial') {
            $issueDates = [];
            if ($interval === 'yearly') {
                for ($date = $joined->addDay(); $date < $this->now; $date = $date->addYear()) {
                    $issueDates[] = $date;
                }
            } else {
                // A closed company was billed until two months ago.
                $lastBilled = $status === 'cancelled' ? 2 : 0;
                for ($back = $monthsAgo - 1; $back >= $lastBilled; $back--) {
                    $issueDates[] = $thisMonth->subMonths($back)->setTime(2, $index);
                }
            }

            foreach ($issueDates as $position => $issuedAt) {
                $owed = count($issueDates) - $position <= $unpaid;
                $paidAt = $owed ? null : $issuedAt->addDays(3 + ($index * 5 + $position * 3) % 13)->setTime(4, $index);
                $this->bill($invoices, $adminId, $company, $cents, $issuedAt, $issuedAt->addDays(14), $paidAt);
            }

            // A few have next month's bill already; it isn't due yet.
            if ($status === 'active' && $interval === 'monthly' && $index % 4 === 0) {
                $this->bill($invoices, $adminId, $company, $cents, $this->now->subHours(30 + $index), $this->now->addDays(12), null);
            }
        }

        if ($unpaid > 1 && $status === 'active') {
            $this->at($this->now->subDays(8), function () use (&$company) {
                $company?->subscription()->first()?->update(['status' => 'past_due']);
            });
        }
        if (in_array($status, ['suspended', 'cancelled'], true)) {
            $this->at($this->now->subDays(20 + $index), function () use (&$company, $status) {
                $company?->update(['status' => $status]);
                if ($status === 'cancelled') {
                    $company?->subscription()->first()?->update(['status' => 'cancelled', 'cancelled_at' => now()]);
                }
            });
        }
    }

    /** One invoice, sent and (unless it is still owed) paid, through the real billing service. */
    private function bill(InvoiceBook $invoices, int $adminId, ?Company &$company, int $cents, CarbonImmutable $issuedAt, CarbonImmutable $due, ?CarbonImmutable $paidAt): void
    {
        /** @var PlatformInvoice|null $invoice */
        $invoice = null;

        $this->at($issuedAt, function () use (&$company, &$invoice, $invoices, $adminId, $cents, $due) {
            $invoices->issue([
                'company_id' => $company?->id,
                'amount' => sprintf('%d.%02d', intdiv($cents, 100), $cents % 100),
                'due_on' => $due->toDateString(),
                'note' => 'Demo data',
            ], $adminId);
            $invoice = PlatformInvoice::query()->latest('id')->firstOrFail();
            $invoice->update(['created_by_platform_admin_id' => null]);
        });

        if ($paidAt && $paidAt < $this->now) {
            $this->at($paidAt, function () use (&$invoice, $invoices, $paidAt) {
                if ($invoice) {
                    $invoices->markPaid($invoice, $paidAt->toDateString(), $invoice->id % 3 === 0 ? 'Cash' : 'Bank transfer');
                }
            });
        }
    }

    private function company(int $index, string $name, string $industry, string $status, ?CarbonImmutable $trialEnds, int $employees, int $branches): Company
    {
        $slug = 'demo-'.str($name)->slug();
        $company = Company::query()->create([
            'name' => $name,
            'slug' => $slug,
            'company_code' => sprintf('DEMO-%03d', $index + 1),
            'email' => $slug.'@example.com',
            'industry' => $industry,
            // Suspended and cancelled ones were active until later.
            'status' => $status === 'trial' ? 'trial' : 'active',
            'trial_ends_at' => $trialEnds,
        ]);

        // In bulk: an audit log for each of these would bury everything else.
        $stamps = ['company_id' => $company->id, 'created_at' => now(), 'updated_at' => now()];
        Branch::query()->insert(array_map(fn (int $n) => $stamps + ['name' => "Branch {$n}", 'branch_code' => "B{$n}"], range(1, $branches)));
        foreach (array_chunk(range(1, $employees), 100) as $numbers) {
            Employee::query()->insert(array_map(fn (int $n) => $stamps + [
                'employee_code' => sprintf('E%04d', $n),
                'display_name' => "Demo Employee {$n}",
                'employment_status' => 'active',
            ], $numbers));
        }

        return $company;
    }

    private function at(CarbonImmutable $when, Closure $happen): void
    {
        $this->events[] = [$when, $happen];
    }
}
