<?php

namespace Tests\Feature\Api\Platform;

use App\Models\AuditLog;
use App\Models\Company;
use App\Models\Plan;
use App\Models\PlatformAdmin;
use App\Models\PlatformPermission;
use App\Models\PlatformRole;
use App\Models\Subscription;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Tests\TestCase;

class SubscriptionTest extends TestCase
{
    use RefreshDatabase;

    private Company $company;

    private Plan $plan;

    protected function setUp(): void
    {
        parent::setUp();

        $this->company = Company::query()->create(['name' => 'Angkor Coffee', 'slug' => 'angkor', 'timezone' => 'Asia/Phnom_Penh']);
        $this->plan = Plan::factory()->create();
    }

    private function signIn(?PlatformAdmin $admin = null): void
    {
        $admin ??= PlatformAdmin::factory()->create();
        $this->withToken($admin->createToken('platform')->plainTextToken);
    }

    private function url(): string
    {
        return "/api/platform/subscriptions/companies/{$this->company->id}";
    }

    public function test_starting_changing_cancelling_and_restarting_a_subscription(): void
    {
        $this->signIn();
        $this->getJson($this->url())->assertOk()->assertJsonPath('current', null);

        $this->putJson($this->url(), ['plan_id' => $this->plan->id, 'status' => 'trialing', 'starts_on' => '2026-10-01'])
            ->assertOk()
            ->assertJsonPath('current.starts_on', '2026-10-01');
        // Midnight in Phnom Penh, stored in the app's time zone.
        $this->assertSame('2026-09-30 17:00', Subscription::query()->firstOrFail()->starts_at->utc()->format('Y-m-d H:i'));

        $this->putJson($this->url(), ['plan_id' => $this->plan->id, 'status' => 'cancelled', 'starts_on' => '2026-10-01'])
            ->assertOk()
            ->assertJsonCount(0, 'history');
        $this->assertNotNull(Subscription::query()->firstOrFail()->cancelled_at);

        // Subscribing again keeps the cancelled one as history.
        $this->putJson($this->url(), ['plan_id' => $this->plan->id, 'status' => 'active'])
            ->assertOk()
            ->assertJsonPath('current.status', 'active')
            ->assertJsonPath('history.0.status', 'cancelled');

        $this->getJson('/api/platform/subscriptions')->assertJsonPath('total', 1)->assertJsonPath('data.0.status', 'active');
        $this->getJson('/api/platform/subscriptions?status=cancelled')->assertJsonPath('total', 0);
        $this->assertTrue(AuditLog::query()->where('event', 'subscription.created')->where('company_id', $this->company->id)->exists());
    }

    public function test_the_price_and_plan_must_fit(): void
    {
        $other = Plan::factory()->create();
        $foreign = $other->prices()->create(['interval' => 'monthly', 'price_cents' => 100, 'currency' => 'USD']);
        $retired = Plan::factory()->create(['status' => 'inactive']);
        $this->signIn();

        $this->putJson($this->url(), ['plan_id' => $this->plan->id, 'plan_price_id' => $foreign->id, 'status' => 'active'])
            ->assertJsonValidationErrors('plan_price_id');
        $this->putJson($this->url(), ['plan_id' => $retired->id, 'status' => 'active'])
            ->assertJsonValidationErrors('plan_id');
        $this->putJson($this->url(), ['plan_id' => $this->plan->id, 'status' => 'active', 'starts_on' => '2026-10-02', 'ends_on' => '2026-10-01'])
            ->assertJsonValidationErrors('ends_on');
        $this->assertSame(0, Subscription::query()->count());
    }

    public function test_companies_can_be_found_and_viewing_does_not_allow_changing(): void
    {
        $role = PlatformRole::query()->create(['code' => 'viewer', 'name' => 'Viewer']);
        $role->permissions()->attach(PlatformPermission::query()->where('code', 'subscriptions.view')->value('id'));
        $admin = PlatformAdmin::factory()->withoutRoles()->create();
        $admin->roles()->attach($role);
        $this->signIn($admin);

        $this->getJson('/api/platform/subscriptions/companies?search=angkor')->assertOk()->assertJsonPath('0.name', 'Angkor Coffee');
        $this->putJson($this->url(), ['plan_id' => $this->plan->id, 'status' => 'active'])->assertForbidden();
    }
}
