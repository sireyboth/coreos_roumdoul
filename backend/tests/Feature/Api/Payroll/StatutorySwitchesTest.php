<?php

namespace Tests\Feature\Api\Payroll;

use App\Models\Company;
use App\Models\Employee;
use App\Models\PayrollPolicy;
use App\Models\Plan;
use App\Models\Subscription;
use App\Models\TaxExchangeRate;
use App\Models\User;
use App\Services\Company\CompanyProvisioner;
use App\Services\Payroll\PayrollSetup;
use Carbon\Carbon;
use Database\Seeders\ModuleSeeder;
use Database\Seeders\PermissionSeeder;
use Database\Seeders\PlanSeeder;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Tests\Concerns\CreatesCompanyUsers;
use Tests\TestCase;

/** A company can switch tax on salary and NSSF off for everyone; both are on until it does. */
class StatutorySwitchesTest extends TestCase
{
    use CreatesCompanyUsers, RefreshDatabase;

    private Company $company;

    private User $admin;

    private Employee $employee;

    protected function setUp(): void
    {
        parent::setUp();
        Carbon::setTestNow('2026-10-10 10:00:00');

        $this->seed(PermissionSeeder::class);
        $this->seed(ModuleSeeder::class);
        $this->seed(PlanSeeder::class);

        $this->company = $this->payrollCompany('Pay Co', 'boss@pay.test');
        $this->admin = $this->company->users()->first();

        // $1,000 a month: enough for both tax and NSSF.
        $this->employee = Employee::query()->create(['company_id' => $this->company->id, 'name' => 'Sokha', 'employee_code' => 'E1']);
        $this->actingAs($this->admin)->postJson("/api/employees/{$this->employee->id}/salaries", [
            'amount' => 1000, 'currency' => 'USD', 'pay_type' => 'monthly', 'effective_from' => '2026-01-01', 'reason' => 'hired',
        ])->assertCreated();
    }

    protected function tearDown(): void
    {
        Carbon::setTestNow();
        parent::tearDown();
    }

    private function payrollCompany(string $name, string $email): Company
    {
        $company = app(CompanyProvisioner::class)->provision($name, 'Boss', $email, 'password123');
        $company->update(['timezone' => 'Asia/Phnom_Penh', 'allow_self_approval' => true]);
        Subscription::query()->create([
            'company_id' => $company->id,
            'plan_id' => Plan::query()->where('code', 'growth')->firstOrFail()->id,
            'status' => 'active',
        ]);

        return $company;
    }

    private function officialRate(): void
    {
        TaxExchangeRate::query()->create(['month' => '2026-09', 'rate' => 4000]);
    }

    /** @param  array<string, mixed>  $policy */
    private function switches(array $policy): void
    {
        $this->actingAs($this->admin)->putJson('/api/payroll/policy', $policy)->assertOk()->assertJson($policy);
    }

    /** @return array<string, mixed> */
    private function septemberRun(): array
    {
        return $this->actingAs($this->admin)->postJson('/api/payroll/runs', ['month' => '2026-09'])->assertSuccessful()->json();
    }

    /** @return array<string, mixed> */
    private function slip(int $id): array
    {
        return $this->actingAs($this->admin)->getJson("/api/payroll/payslips/{$id}")->assertOk()->json();
    }

    public function test_both_are_on_by_default(): void
    {
        $this->officialRate();
        $this->actingAs($this->admin)->getJson('/api/payroll/settings')
            ->assertJsonPath('policy.calculate_tax', true)->assertJsonPath('policy.calculate_nssf', true);

        $run = $this->septemberRun();
        $slip = $this->slip($run['payslips'][0]['id']);

        $this->assertGreaterThan(0, $slip['tax']);
        $this->assertGreaterThan(0, $slip['nssf_employee']);
        $this->assertNull(collect($run['warnings'])->firstWhere('code', 'statutory_off'));
    }

    public function test_tax_off_keeps_nssf(): void
    {
        $this->officialRate();
        $this->switches(['calculate_tax' => false]);

        $run = $this->septemberRun();
        $slip = $this->slip($run['payslips'][0]['id']);

        $this->assertEquals(0, $slip['tax']);
        $this->assertGreaterThan(0, $slip['nssf_employee']);
        $this->assertEquals(1000 - $slip['nssf_employee'], $slip['net']);
        $this->assertSame([], $slip['warnings']);
        $this->assertFalse(collect($run['warnings'])->firstWhere('code', 'statutory_off')['blocking']);
    }

    public function test_nssf_off_keeps_tax_and_drops_the_company_share(): void
    {
        $this->officialRate();
        $this->switches(['calculate_nssf' => false]);

        $slip = $this->slip($this->septemberRun()['payslips'][0]['id']);

        $this->assertEquals(0, $slip['nssf_employee']);
        $this->assertGreaterThan(0, $slip['tax']);
        $this->assertEquals(1000, $slip['employer_cost']);
        $this->assertFalse(collect($slip['lines'])->contains(fn ($l) => str_starts_with((string) $l['code'], 'NSSF_')));
    }

    public function test_both_off_needs_no_exchange_rate_and_can_be_approved(): void
    {
        $this->switches(['calculate_tax' => false, 'calculate_nssf' => false]);

        $run = $this->septemberRun();
        $slip = $this->slip($run['payslips'][0]['id']);
        $this->assertEquals(1000, $slip['net']);
        $this->assertSame([], $slip['warnings']);

        // Approving recalculates once more, which writes the payslip anew.
        $approved = $this->actingAs($this->admin)->postJson("/api/payroll/runs/{$run['id']}/approve")
            ->assertOk()->assertJsonPath('status', 'approved')->json();

        // Switching back on later leaves the approved payslip alone.
        $this->switches(['calculate_tax' => true, 'calculate_nssf' => true]);
        $this->assertEquals(1000, $this->slip($approved['payslips'][0]['id'])['net']);
    }

    public function test_without_a_rate_only_people_with_nssf_due_are_blocked_when_tax_is_off(): void
    {
        $this->switches(['calculate_tax' => false]);

        $run = $this->septemberRun();
        $slip = $this->slip($run['payslips'][0]['id']);
        $this->assertTrue(collect($slip['warnings'])->firstWhere('code', 'no_exchange_rate')['blocking']);

        $this->actingAs($this->admin)->putJson("/api/employees/{$this->employee->id}/pay-profile", ['nssf_enrolled' => false])->assertOk();
        $run = $this->actingAs($this->admin)->postJson("/api/payroll/runs/{$run['id']}/calculate")->assertOk()->json();
        $this->assertSame([], $run['payslips'][0]['warnings']);
    }

    public function test_only_payroll_managers_change_them_and_only_for_their_own_company(): void
    {
        $other = $this->payrollCompany('Other Co', 'boss@other.test');
        app(PayrollSetup::class)->ensure($other);

        $staff = $this->createUserWithRole($this->company, 'employee');
        $this->actingAs($staff)->putJson('/api/payroll/policy', ['calculate_tax' => false])->assertForbidden();
        $this->actingAs($this->admin)->putJson('/api/payroll/policy', ['calculate_nssf' => 'maybe'])
            ->assertUnprocessable()->assertJsonValidationErrors('calculate_nssf');

        $this->switches(['calculate_tax' => false, 'calculate_nssf' => false]);

        $theirs = PayrollPolicy::query()->withoutGlobalScopes()->where('company_id', $other->id)->firstOrFail();
        $this->assertTrue($theirs->calculate_tax);
        $this->assertTrue($theirs->calculate_nssf);
    }
}
