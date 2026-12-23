<?php

namespace Tests\Feature\Api\Account;

use App\Models\Branch;
use App\Models\Department;
use App\Models\Employee;
use App\Services\Company\CompanyProvisioner;
use App\Services\Employees\EmployeeAssignmentService;
use Database\Seeders\PermissionSeeder;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Carbon;
use Tests\Concerns\CreatesCompanyUsers;
use Tests\TestCase;

/** The phone app's profile: your own work details, without any HR permission. */
class MyEmployeeTest extends TestCase
{
    use CreatesCompanyUsers, RefreshDatabase;

    private $company;

    private $staff;

    private Employee $own;

    private Employee $boss;

    protected function setUp(): void
    {
        parent::setUp();
        $this->seed(PermissionSeeder::class);
        Carbon::setTestNow('2026-12-23 10:00:00');

        $this->company = app(CompanyProvisioner::class)->provision('Profile Co', 'Owner', 'owner@profile.test', 'password123');
        $hq = Branch::query()->create(['company_id' => $this->company->id, 'name' => 'HQ']);
        $sales = Department::query()->create(['company_id' => $this->company->id, 'name' => 'Sales']);

        // A plain staff member: no employees.view permission.
        $this->staff = $this->createUserWithRole($this->company, 'employee');
        $this->boss = Employee::query()->create(['company_id' => $this->company->id, 'name' => 'Dara Kim']);
        $this->own = Employee::query()->create([
            'company_id' => $this->company->id, 'name' => 'Sokha Chan', 'user_id' => $this->staff->id,
            'employee_code' => 'SOV-0042', 'phone' => '012345678', 'hire_date' => '2024-03-02',
            'employment_status' => 'active', 'probation_end_date' => '2024-06-02',
            'base_salary' => 450,
        ]);
        app(EmployeeAssignmentService::class)->open($this->own, [
            'branch_id' => $hq->id, 'department_id' => $sales->id, 'job_title' => 'Sales Executive', 'manager_employee_id' => $this->boss->id,
        ]);
    }

    public function test_staff_see_their_own_work_details_without_hr_permission(): void
    {
        foreach (['/api/profile/employee', '/api/v1/profile/employee'] as $url) {
            $this->actingAs($this->staff)->getJson($url)
                ->assertOk()
                ->assertJsonPath('id', $this->own->id)
                ->assertJsonPath('employee_code', 'SOV-0042')
                ->assertJsonPath('job_title', 'Sales Executive')
                ->assertJsonPath('branch', 'HQ')
                ->assertJsonPath('department', 'Sales')
                ->assertJsonPath('manager.name', 'Dara Kim')
                ->assertJsonPath('hire_date', '2024-03-02')
                ->assertJsonPath('probation.state', 'passed')
                ->assertJsonPath('probation.end_date', '2024-06-02');
        }
    }

    public function test_salary_and_identity_documents_are_never_part_of_it(): void
    {
        $json = $this->actingAs($this->staff)->getJson('/api/profile/employee')->assertOk()->json();

        foreach (['base_salary', 'bank_account_number', 'national_id_number', 'passport_number', 'date_of_birth', 'address'] as $field) {
            $this->assertArrayNotHasKey($field, $json);
        }
    }

    public function test_someone_still_on_probation_is_shown_as_on_it(): void
    {
        $this->own->forceFill(['employment_status' => 'probation', 'probation_end_date' => '2027-01-31'])->save();

        $this->actingAs($this->staff)->getJson('/api/profile/employee')
            ->assertOk()
            ->assertJsonPath('probation.state', 'on')
            ->assertJsonPath('probation.end_date', '2027-01-31');
    }

    public function test_no_probation_end_date_means_none(): void
    {
        $this->own->forceFill(['probation_end_date' => null])->save();

        $this->actingAs($this->staff)->getJson('/api/profile/employee')->assertOk()->assertJsonPath('probation.state', 'none');
    }

    public function test_it_only_ever_reads_your_record_in_your_active_company(): void
    {
        // The same person's user linked to an employee in another company never shows up here.
        $other = app(CompanyProvisioner::class)->provision('Other Co', 'Other', 'other@profile.test', 'password123');
        Employee::query()->withoutGlobalScopes()->create(['company_id' => $other->id, 'name' => 'Not me', 'user_id' => $this->staff->id]);

        $this->actingAs($this->staff)->getJson('/api/profile/employee')->assertOk()->assertJsonPath('id', $this->own->id);
    }

    public function test_an_account_without_an_employee_record_gets_a_clear_error(): void
    {
        $owner = $this->company->users()->first();

        $this->actingAs($owner)->getJson('/api/profile/employee')
            ->assertNotFound()
            ->assertJsonPath('code', 'no_employee_record')
            ->assertJsonStructure(['message', 'code', 'request_id']);
    }

    public function test_signed_out_is_refused(): void
    {
        $this->getJson('/api/v1/profile/employee')->assertUnauthorized();
    }
}
