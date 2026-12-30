<?php

namespace Tests\Feature\Api\Platform;

use App\Models\AuditLog;
use App\Models\Company;
use App\Models\Plan;
use App\Models\PlatformAdmin;
use App\Models\PlatformInvoice;
use App\Models\PlatformPermission;
use App\Models\PlatformRole;
use App\Models\Subscription;
use Database\Seeders\DemoPlatformSeeder;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Carbon;
use RuntimeException;
use Tests\TestCase;

class DashboardOverviewTest extends TestCase
{
    use RefreshDatabase;

    private const URL = '/api/platform/dashboard/overview';

    private function signIn(?PlatformAdmin $admin = null): void
    {
        $this->withToken(($admin ?? PlatformAdmin::factory()->create())->createToken('platform')->plainTextToken);
    }

    private function company(string $name, string $status, string $createdAt): Company
    {
        $company = Company::query()->create(['name' => $name, 'slug' => $name, 'status' => $status]);
        $company->forceFill(['created_at' => Carbon::parse($createdAt)])->saveQuietly();

        return $company;
    }

    /** @param  array<string, mixed>  $facts */
    private function invoice(Company $company, int $cents, string $createdAt, string $dueOn, array $facts = []): void
    {
        $invoice = PlatformInvoice::query()->create($facts + ['company_id' => $company->id, 'amount_cents' => $cents, 'due_on' => $dueOn, 'status' => 'open']);
        $invoice->forceFill(['created_at' => Carbon::parse($createdAt)])->saveQuietly();
    }

    public function test_it_adds_up_companies_subscriptions_and_invoices(): void
    {
        $this->travelTo('2026-12-15 12:00:00');
        $this->signIn();

        // 18:00 UTC on 30 Nov is already 1 Dec in Phnom Penh.
        $a = $this->company('a', 'active', '2026-11-30 18:00:00');
        $b = $this->company('b', 'active', '2025-01-10');
        $c = $this->company('c', 'cancelled', '2026-10-10');

        $plan = Plan::query()->create(['name' => 'Growth', 'code' => 'growth', 'status' => 'active']);
        $monthly = $plan->prices()->create(['interval' => 'monthly', 'price_cents' => 4900, 'currency' => 'USD']);
        $yearly = $plan->prices()->create(['interval' => 'yearly', 'price_cents' => 49000, 'currency' => 'USD']);
        $subscribe = fn (Company $company, int $price, string $status) => Subscription::query()->create(['company_id' => $company->id, 'plan_id' => $plan->id, 'plan_price_id' => $price, 'status' => $status]);
        $subscribe($a, $yearly->id, 'cancelled'); // history: a newer one replaced it
        $subscribe($a, $monthly->id, 'past_due');
        $subscribe($b, $yearly->id, 'active');
        $subscribe($c, $monthly->id, 'active'); // the company is closed

        $this->invoice($a, 1050, '2026-12-01', '2026-12-15'); // due today: not late
        $this->invoice($a, 2000, '2026-11-01', '2026-11-15'); // 30 days late
        $this->invoice($a, 3000, '2026-10-01', '2026-11-14'); // 31 days late
        $this->invoice($b, 4000, '2026-11-02', '2026-11-16', ['status' => 'paid', 'paid_on' => '2026-12-02']);
        $this->invoice($b, 9900, '2026-12-02', '2026-12-16', ['status' => 'void']);

        $data = $this->getJson(self::URL)->assertOk()->json();

        $this->assertSame(3, $data['companies']['total']);
        $this->assertSame(1, $data['companies']['new_this_month']);
        $this->assertSame(['month' => '2026-01', 'new' => 0, 'total' => 1], $data['companies']['growth'][0]);
        $this->assertSame(['month' => '2026-12', 'new' => 1, 'total' => 3], $data['companies']['growth'][11]);
        $this->assertSame(['trial' => 0, 'active' => 2, 'suspended' => 0, 'cancelled' => 1], array_column($data['companies']['by_status'], 'count', 'status'));

        // 49.00 + 490.00 / 12 = 89.8333
        $this->assertSame('89.83', $data['subscriptions']['mrr']);
        $this->assertSame([['plan' => 'Growth', 'companies' => 2, 'mrr' => '89.83']], $data['subscriptions']['plans']);

        $this->assertSame(['60.50', '50.00'], [$data['billing']['open'], $data['billing']['overdue']]);
        $this->assertSame(['40.00', '0.00'], [$data['billing']['collected_this_month'], $data['billing']['collected_last_month']]);
        $this->assertSame(['month' => '2026-12', 'issued' => '10.50', 'collected' => '40.00'], $data['billing']['months'][11]);
        $this->assertSame(['month' => '2026-11', 'issued' => '60.00', 'collected' => '0.00'], $data['billing']['months'][10]);
        $this->assertSame(['not_due' => '10.50', 'days_1_30' => '20.00', 'days_31_60' => '30.00', 'days_over_60' => '0.00'], array_column($data['billing']['aging'], 'amount', 'bucket'));
    }

    public function test_it_needs_a_platform_sign_in(): void
    {
        $this->getJson(self::URL)->assertUnauthorized();
    }

    public function test_each_section_needs_its_own_permission(): void
    {
        $admin = PlatformAdmin::factory()->withoutRoles()->create();
        $this->signIn($admin);
        $this->getJson(self::URL)->assertOk()->assertExactJson(['companies' => null, 'subscriptions' => null, 'billing' => null, 'activity' => null]);

        $role = PlatformRole::query()->create(['name' => 'Billing', 'code' => 'billing-only']);
        $role->permissions()->attach(PlatformPermission::query()->firstOrCreate(['code' => 'billing.view'], ['name' => 'View billing']));
        $admin->roles()->attach($role);
        $this->app['auth']->forgetGuards();

        $data = $this->getJson(self::URL)->assertOk()->json();
        $this->assertNotNull($data['billing']);
        $this->assertNull($data['companies']);
        $this->assertNull($data['subscriptions']);
        $this->assertNull($data['activity']);
    }

    public function test_demo_data_fills_an_empty_database_once(): void
    {
        $this->travelTo('2026-12-30 09:00:00');
        $admin = PlatformAdmin::factory()->create();
        $this->seed(DemoPlatformSeeder::class);
        $this->travelTo('2026-12-30 09:00:00'); // the seeder puts the clock back to the real time

        $this->signIn($admin);
        $data = $this->getJson(self::URL)->assertOk()->json();
        $this->assertSame(25, $data['companies']['total']);
        $this->assertNotContains(0, array_column($data['billing']['aging'], 'count'));
        $this->assertSame(0, PlatformInvoice::query()->whereNotNull('created_by_platform_admin_id')->count());
        $this->assertSame(0, AuditLog::query()->where('created_at', '>', now())->count());

        $this->expectException(RuntimeException::class);
        $this->seed(DemoPlatformSeeder::class);
    }
}
