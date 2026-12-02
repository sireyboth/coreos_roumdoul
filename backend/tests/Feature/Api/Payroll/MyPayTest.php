<?php

namespace Tests\Feature\Api\Payroll;

use App\Models\AttendanceDay;
use App\Models\Company;
use App\Models\CompanyPermission;
use App\Models\CompanyRole;
use App\Models\Employee;
use App\Models\Plan;
use App\Models\Subscription;
use App\Models\TaxExchangeRate;
use App\Models\User;
use App\Services\Company\CompanyProvisioner;
use Carbon\Carbon;
use Database\Seeders\ModuleSeeder;
use Database\Seeders\PermissionSeeder;
use Database\Seeders\PlanSeeder;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Tests\Concerns\CreatesCompanyUsers;
use Tests\TestCase;

/** Employees see their own salary and released payslips on their profile, without HR permissions. */
class MyPayTest extends TestCase
{
    use CreatesCompanyUsers, RefreshDatabase;

    private Company $company;

    private User $admin;

    private User $staff;

    private Employee $own;

    private Employee $colleague;

    protected function setUp(): void
    {
        parent::setUp();
        Carbon::setTestNow('2026-10-10 10:00:00');

        $this->seed(PermissionSeeder::class);
        $this->seed(ModuleSeeder::class);
        $this->seed(PlanSeeder::class);

        $this->company = app(CompanyProvisioner::class)->provision('Pay Co', 'Boss', 'boss@pay.test', 'password123');
        $this->company->update(['timezone' => 'Asia/Phnom_Penh', 'allow_self_approval' => true]);
        Subscription::query()->create([
            'company_id' => $this->company->id,
            'plan_id' => Plan::query()->where('code', 'growth')->firstOrFail()->id,
            'status' => 'active',
        ]);
        $this->admin = $this->company->users()->first();
        TaxExchangeRate::query()->create(['month' => '2026-08', 'rate' => 4100]);
        TaxExchangeRate::query()->create(['month' => '2026-09', 'rate' => 4100]);

        // A plain staff member: no salary or payroll permission.
        $this->staff = $this->createUserWithRole($this->company, 'employee');
        $this->own = Employee::query()->create(['company_id' => $this->company->id, 'name' => 'Dara', 'employee_code' => 'E1', 'user_id' => $this->staff->id]);
        $this->colleague = Employee::query()->create(['company_id' => $this->company->id, 'name' => 'Sok', 'employee_code' => 'E2']);

        foreach ([$this->own, $this->colleague] as $employee) {
            $this->actingAs($this->admin)->postJson("/api/employees/{$employee->id}/salaries", [
                'amount' => 400, 'currency' => 'USD', 'pay_type' => 'monthly', 'effective_from' => '2026-01-01', 'reason' => 'hired',
            ])->assertCreated();
        }
    }

    protected function tearDown(): void
    {
        Carbon::setTestNow();
        parent::tearDown();
    }

    private function payRun(string $month, ?string $status = null): array
    {
        $run = $this->actingAs($this->admin)->postJson('/api/payroll/runs', ['month' => $month])->assertCreated()->json();
        // Approving recalculates first, so payslip ids are taken from the run it returns.
        if ($status === 'approved' || $status === 'paid') {
            $run = $this->actingAs($this->admin)->postJson("/api/payroll/runs/{$run['id']}/approve")->assertOk()->json();
        }
        if ($status === 'paid') {
            $run = $this->actingAs($this->admin)->postJson("/api/payroll/runs/{$run['id']}/paid")->assertOk()->json();
        }

        return $run;
    }

    private function slipOf(array $run, Employee $employee): int
    {
        return collect($run['payslips'])->firstWhere('employee.id', $employee->id)['id'];
    }

    public function test_an_employee_sees_their_salary_and_only_released_payslips(): void
    {
        $august = $this->payRun('2026-08', 'paid');
        $this->payRun('2026-09');

        $pay = $this->actingAs($this->staff)->getJson('/api/v1/profile/pay')->assertOk()->json();

        $this->assertEquals(400, $pay['salary']['amount']);
        $this->assertSame('USD', $pay['salary']['currency']);
        $this->assertSame('2026-01-01', $pay['salary']['effective_from']);
        // September is still being prepared, so only August shows — and only their own payslip.
        $this->assertCount(1, $pay['payslips']);
        $this->assertSame($this->slipOf($august, $this->own), $pay['payslips'][0]['id']);
        $this->assertSame('paid', $pay['payslips'][0]['status']);
        $this->assertEquals(400, $pay['payslips'][0]['gross']);

        $slip = $this->actingAs($this->staff)->getJson("/api/profile/payslips/{$pay['payslips'][0]['id']}")->assertOk()->json();
        $this->assertSame('Dara', $slip['employee']['name']);
        $this->assertNotEmpty($slip['lines']);
        // The company's own cost is not shown to the employee.
        $this->assertArrayNotHasKey('employer_cost', $slip);

        // HR's views stay closed.
        $this->actingAs($this->staff)->getJson("/api/employees/{$this->own->id}/pay")->assertForbidden();
        $this->actingAs($this->staff)->getJson("/api/payroll/payslips/{$pay['payslips'][0]['id']}")->assertForbidden();
    }

    public function test_a_colleagues_or_unreleased_payslip_cannot_be_opened(): void
    {
        $august = $this->payRun('2026-08', 'approved');
        $september = $this->payRun('2026-09');

        $this->actingAs($this->staff)->getJson("/api/profile/payslips/{$this->slipOf($august, $this->colleague)}")->assertNotFound();
        $this->actingAs($this->staff)->getJson("/api/profile/payslips/{$this->slipOf($september, $this->own)}")->assertNotFound();
        $this->actingAs($this->staff)->getJson("/api/profile/payslips/{$this->slipOf($august, $this->own)}")->assertOk();
    }

    public function test_an_employee_sees_a_waived_deduction_with_the_company_message_but_never_hr_reasons(): void
    {
        AttendanceDay::query()->create([
            'company_id' => $this->company->id, 'employee_id' => $this->own->id, 'date' => '2026-09-01',
            'kind' => 'work', 'status' => 'absent', 'scan_count' => 0, 'is_closed' => true,
            'slots' => [], 'scans' => [], 'extra_scans' => [], 'exceptions' => [],
        ]);
        $run = $this->payRun('2026-09');
        $hrSlip = $this->actingAs($this->admin)->getJson("/api/payroll/payslips/{$this->slipOf($run, $this->own)}")->assertOk()->json();
        $absence = collect($hrSlip['lines'])->firstWhere('code', 'ABSENCE');
        $base = collect($hrSlip['lines'])->firstWhere('code', 'BASE');
        $this->assertGreaterThan(0, $absence['amount']);
        $lineUrl = fn (array $line) => "/api/payroll/runs/{$run['id']}/employees/{$this->own->id}/lines/{$line['pay_component_id']}";

        // The whole absence forgiven, with a message; and the salary line set by hand for an internal reason.
        $this->actingAs($this->admin)->putJson($lineUrl($absence), [
            'amount' => 0, 'reason' => 'Internal: owner decided', 'is_waiver' => true, 'employee_message' => 'Thank you for your hard work.',
        ])->assertOk();
        $this->actingAs($this->admin)->putJson($lineUrl($base), ['amount' => 390, 'reason' => 'Internal: salary dispute'])->assertOk();
        $run = $this->actingAs($this->admin)->postJson("/api/payroll/runs/{$run['id']}/approve")->assertOk()->json();

        $response = $this->actingAs($this->staff)->getJson("/api/v1/profile/payslips/{$this->slipOf($run, $this->own)}")->assertOk();
        $lines = collect($response->json('lines'));

        $waived = $lines->firstWhere('code', 'ABSENCE');
        $this->assertEquals(0, $waived['amount']);
        $this->assertSame($absence['explanation'], $waived['explanation']);
        $this->assertEquals($absence['amount'], $waived['waiver']['original_amount']);
        $this->assertEquals($absence['amount'], $waived['waiver']['waived_amount']);
        $this->assertSame('Thank you for your hard work.', $waived['waiver']['message']);
        $this->assertFalse($waived['adjusted']);
        // They see which day the deduction came from.
        $this->assertSame('2026-09-01', $waived['occurrences'][0]['date']);

        // Set by hand but not a waiver: the employee only learns it was adjusted.
        $adjusted = $lines->firstWhere('code', 'BASE');
        $this->assertEquals(390, $adjusted['amount']);
        $this->assertTrue($adjusted['adjusted']);
        $this->assertNull($adjusted['explanation']);
        $this->assertNull($adjusted['waiver']);

        // HR's internal notes and who set them never reach the employee.
        $this->assertStringNotContainsString('Internal:', $response->getContent());
        $this->assertArrayNotHasKey('details', $waived);
    }

    public function test_the_owner_decides_per_role_whether_staff_see_their_payslip_details(): void
    {
        AttendanceDay::query()->create([
            'company_id' => $this->company->id, 'employee_id' => $this->own->id, 'date' => '2026-09-01',
            'kind' => 'work', 'status' => 'absent', 'scan_count' => 0, 'is_closed' => true,
            'slots' => [], 'scans' => [], 'extra_scans' => [], 'exceptions' => [],
        ]);
        $slipId = $this->slipOf($this->payRun('2026-09', 'approved'), $this->own);
        $url = "/api/v1/profile/payslips/{$slipId}";

        // The default staff role sees the breakdown.
        $shown = $this->actingAs($this->staff)->getJson($url)->assertOk();
        $this->assertFalse($shown->json('details_hidden'));
        $this->assertNotNull($shown->json('inputs'));
        $absence = collect($shown->json('lines'))->firstWhere('code', 'ABSENCE');
        $this->assertNotNull($absence['explanation']);
        $this->assertSame('2026-09-01', $absence['occurrences'][0]['date']);

        // The owner takes it away from the role: lines and amounts only.
        $permission = CompanyPermission::query()->where('code', 'payslip_details.view')->firstOrFail();
        CompanyRole::query()->where('company_id', $this->company->id)->where('code', 'employee')->firstOrFail()->permissions()->detach($permission->id);

        $hidden = $this->actingAs($this->staff->fresh())->getJson($url)->assertOk();
        $this->assertTrue($hidden->json('details_hidden'));
        $this->assertNull($hidden->json('inputs'));
        $this->assertNull($hidden->json('daily_rate'));
        $absence = collect($hidden->json('lines'))->firstWhere('code', 'ABSENCE');
        $this->assertGreaterThan(0, $absence['amount']);
        $this->assertNull($absence['explanation']);
        $this->assertNull($absence['occurrences']);
        $this->assertEquals($shown->json('net'), $hidden->json('net'));
    }

    public function test_someone_without_an_employee_record_or_without_the_module_gets_no_pay(): void
    {
        $this->actingAs($this->admin)->getJson('/api/profile/pay')->assertNotFound()->assertJsonPath('code', 'no_employee_record');

        Subscription::query()->where('company_id', $this->company->id)->update([
            'plan_id' => Plan::query()->where('code', 'starter')->firstOrFail()->id,
        ]);
        $this->actingAs($this->staff->fresh())->getJson('/api/profile/pay')->assertForbidden()->assertJsonPath('code', 'module_not_enabled');
    }
}
