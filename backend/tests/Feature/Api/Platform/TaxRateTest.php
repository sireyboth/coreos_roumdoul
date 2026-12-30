<?php

namespace Tests\Feature\Api\Platform;

use App\Models\PlatformAdmin;
use App\Models\StatutoryRate;
use App\Support\PayrollDefaults;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Tests\TestCase;

class TaxRateTest extends TestCase
{
    use RefreshDatabase;

    protected function setUp(): void
    {
        parent::setUp();
        $this->travelTo('2026-12-29 03:00:00');
    }

    private function signIn(?PlatformAdmin $admin = null): void
    {
        $admin ??= PlatformAdmin::factory()->create();
        $this->withToken($admin->createToken('platform')->plainTextToken);
    }

    /** @return array<string, mixed> the shipped default of one kind, from a new date */
    private function rate(string $kind, string $from): array
    {
        $default = collect(PayrollDefaults::statutoryRates())->firstWhere('kind', $kind);

        return ['kind' => $kind, 'effective_from' => $from, 'note' => 'New law', 'params' => $default['params']];
    }

    public function test_a_new_rate_takes_over_from_its_date_and_stays_editable_until_then(): void
    {
        $this->signIn();

        $this->postJson('/api/platform/tax-rates', $this->rate('tax_on_salary', '2027-01-01'))->assertCreated();
        $new = StatutoryRate::query()->whereDate('effective_from', '2027-01-01')->firstOrFail();

        // The same shape payroll already reads.
        $this->assertEquals(PayrollDefaults::statutoryRates()[0]['params'], $new->params);
        $this->assertNotSame($new->id, StatutoryRate::inForce('tax_on_salary', '2026-12-31')?->id);
        $this->assertSame($new->id, StatutoryRate::inForce('tax_on_salary', '2027-01-31')?->id);

        $change = $this->rate('tax_on_salary', '2027-02-01');
        $change['params']['dependent_allowance'] = 200000;
        $this->putJson("/api/platform/tax-rates/{$new->id}", $change)->assertOk();
        $this->assertSame(200000, $new->refresh()->params['dependent_allowance']);
    }

    public function test_a_rate_in_force_is_never_changed(): void
    {
        $this->signIn();
        $current = StatutoryRate::inForce('nssf', '2026-12-29');

        $this->getJson('/api/platform/tax-rates')->assertOk()->assertJsonFragment(['id' => $current->id, 'in_force' => true, 'editable' => false]);
        $this->putJson("/api/platform/tax-rates/{$current->id}", $this->rate('nssf', '2027-01-01'))
            ->assertJsonValidationErrors('effective_from');
    }

    public function test_rates_payroll_could_not_read_are_refused(): void
    {
        $this->signIn();

        $tax = $this->rate('tax_on_salary', '2027-01-01');
        $tax['params']['brackets'] = [['up_to' => null, 'rate' => 0.1], ['up_to' => 100, 'rate' => 0.2]];
        $this->postJson('/api/platform/tax-rates', $tax)->assertJsonValidationErrors('params.brackets');

        $nssf = $this->rate('nssf', '2027-01-01');
        $nssf['params']['wage_ceiling'] = 1;
        $nssf['params']['employee'] = ['pension' => 2];
        $this->postJson('/api/platform/tax-rates', $nssf)->assertJsonValidationErrors(['params.wage_ceiling', 'params.employee.pension']);

        $this->postJson('/api/platform/tax-rates', $this->rate('nssf', '2022-10-01'))->assertJsonValidationErrors('effective_from');
    }

    public function test_it_needs_the_permission(): void
    {
        $this->signIn(PlatformAdmin::factory()->withoutRoles()->create());

        $this->getJson('/api/platform/tax-rates')->assertForbidden();
        $this->postJson('/api/platform/tax-rates', $this->rate('nssf', '2027-01-01'))->assertForbidden();
    }
}
