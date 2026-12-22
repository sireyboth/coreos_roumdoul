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
use Tests\Concerns\CreatesCompanyUsers;
use Tests\Concerns\CreatesWorkSchedules;
use Tests\TestCase;

/**
 * "Most days per month" on a leave type: staff asking for themselves are
 * held to it; HR recording leave for someone may go over it with a reason,
 * and the approver sees the warning. It only decides whether a request can
 * be sent — approved days are paid exactly as before.
 *
 * "Today" is Monday 5 October 2026. Dara works Mon–Fri, hired 1 January 2024,
 * and has 13.5 days of annual leave; annual leave is limited to 2 days a month.
 */
class LeaveMonthlyLimitTest extends TestCase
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

        $this->company = app(CompanyProvisioner::class)->provision('Limit Co', 'Boss', 'boss@limit.test', 'password123');
        Subscription::query()->create([
            'company_id' => $this->company->id,
            'plan_id' => Plan::query()->where('code', 'starter')->firstOrFail()->id,
            'status' => 'active',
        ]);
        // Every weekday is a work day here, so day counts stay simple.
        Holiday::query()->withoutGlobalScopes()->where('company_id', $this->company->id)->delete();

        $this->admin = $this->company->users()->first();
        $this->branch = Branch::query()->create(['company_id' => $this->company->id, 'name' => 'Main']);
        $this->schedule = $this->makeWorkSchedule($this->company, [['in', '08:00'], ['out', '17:00']], weekdays: [1, 2, 3, 4, 5]);
        [$this->staff, $this->dara] = $this->person('Dara', 'employee');

        $this->as($this->admin)->putJson("/api/leave-types/{$this->type('annual')->id}", ['max_days_per_month' => 2])->assertOk();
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
    private function record(string $start, ?string $end = null, array $extra = [])
    {
        return $this->as($this->admin)->postJson('/api/requests', [
            'employee_id' => $this->dara->id, 'leave_type_id' => $this->type('annual')->id,
            'start_date' => $start, 'end_date' => $end ?? $start, ...$extra,
        ]);
    }

    // ───────────────────────────── the setting ─────────────────────────────

    public function test_the_limit_is_set_and_cleared_on_the_leave_type_by_people_who_manage_the_policy(): void
    {
        $annual = $this->type('annual');
        $this->assertEquals(2, $annual->max_days_per_month);

        $this->as($this->staff)->putJson("/api/leave-types/{$annual->id}", ['max_days_per_month' => 5])->assertForbidden();
        $this->as($this->admin)->putJson("/api/leave-types/{$annual->id}", ['max_days_per_month' => 0])
            ->assertStatus(422)->assertJsonValidationErrors('max_days_per_month');
        $this->as($this->admin)->putJson("/api/leave-types/{$annual->id}", ['max_days_per_month' => 32])
            ->assertStatus(422)->assertJsonValidationErrors('max_days_per_month');

        // Changing another setting keeps it.
        $this->as($this->admin)->putJson("/api/leave-types/{$annual->id}", ['name' => 'Holiday leave'])->assertOk()->assertJsonPath('max_days_per_month', 2);

        // Cleared: no monthly limit, a third day goes through.
        $this->as($this->admin)->putJson("/api/leave-types/{$annual->id}", ['max_days_per_month' => null])->assertOk()->assertJsonPath('max_days_per_month', null);
        $this->ask('2026-10-12', '2026-10-14')->assertCreated()->assertJsonPath('days', 3);
    }

    public function test_new_types_start_without_a_monthly_limit_and_another_company_cannot_change_ours(): void
    {
        $this->assertNull($this->type('sick')->max_days_per_month);

        $other = app(CompanyProvisioner::class)->provision('Other Co', 'Owner', 'owner@other.test', 'password123');
        $this->as($other->users()->first())->putJson("/api/leave-types/{$this->type('annual')->id}", ['max_days_per_month' => 20])->assertNotFound();
        $this->assertEquals(2, $this->type('annual')->max_days_per_month);
    }

    // ───────────────────────────── staff asking for themselves ─────────────────────────────

    public function test_staff_are_held_to_the_limit_in_each_calendar_month(): void
    {
        $this->ask('2026-10-12')->assertCreated();
        $this->ask('2026-10-14')->assertCreated();

        $this->ask('2026-10-16')->assertStatus(422)
            ->assertJsonValidationErrors(['end_date' => 'Annual leave is at most 2 days a month — October 2026 would come to 3.']);

        // The form says so before sending.
        $this->as($this->staff)->postJson('/api/requests/preview', [
            'leave_type_id' => $this->type('annual')->id, 'start_date' => '2026-10-16', 'end_date' => '2026-10-16',
        ])->assertOk()->assertJsonPath('problems.end_date', 'Annual leave is at most 2 days a month — October 2026 would come to 3.');

        // November starts again.
        $this->ask('2026-11-02', '2026-11-03')->assertCreated();
    }

    public function test_half_days_count_as_half_and_one_request_is_counted_per_month_it_touches(): void
    {
        $this->ask('2026-10-12')->assertCreated();
        $this->ask('2026-10-13', null, ['day_part' => 'am'])->assertCreated();
        // Exactly 2 in October is still within the limit; half a day more is not.
        $this->ask('2026-10-14', null, ['day_part' => 'pm'])->assertCreated();
        $this->ask('2026-10-15', null, ['day_part' => 'am'])->assertStatus(422)
            ->assertJsonValidationErrors(['end_date' => 'Annual leave is at most 2 days a month — October 2026 would come to 2.5.']);

        // Thu 29 Oct – Tue 3 Nov: October is already full.
        $this->ask('2026-10-29', '2026-11-03')->assertStatus(422)->assertJsonValidationErrors('end_date');
        // November on its own is fine, up to its own 2 days.
        $this->ask('2026-11-02', '2026-11-03')->assertCreated();
        $this->ask('2026-11-04')->assertStatus(422)
            ->assertJsonValidationErrors(['end_date' => 'Annual leave is at most 2 days a month — November 2026 would come to 3.']);
    }

    public function test_waiting_leave_counts_but_rejected_and_cancelled_leave_does_not(): void
    {
        $waiting = $this->ask('2026-10-12')->assertCreated()->json('id');
        $rejected = $this->ask('2026-10-13')->assertCreated()->json('id');
        $this->ask('2026-10-14')->assertStatus(422);

        $this->as($this->admin)->postJson("/api/requests/{$rejected}/reject", ['notes' => 'Busy week'])->assertOk();
        $this->ask('2026-10-14')->assertCreated();
        $this->ask('2026-10-15')->assertStatus(422);

        $this->as($this->staff)->postJson("/api/requests/{$waiting}/cancel")->assertOk();
        $this->ask('2026-10-15')->assertCreated();
    }

    public function test_only_the_same_leave_type_and_the_same_person_count(): void
    {
        $this->ask('2026-10-12', '2026-10-13')->assertCreated();

        // Other types have their own rules: unpaid leave is not limited.
        $this->ask('2026-10-14', '2026-10-16', [], 'unpaid')->assertCreated();

        // A colleague's annual leave is theirs.
        [$sokUser] = $this->person('Sok', 'employee');
        $this->as($sokUser)->postJson('/api/requests', [
            'leave_type_id' => $this->type('annual')->id, 'start_date' => '2026-10-12', 'end_date' => '2026-10-13',
        ])->assertCreated();
    }

    public function test_someone_who_approves_others_is_still_held_to_it_for_their_own_leave(): void
    {
        [$managerUser] = $this->person('Mony', 'manager');
        $ask = fn (string $date) => $this->as($managerUser)->postJson('/api/requests', [
            'leave_type_id' => $this->type('annual')->id, 'start_date' => $date, 'end_date' => $date, 'reason' => 'Family',
        ]);

        $ask('2026-10-12')->assertCreated();
        $ask('2026-10-13')->assertCreated();
        $ask('2026-10-14')->assertStatus(422)->assertJsonValidationErrors('end_date');
    }

    // ───────────────────────────── HR going over it ─────────────────────────────

    public function test_hr_may_go_over_it_for_someone_with_a_reason_and_the_approver_sees_the_warning(): void
    {
        $this->ask('2026-10-12', '2026-10-13')->assertCreated();

        // Preview: a warning, and a reason is still missing.
        $this->as($this->admin)->postJson('/api/requests/preview', [
            'employee_id' => $this->dara->id, 'leave_type_id' => $this->type('annual')->id, 'start_date' => '2026-10-14', 'end_date' => '2026-10-14',
        ])->assertOk()
            ->assertJsonPath('over_monthly_limit', ['month' => '2026-10', 'limit' => 2, 'total' => 3])
            ->assertJsonPath('problems.reason', 'This goes over the 2 days a month allowed for Annual leave — give a reason to send it anyway.');

        $this->record('2026-10-14')->assertStatus(422)->assertJsonValidationErrors('reason');
        $this->record('2026-10-14', null, ['reason' => '   '])->assertStatus(422)->assertJsonValidationErrors('reason');

        $id = $this->record('2026-10-14', null, ['reason' => 'Mother in hospital'])
            ->assertCreated()
            ->assertJsonPath('status', 'pending')
            ->assertJsonPath('over_monthly_limit', ['month' => '2026-10', 'limit' => 2, 'total' => 3])
            ->json('id');

        // Dara reads the same request; within the limit there is no warning.
        $this->as($this->staff)->getJson("/api/requests/{$id}")->assertOk()->assertJsonPath('over_monthly_limit.total', 3);
        $within = $this->record('2026-11-02', null, [])->assertCreated()->assertJsonPath('over_monthly_limit', null)->json('id');
        $this->assertNotNull($within);

        // The yearly balance still holds: HR can't go past it with a reason.
        $this->record('2026-10-15', '2026-10-30', ['reason' => 'Long trip'])->assertStatus(422)->assertJsonValidationErrors('balance');
    }

    public function test_hr_can_record_it_over_the_limit_and_approve_at_once(): void
    {
        $this->ask('2026-10-12', '2026-10-13')->assertCreated();

        $this->record('2026-10-14', null, ['reason' => 'Funeral', 'approve' => true])
            ->assertCreated()->assertJsonPath('status', 'approved')->assertJsonPath('over_monthly_limit.month', '2026-10');
    }

    public function test_changing_a_request_to_a_limited_type_needs_notes_when_it_goes_over(): void
    {
        $this->ask('2026-10-12', '2026-10-13')->assertCreated();
        $id = $this->ask('2026-10-14', null, [], 'unpaid')->assertCreated()->json('id');

        $this->as($this->admin)->postJson("/api/requests/{$id}/change-type", ['leave_type_id' => $this->type('annual')->id])
            ->assertStatus(422)->assertJsonValidationErrors('reason');

        $this->as($this->admin)->postJson("/api/requests/{$id}/change-type", ['leave_type_id' => $this->type('annual')->id, 'notes' => 'Should be paid'])
            ->assertOk()
            ->assertJsonPath('leave_type.code', 'annual')
            ->assertJsonPath('over_monthly_limit.total', 3);

        // Back to unpaid: no longer over anything, the warning goes.
        $this->as($this->admin)->postJson("/api/requests/{$id}/change-type", ['leave_type_id' => $this->type('unpaid')->id])
            ->assertOk()->assertJsonPath('over_monthly_limit', null);
    }

    // ───────────────────────────── pay ─────────────────────────────

    public function test_leave_over_the_limit_is_paid_like_any_other_approved_leave(): void
    {
        foreach (['2026-10-12', '2026-10-13'] as $date) {
            $id = $this->ask($date)->assertCreated()->json('id');
            $this->as($this->admin)->postJson("/api/requests/{$id}/approve")->assertOk();
        }
        $id = $this->record('2026-10-14', null, ['reason' => 'Funeral'])->assertCreated()->json('id');
        $this->as($this->admin)->postJson("/api/requests/{$id}/approve")->assertOk();

        $row = collect($this->as($this->admin)->getJson('/api/attendance/summary?month=2026-10')->assertOk()->json('rows'))
            ->firstWhere('employee.id', $this->dara->id);
        $this->assertEquals(3, $row['leave_days']);
        $this->assertEquals(3, $row['paid_leave_days']);
        $this->assertEquals(0, $row['unpaid_leave_days']);

        // The approver can still make the extra day unpaid, as with any leave.
        $this->as($this->admin)->postJson("/api/requests/{$id}/paid-days", ['paid_dates' => [], 'notes' => 'Over the limit'])->assertOk();
        $row = collect($this->as($this->admin)->getJson('/api/attendance/summary?month=2026-10')->json('rows'))->firstWhere('employee.id', $this->dara->id);
        $this->assertEquals(2, $row['paid_leave_days']);
        $this->assertEquals(1, $row['unpaid_leave_days']);
    }
}
