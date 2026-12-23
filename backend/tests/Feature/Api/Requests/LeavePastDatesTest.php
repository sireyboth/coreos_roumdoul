<?php

namespace Tests\Feature\Api\Requests;

use App\Models\Branch;
use App\Models\Company;
use App\Models\Employee;
use App\Models\EmployeeAssignment;
use App\Models\Holiday;
use App\Models\LeaveType;
use App\Models\Plan;
use App\Models\Subscription;
use App\Models\User;
use App\Models\WorkSchedule;
use App\Services\Company\CompanyProvisioner;
use Carbon\Carbon;
use Database\Seeders\ModuleSeeder;
use Database\Seeders\PermissionSeeder;
use Database\Seeders\PlanSeeder;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Http\UploadedFile;
use Illuminate\Support\Facades\Storage;
use Tests\Concerns\CreatesCompanyUsers;
use Tests\Concerns\CreatesWorkSchedules;
use Tests\TestCase;

/**
 * "Allow past dates" on a leave type: staff asking for themselves can't start
 * leave on a day that has already passed, unless the type allows it (sick leave,
 * reported afterwards). HR recording leave for someone is never held to it.
 *
 * "Today" is Monday 5 October 2026. Dara works Mon–Fri, hired 1 January 2024.
 */
class LeavePastDatesTest extends TestCase
{
    use CreatesCompanyUsers, CreatesWorkSchedules, RefreshDatabase;

    private Company $company;

    private User $admin;

    private Branch $branch;

    private WorkSchedule $schedule;

    private User $staff;

    private Employee $dara;

    protected function setUp(): void
    {
        parent::setUp();
        $this->seed(PermissionSeeder::class);
        $this->seed(ModuleSeeder::class);
        $this->seed(PlanSeeder::class);
        $this->travelTo(Carbon::parse('2026-10-05 10:00', 'Asia/Phnom_Penh'));

        $this->company = app(CompanyProvisioner::class)->provision('Past Co', 'Boss', 'boss@past.test', 'password123');
        Subscription::query()->create([
            'company_id' => $this->company->id,
            'plan_id' => Plan::query()->where('code', 'starter')->firstOrFail()->id,
            'status' => 'active',
        ]);
        Holiday::query()->withoutGlobalScopes()->where('company_id', $this->company->id)->delete();

        $this->admin = $this->company->users()->first();
        $this->branch = Branch::query()->create(['company_id' => $this->company->id, 'name' => 'Main']);
        $this->schedule = $this->makeWorkSchedule($this->company, [['in', '08:00'], ['out', '17:00']], weekdays: [1, 2, 3, 4, 5]);
        [$this->staff, $this->dara] = $this->person('Dara', 'employee');
    }

    // ───────────────────────────── helpers ─────────────────────────────

    /** @return array{0: User, 1: Employee} */
    private function person(string $name, string $role): array
    {
        $user = $this->createUserWithRole($this->company, $role, ['name' => $name]);
        $employee = Employee::query()->withoutGlobalScopes()->create([
            'company_id' => $this->company->id, 'display_name' => $name, 'user_id' => $user->id, 'hire_date' => '2024-01-01',
        ]);
        EmployeeAssignment::query()->withoutGlobalScopes()->create([
            'company_id' => $this->company->id, 'employee_id' => $employee->id, 'branch_id' => $this->branch->id, 'effective_from' => '2020-01-01',
        ]);
        $this->assignSchedule($employee, $this->schedule);

        return [$user, $employee];
    }

    private function type(string $code): LeaveType
    {
        return LeaveType::query()->withoutGlobalScopes()->where('company_id', $this->company->id)->where('code', $code)->firstOrFail();
    }

    private function as(User $user): static
    {
        $this->app['auth']->forgetGuards();

        return $this->actingAs($user);
    }

    /** Dara asking for herself. */
    private function ask(string $start, ?string $end = null, array $extra = [], string $code = 'annual')
    {
        return $this->as($this->staff)->postJson('/api/requests', [
            'leave_type_id' => $this->type($code)->id, 'start_date' => $start, 'end_date' => $end ?? $start, ...$extra,
        ]);
    }

    /** HR recording leave for Dara. */
    private function record(string $start, ?string $end = null, array $extra = [], string $code = 'annual')
    {
        return $this->as($this->admin)->postJson('/api/requests', [
            'employee_id' => $this->dara->id, 'leave_type_id' => $this->type($code)->id,
            'start_date' => $start, 'end_date' => $end ?? $start, ...$extra,
        ]);
    }

    // ───────────────────────────── the setting ─────────────────────────────

    public function test_new_companies_allow_past_dates_only_for_sick_leave(): void
    {
        $types = collect($this->as($this->staff)->getJson('/api/leave-types')->assertOk()->json())->keyBy('code');

        $this->assertTrue($types['sick']['allow_past_dates']);
        foreach (['annual', 'special', 'maternity', 'paternity', 'unpaid'] as $code) {
            $this->assertFalse($types[$code]['allow_past_dates'], $code);
        }
    }

    public function test_people_who_manage_the_policy_turn_it_on_and_off_and_other_companies_cannot(): void
    {
        $annual = $this->type('annual');

        $this->as($this->staff)->putJson("/api/leave-types/{$annual->id}", ['allow_past_dates' => true])->assertForbidden();
        $this->as($this->admin)->putJson("/api/leave-types/{$annual->id}", ['allow_past_dates' => 'often'])
            ->assertStatus(422)->assertJsonValidationErrors('allow_past_dates');

        $other = app(CompanyProvisioner::class)->provision('Other Co', 'Owner', 'owner@other.test', 'password123');
        $this->as($other->users()->first())->putJson("/api/leave-types/{$annual->id}", ['allow_past_dates' => true])->assertNotFound();
        $this->assertFalse($this->type('annual')->allow_past_dates);

        $this->as($this->admin)->putJson("/api/leave-types/{$annual->id}", ['allow_past_dates' => true])->assertOk()->assertJsonPath('allow_past_dates', true);
        // Changing another setting keeps it.
        $this->as($this->admin)->putJson("/api/leave-types/{$annual->id}", ['name' => 'Holiday leave'])->assertOk()->assertJsonPath('allow_past_dates', true);
        $this->ask('2026-10-01')->assertCreated();
    }

    // ───────────────────────────── staff asking for themselves ─────────────────────────────

    public function test_staff_cannot_start_leave_on_a_past_day_but_today_and_later_are_fine(): void
    {
        $this->ask('2026-10-02')->assertStatus(422)
            ->assertJsonValidationErrors(['start_date' => "You can't ask for leave on a past date. Pick today or a later day."]);
        // A range that began yesterday is refused too: it starts in the past.
        $this->ask('2026-10-02', '2026-10-07')->assertStatus(422)->assertJsonValidationErrors('start_date');

        // The check before sending says the same, so the app can show it straight away.
        $this->as($this->staff)->postJson('/api/requests/preview', [
            'leave_type_id' => $this->type('annual')->id, 'start_date' => '2026-10-02', 'end_date' => '2026-10-02',
        ])->assertOk()->assertJsonPath('problems.start_date', "You can't ask for leave on a past date. Pick today or a later day.");

        $this->ask('2026-10-05')->assertCreated();
        $this->ask('2026-10-06')->assertCreated();
    }

    public function test_sick_leave_can_still_be_reported_after_the_day(): void
    {
        Storage::fake('s3');

        $this->ask('2026-10-02', null, ['attachment' => UploadedFile::fake()->create('note.pdf', 10, 'application/pdf')], 'sick')->assertCreated();
    }

    // ───────────────────────────── HR recording leave ─────────────────────────────

    public function test_hr_can_record_leave_on_a_past_day_for_someone(): void
    {
        $this->record('2026-10-01')->assertCreated();
    }
}
