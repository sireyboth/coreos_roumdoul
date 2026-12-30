<?php

namespace Tests\Feature\Api\Platform;

use App\Models\PlatformAdmin;
use App\Models\TaxExchangeRate;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Tests\TestCase;

class ExchangeRateTest extends TestCase
{
    use RefreshDatabase;

    public function test_an_admin_adds_changes_and_removes_a_month(): void
    {
        $this->withToken(PlatformAdmin::factory()->create()->createToken('platform')->plainTextToken);

        $this->postJson('/api/platform/exchange-rates', ['month' => '2026-12', 'rate' => '4100.5'])
            ->assertCreated()
            ->assertJsonPath('data.0.rate', '4100.50');
        $id = TaxExchangeRate::query()->value('id');

        $this->postJson('/api/platform/exchange-rates', ['month' => '2026-12', 'rate' => 4000])->assertJsonValidationErrors('month');
        $this->postJson('/api/platform/exchange-rates', ['month' => '2026-13', 'rate' => 41])->assertJsonValidationErrors(['month', 'rate']);

        $this->putJson("/api/platform/exchange-rates/{$id}", ['month' => '2026-12', 'rate' => 4050])->assertOk()->assertJsonPath('data.0.rate', '4050.00');
        $this->deleteJson("/api/platform/exchange-rates/{$id}")->assertOk()->assertJsonCount(0, 'data');
    }

    public function test_it_needs_the_permission(): void
    {
        $this->withToken(PlatformAdmin::factory()->withoutRoles()->create()->createToken('platform')->plainTextToken);

        $this->getJson('/api/platform/exchange-rates')->assertForbidden();
        $this->postJson('/api/platform/exchange-rates', ['month' => '2026-12', 'rate' => 4000])->assertForbidden();
    }
}
