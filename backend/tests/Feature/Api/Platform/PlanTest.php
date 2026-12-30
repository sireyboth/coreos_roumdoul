<?php

namespace Tests\Feature\Api\Platform;

use App\Models\AuditLog;
use App\Models\Company;
use App\Models\Module;
use App\Models\Plan;
use App\Models\PlatformAdmin;
use App\Models\PlatformPermission;
use App\Models\PlatformRole;
use App\Models\Subscription;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Tests\TestCase;

class PlanTest extends TestCase
{
    use RefreshDatabase;

    private function signIn(?PlatformAdmin $admin = null): void
    {
        $admin ??= PlatformAdmin::factory()->create();
        $this->withToken($admin->createToken('platform')->plainTextToken);
    }

    private function payload(array $changes = []): array
    {
        return $changes + [
            'name' => 'Growth',
            'code' => 'growth',
            'max_employees' => 200,
            'max_branches' => null,
            'status' => 'active',
            'modules' => ['payroll'],
            'prices' => [['interval' => 'monthly', 'amount' => '49.9', 'currency' => 'USD']],
        ];
    }

    public function test_an_admin_creates_and_edits_a_plan(): void
    {
        Module::query()->create(['code' => 'payroll', 'name' => 'Payroll', 'status' => 'active']);
        $this->signIn();

        $id = $this->postJson('/api/platform/plans', $this->payload())
            ->assertCreated()
            ->assertJsonPath('prices.0.amount', '49.90')
            ->assertJsonPath('modules', ['payroll'])
            ->json('id');
        $priceId = Plan::query()->findOrFail($id)->prices()->value('id');
        $this->assertDatabaseHas('plan_prices', ['id' => $priceId, 'price_cents' => 4990]);

        $this->putJson("/api/platform/plans/{$id}", $this->payload([
            'max_employees' => 300,
            'modules' => [],
            'prices' => [['interval' => 'monthly', 'amount' => '59', 'currency' => 'USD']],
        ]))->assertOk()->assertJsonPath('modules', [])->assertJsonPath('max_employees', 300);

        // Updated in place, so subscriptions keep pointing at it.
        $this->assertDatabaseHas('plan_prices', ['id' => $priceId, 'price_cents' => 5900]);
        $this->getJson('/api/platform/plans')->assertOk()->assertJsonCount(1, 'data')->assertJsonCount(1, 'modules');
        $this->assertSame(['plan.created', 'plan.updated'], AuditLog::query()->orderBy('id')->pluck('event')->all());
    }

    public function test_a_price_a_company_is_billed_on_cannot_be_removed(): void
    {
        $plan = Plan::factory()->create(['code' => 'growth']);
        $price = $plan->prices()->create(['interval' => 'monthly', 'price_cents' => 4900, 'currency' => 'USD']);
        $company = Company::query()->create(['name' => 'Angkor', 'slug' => 'angkor']);
        Subscription::query()->create(['company_id' => $company->id, 'plan_id' => $plan->id, 'plan_price_id' => $price->id, 'status' => 'active']);
        $this->signIn();

        $this->putJson("/api/platform/plans/{$plan->id}", $this->payload(['modules' => [], 'prices' => []]))
            ->assertUnprocessable()
            ->assertJsonValidationErrors('prices');
        $this->assertDatabaseHas('plan_prices', ['id' => $price->id]);
        $this->getJson('/api/platform/plans')->assertJsonPath('data.0.companies_count', 1);
    }

    public function test_bad_input_is_refused(): void
    {
        Plan::factory()->create(['code' => 'growth']);
        $this->signIn();

        $this->postJson('/api/platform/plans', $this->payload([
            'modules' => ['nope'],
            'prices' => [['interval' => 'monthly', 'amount' => '1.999', 'currency' => 'usd']],
        ]))->assertUnprocessable()->assertJsonValidationErrors(['code', 'modules.0', 'prices.0.amount', 'prices.0.currency']);
    }

    public function test_viewing_does_not_allow_changing(): void
    {
        $role = PlatformRole::query()->create(['code' => 'viewer', 'name' => 'Viewer']);
        $role->permissions()->attach(PlatformPermission::query()->where('code', 'plans.view')->value('id'));
        $admin = PlatformAdmin::factory()->withoutRoles()->create();
        $admin->roles()->attach($role);
        $this->signIn($admin);

        $this->getJson('/api/platform/plans')->assertOk();
        $this->postJson('/api/platform/plans', $this->payload(['modules' => []]))->assertForbidden();
        $this->getJson('/api/platform/subscriptions')->assertForbidden();
    }
}
