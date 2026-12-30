<?php

namespace Tests\Feature\Api\Platform;

use App\Models\Branch;
use App\Models\Company;
use App\Models\Plan;
use App\Models\PlatformAdmin;
use App\Models\PlatformInvoice;
use App\Models\Subscription;
use App\Models\TaxExchangeRate;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Tests\TestCase;

class DashboardTest extends TestCase
{
    use RefreshDatabase;

    private function company(string $name, string $status, ?string $trialEnds = null): Company
    {
        return Company::query()->create(['name' => $name, 'slug' => $name, 'status' => $status, 'trial_ends_at' => $trialEnds]);
    }

    /** @return array<string, array<int, string|null>> finding => the company names in it */
    private function findings(): array
    {
        $data = $this->getJson('/api/platform/dashboard')->assertOk()->json('data');

        return collect($data)->mapWithKeys(fn (array $finding) => [$finding['key'] => array_map(fn ($item) => $item['company']['name'] ?? null, $finding['items'])])->all();
    }

    public function test_each_rule_finds_only_what_needs_attention(): void
    {
        $this->travelTo('2026-12-15 12:00:00');
        $this->withToken(PlatformAdmin::factory()->create()->createToken('platform')->plainTextToken);

        $this->company('soon', 'trial', '2026-12-18');
        $this->company('later', 'trial', '2027-01-30');
        $noPlan = $this->company('noplan', 'active');

        $plan = Plan::query()->create(['name' => 'Small', 'code' => 'small', 'status' => 'active', 'max_branches' => 1]);
        $expired = $this->company('expired', 'active');
        Subscription::query()->create(['company_id' => $expired->id, 'plan_id' => $plan->id, 'status' => 'active', 'ends_at' => '2026-12-01']);
        $full = $this->company('full', 'active');
        Subscription::query()->create(['company_id' => $full->id, 'plan_id' => $plan->id, 'status' => 'active']);
        Branch::query()->create(['company_id' => $full->id, 'name' => 'Main', 'code' => 'MAIN']);

        PlatformInvoice::query()->create(['company_id' => $noPlan->id, 'amount_cents' => 100, 'due_on' => '2026-12-01']);

        $this->assertSame([
            'trials_ending' => ['soon'],
            'expired_active' => ['expired'],
            'no_plan' => ['noplan'],
            'plan_limit' => ['full'],
            'overdue_invoices' => ['noplan'],
            'exchange_rate' => [null],
        ], $this->findings());

        TaxExchangeRate::query()->create(['month' => '2026-11', 'rate' => 4100]);
        $this->assertSame([], $this->findings()['exchange_rate']);
    }

    public function test_an_admin_only_gets_findings_they_could_open(): void
    {
        $this->withToken(PlatformAdmin::factory()->withoutRoles()->create()->createToken('platform')->plainTextToken);
        $this->company('noplan', 'active');

        $this->assertSame([], $this->findings());
    }
}
