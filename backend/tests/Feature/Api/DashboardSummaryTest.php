<?php

namespace Tests\Feature\Api;

use App\Models\AttendanceCorrection;
use App\Models\AttendanceEvent;
use App\Models\Branch;
use App\Models\CompanyPermission;
use App\Models\CompanyRole;
use App\Models\DayOff;
use App\Models\Employee;
use App\Models\EmployeeRequest;
use App\Models\EmployeeRequestDay;
use App\Models\LeaveType;
use App\Models\PayGroup;
use App\Models\PayRun;
use App\Models\Plan;
use App\Models\Subscription;
use App\Models\WorkSchedule;
use App\Services\Attendance\AttendanceRecorder;
use App\Services\Company\CompanyProvisioner;
use Carbon\Carbon;
use Database\Seeders\ModuleSeeder;
use Database\Seeders\PermissionSeeder;
use Database\Seeders\PlanSeeder;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Tests\Concerns\CreatesCompanyUsers;
use Tests\Concerns\CreatesWorkSchedules;
use Tests\TestCase;

class DashboardSummaryTest extends TestCase
{
    use CreatesCompanyUsers, CreatesWorkSchedules, RefreshDatabase;

    private $company;

    private $admin;

    private ?WorkSchedule $schedule = null;

    /** @var array<int, bool> employees already given the schedule */
    private array $assigned = [];

    protected function setUp(): void
    {
        parent::setUp();
        $this->seed(PermissionSeeder::class);
        $this->seed(ModuleSeeder::class);
        $this->seed(PlanSeeder::class);

        $this->company = app(CompanyProvisioner::class)->provision('Dash Co', 'Boss', 'boss@dash.test', 'password123');
        Subscription::query()->create([
            'company_id' => $this->company->id,
            'plan_id' => Plan::query()->where('code', 'growth')->firstOrFail()->id,
            'status' => 'active',
        ]);
        $this->admin = $this->company->users()->first();
        Branch::query()->create(['company_id' => $this->company->id, 'name' => 'HQ', 'latitude' => 1, 'longitude' => 1]);

        // 10:00 in Phnom Penh on 21 Sept 2026.
        $this->travelTo(Carbon::parse('2026-09-21 03:00:00', 'UTC'));
    }

    private function summary($as = null)
    {
        $this->app['auth']->forgetGuards();

        return $this->actingAs($as ?? $this->admin)->getJson('/api/dashboard/summary');
    }

    /**
     * A scan at 08:05 Phnom Penh time (01:05 UTC) against an 08:00 schedule with
     * a 10 min grace — or $late minutes past the grace — then the day as the
     * engine records it.
     */
    private function attend(Employee $employee, string $date, int $late = 0): void
    {
        $this->schedule ??= $this->makeWorkSchedule($this->company, attributes: ['late_grace_minutes' => 10]);
        if (! isset($this->assigned[$employee->id])) {
            $this->assignSchedule($employee, $this->schedule);
            $this->assigned[$employee->id] = true;
        }

        AttendanceEvent::query()->create([
            'company_id' => $this->company->id, 'employee_id' => $employee->id,
            'method' => 'qr', 'event_time' => Carbon::parse("{$date} 01:05:00", 'UTC')->addMinutes($late > 0 ? $late + 5 : 0),
        ]);

        app(AttendanceRecorder::class)->recalculate($employee, $date);
    }

    public function test_counts_are_exact_even_when_far_more_than_one_page_of_records_exist(): void
    {
        // 70 people checked in today (the old approach counted from the newest 50 rows), 12 of them late.
        foreach (range(1, 70) as $i) {
            $employee = Employee::query()->create(['company_id' => $this->company->id, 'name' => "E{$i}"]);
            $this->attend($employee, '2026-09-21', $i <= 12 ? 15 : 0);
            // ...and 40 of them also worked two days ago.
            if ($i <= 40) {
                $this->attend($employee, '2026-09-19');
            }
        }

        $attendance = $this->summary()->assertOk()->json('attendance');

        $this->assertSame(70, $attendance['checked_in_today']);
        $this->assertSame(12, $attendance['late_today']);

        $this->assertCount(7, $attendance['week']);
        $this->assertSame('2026-09-15', $attendance['week'][0]['date']);
        $this->assertSame('2026-09-21', $attendance['week'][6]['date']);
        $counts = collect($attendance['week'])->pluck('count', 'date');
        $this->assertSame(70, $counts['2026-09-21']);
        $this->assertSame(40, $counts['2026-09-19']);
        // Days with nothing are still listed, as zero.
        $this->assertSame(0, $counts['2026-09-20']);
    }

    public function test_it_reports_headcount_branches_and_pending_corrections_and_the_latest_six_check_ins(): void
    {
        foreach (range(1, 9) as $i) {
            $employee = Employee::query()->create(['company_id' => $this->company->id, 'name' => "Person {$i}"]);
            $this->attend($employee, '2026-09-21');
        }
        $employee = Employee::query()->first();
        AttendanceCorrection::query()->create([
            'company_id' => $this->company->id, 'employee_id' => $employee->id, 'requested_by' => $this->admin->id,
            'date' => '2026-09-10', 'reason' => 'forgot', 'status' => 'pending',
        ]);
        AttendanceCorrection::query()->create([
            'company_id' => $this->company->id, 'employee_id' => $employee->id, 'requested_by' => $this->admin->id,
            'date' => '2026-09-11', 'reason' => 'done', 'status' => 'approved',
        ]);

        $json = $this->summary()->assertOk()->json();

        $this->assertSame(9, $json['employees']);
        $this->assertSame(1, $json['branches']);
        $this->assertSame(1, $json['attendance']['pending_corrections']);
        $this->assertCount(6, $json['attendance']['recent']);
        $this->assertSame('Person 9', $json['attendance']['recent'][0]['employee']['name']);
        // Stored as 01:05 UTC; shown in the company's own time (Phnom Penh, UTC+7).
        $this->assertSame('08:05', $json['attendance']['recent'][0]['check_in']);
        $this->assertArrayHasKey('photo_url', $json['attendance']['recent'][0]['employee']);
    }

    public function test_it_stays_small_and_quick_however_much_data_there_is(): void
    {
        $queriesFor = function (int $people): array {
            foreach (range(1, $people) as $i) {
                $employee = Employee::query()->create(['company_id' => $this->company->id, 'name' => "E{$people}-{$i}"]);
                $this->attend($employee, '2026-09-21', $i % 3 === 0 ? 15 : 0);
            }

            // Warm up first: the first request also loads the signed-in user's company and plan once.
            $this->summary()->assertOk();
            \DB::flushQueryLog();
            \DB::enableQueryLog();
            $response = $this->summary()->assertOk();

            return [count(\DB::getQueryLog()), strlen($response->getContent()) / 1024];
        };

        [$fewQueries] = $queriesFor(10);
        [$manyQueries, $kb] = $queriesFor(50);

        // The point: six times the people costs not one query more (no query per person)...
        $this->assertSame($fewQueries, $manyQueries, 'the number of queries must not grow with the data');
        // ...and the whole owner dashboard stays within a fixed budget.
        $this->assertLessThanOrEqual(70, $manyQueries);
        $this->assertLessThan(8, $kb, 'the summary should be a few KB, not a list download');
    }

    public function test_only_people_with_dashboard_access_get_it(): void
    {
        $employee = $this->createUserWithRole($this->company, 'employee');

        $this->summary($employee)->assertForbidden();
    }

    public function test_a_role_with_dashboard_access_but_not_attendance_management_only_sees_their_own_attendance(): void
    {
        $mine = $this->createUserWithRole($this->company, 'employee');
        $me = Employee::query()->create(['company_id' => $this->company->id, 'name' => 'Me', 'user_id' => $mine->id]);
        $other = Employee::query()->create(['company_id' => $this->company->id, 'name' => 'Other']);
        $this->attend($me, '2026-09-21');
        $this->attend($other, '2026-09-21');

        // Give this ordinary employee the dashboard permission through a custom role.
        $role = CompanyRole::query()->create(['company_id' => $this->company->id, 'name' => 'Viewer', 'code' => 'viewer']);
        $role->permissions()->sync(CompanyPermission::query()->whereIn('code', ['dashboard.view', 'attendance.view'])->pluck('id'));
        $mine->membership->roles()->sync([$role->id]);

        $attendance = $this->summary($mine->fresh())->assertOk()->json('attendance');

        $this->assertSame(1, $attendance['checked_in_today']);
        $this->assertSame(['Me'], collect($attendance['recent'])->pluck('employee.name')->all());
        // No employees.view / branches.view, so those counts are withheld.
        $this->assertNull($this->summary($mine->fresh())->json('employees'));
    }

    public function test_attendance_details_are_left_out_when_the_module_is_off(): void
    {
        $bare = app(CompanyProvisioner::class)->provision('No Module Co', 'Boss', 'boss@nomodule.test', 'password123');

        $json = $this->summary($bare->users()->first())->assertOk()->json();

        $this->assertNull($json['attendance']);
        $this->assertArrayHasKey('today', $json);
    }

    public function test_the_list_endpoints_accept_a_bigger_page_but_never_an_unbounded_one(): void
    {
        foreach (range(1, 60) as $i) {
            $employee = Employee::query()->create(['company_id' => $this->company->id, 'name' => "E{$i}"]);
            $this->attend($employee, '2026-09-21');
        }

        $this->assertCount(50, $this->summaryList('/api/attendance')->json('data'));
        $this->assertCount(60, $this->summaryList('/api/attendance?per_page=1000')->json('data'));
        // A silly value is clamped rather than trusted.
        $this->assertSame(1000, $this->summaryList('/api/attendance?per_page=999999')->json('per_page'));
        $this->assertSame(500, $this->summaryList('/api/employees?per_page=999999')->json('per_page'));
        $this->assertSame(2000, $this->summaryList('/api/schedules?per_page=999999')->json('per_page'));
    }

    private function summaryList(string $path)
    {
        $this->app['auth']->forgetGuards();

        return $this->actingAs($this->admin)->getJson($path)->assertOk();
    }

    // ── The owner dashboard sections ──────────────────────────────────

    private function person(string $name, array $attributes = []): Employee
    {
        return Employee::query()->create(['company_id' => $this->company->id, 'name' => $name, ...$attributes]);
    }

    private function approvedLeave(Employee $employee, string $date): void
    {
        $type = LeaveType::query()->withoutGlobalScopes()->where('company_id', $this->company->id)->where('code', 'annual')->firstOrFail();
        $request = EmployeeRequest::query()->create([
            'company_id' => $this->company->id, 'employee_id' => $employee->id, 'type' => 'leave', 'leave_type_id' => $type->id,
            'start_date' => $date, 'end_date' => $date, 'day_part' => 'full', 'days' => 1, 'status' => 'approved',
        ]);
        EmployeeRequestDay::query()->create(['employee_request_id' => $request->id, 'employee_id' => $employee->id, 'date' => $date, 'portion' => 1, 'part' => 'full']);
    }

    public function test_today_board_sorts_the_team_by_what_their_schedule_expects(): void
    {
        // It is 10:00 on Monday 21 Sept. Everyone below works 08:00–17:00 unless said otherwise.
        $this->attend($this->person('On time'), '2026-09-21');
        $this->attend($this->person('Late'), '2026-09-21', 15);

        $this->schedule ??= $this->makeWorkSchedule($this->company, attributes: ['late_grace_minutes' => 10]);
        $this->assignSchedule($missing = $this->person('Missing'), $this->schedule);
        $this->assignSchedule($dayOff = $this->person('Day off'), $this->schedule);
        DayOff::query()->create(['company_id' => $this->company->id, 'employee_id' => $dayOff->id, 'date' => '2026-09-21']);
        $this->assignSchedule($onLeave = $this->person('On leave'), $this->schedule);
        $this->approvedLeave($onLeave, '2026-09-21');
        $this->assignSchedule($this->person('Afternoon'), $this->makeWorkSchedule($this->company, [['in', '13:00'], ['out', '17:00']]));
        $this->person('No schedule');
        $this->assignSchedule($this->person('Left', ['employment_status' => 'resigned']), $this->schedule);

        $json = $this->summary()->assertOk()->json();
        $board = $json['today_board'];

        $this->assertSame(4, $board['scheduled'], 'on time, late, missing, afternoon');
        $this->assertSame(2, $board['present']);
        $this->assertSame(1, $board['late']);
        $this->assertSame(1, $board['not_checked_in']);
        $this->assertSame(1, $board['not_started']);
        $this->assertSame(1, $board['on_leave']);
        $this->assertSame(1, $board['off']);
        $this->assertSame(1, $board['unscheduled']);

        $this->assertSame('Missing', $board['not_checked_in_list'][0]['employee']['name']);
        $this->assertSame('08:00', $board['not_checked_in_list'][0]['starts_at']);
        $this->assertSame('Late', $board['late_list'][0]['employee']['name']);
        $this->assertGreaterThan(0, $board['late_list'][0]['minutes']);

        $this->assertSame(1, $json['attention']['unscheduled']);
        $this->assertSame(1.0, (float) $json['month']['leave_days']);
    }

    public function test_month_compares_with_the_same_days_last_month_and_ranks_who_was_late_most(): void
    {
        $often = $this->person('Often late');
        $this->attend($often, '2026-09-01', 15);
        $this->attend($often, '2026-09-02', 20);
        $this->attend($often, '2026-09-21', 15);
        $this->attend($once = $this->person('Once late'), '2026-09-21', 15);
        $this->attend($this->person('Never late'), '2026-09-01');
        // Last month: one day by 21 Aug, one after it (left out of the comparison).
        $this->attend($once, '2026-08-03');
        $this->attend($once, '2026-08-25');

        $month = $this->summary()->assertOk()->json('month');

        $this->assertSame('2026-09-01', $month['from']);
        $this->assertCount(21, $month['days']);
        $this->assertSame(['date' => '2026-09-01', 'on_time' => 1, 'late' => 1, 'absent' => 0], $month['days'][0]);

        $this->assertSame(5, $month['totals']['present']);
        $this->assertSame(4, $month['totals']['late']);
        $this->assertEquals(20.0, $month['totals']['on_time_rate']);

        $this->assertSame('2026-08-21', $month['previous']['to']);
        $this->assertSame(1, $month['previous']['present']);
        $this->assertSame(0, $month['previous']['late']);

        $this->assertSame('Often late', $month['top_late'][0]['employee']['name']);
        $this->assertSame(3, $month['top_late'][0]['days']);
        $this->assertSame('Once late', $month['top_late'][1]['employee']['name']);
        $this->assertCount(2, $month['top_late']);
    }

    public function test_people_and_payroll_give_the_owner_the_team_and_the_wage_bill(): void
    {
        $this->person('Steady', ['hire_date' => '2024-01-10']);
        $this->person('New', ['hire_date' => '2026-09-05', 'employment_status' => 'probation', 'probation_end_date' => '2026-09-30']);
        $this->person('Later', ['employment_status' => 'probation', 'probation_end_date' => '2026-12-31']);
        $this->person('Gone', ['employment_status' => 'resigned', 'termination_date' => '2026-09-10']);
        $this->person('Gone long ago', ['employment_status' => 'resigned', 'termination_date' => '2025-01-10']);

        $group = PayGroup::query()->create(['company_id' => $this->company->id, 'name' => 'Monthly']);
        $run = fn (string $month, string $start, string $end, string $status, float $net) => PayRun::query()->create([
            'company_id' => $this->company->id, 'pay_group_id' => $group->id, 'month' => $month,
            'period_start' => $start, 'period_end' => $end, 'status' => $status,
            'totals' => ['USD' => ['employees' => 3, 'gross' => $net + 100, 'net' => $net, 'employer_cost' => $net + 150]],
        ]);
        $run('2026-08', '2026-08-01', '2026-08-31', 'paid', 900);
        $run('2026-09', '2026-09-01', '2026-09-30', 'calculated', 1080);

        $json = $this->summary()->assertOk()->json();

        $this->assertSame(3, $json['people']['active']);
        $this->assertSame(2, $json['people']['on_probation']);
        $this->assertSame(1, $json['people']['joined_this_month']);
        $this->assertSame(1, $json['people']['left_this_month']);

        $this->assertSame('2026-09', $json['payroll']['month']);
        $this->assertSame('Monthly', $json['payroll']['runs'][0]['group']);
        $this->assertSame('calculated', $json['payroll']['runs'][0]['status']);
        $this->assertEquals(1080, $json['payroll']['totals']['USD']['net']);
        $this->assertSame('2026-08', $json['payroll']['previous_month']);
        $this->assertEquals(900, $json['payroll']['previous_totals']['USD']['net']);
        $this->assertSame(1, $json['payroll']['awaiting_approval']);

        // Waiting on the owner: the pay run, and the probation that ends within two weeks (not the one in December).
        $this->assertSame(1, $json['attention']['payroll_to_approve']);
        $this->assertSame(1, $json['attention']['probation_ending']);
        // Birthdays aren't in this plan, so they're left out rather than shown as 0.
        $this->assertNull($json['attention']['birthdays']);
    }

    public function test_attention_counts_requests_waiting_for_a_decision(): void
    {
        $employee = $this->person('Asker');
        $type = LeaveType::query()->withoutGlobalScopes()->where('company_id', $this->company->id)->where('code', 'annual')->firstOrFail();
        foreach (['pending', 'pending', 'approved'] as $status) {
            EmployeeRequest::query()->create([
                'company_id' => $this->company->id, 'employee_id' => $employee->id, 'type' => 'leave', 'leave_type_id' => $type->id,
                'start_date' => '2026-09-25', 'end_date' => '2026-09-25', 'days' => 1, 'status' => $status,
            ]);
        }

        $this->assertSame(2, $this->summary()->assertOk()->json('attention.requests'));
    }

    public function test_the_owner_sections_are_left_out_for_someone_who_only_sees_their_own_attendance(): void
    {
        $user = $this->createUserWithRole($this->company, 'employee');
        $role = CompanyRole::query()->create(['company_id' => $this->company->id, 'name' => 'Dash viewer', 'code' => 'dash-viewer']);
        $role->permissions()->sync(CompanyPermission::query()->whereIn('code', ['dashboard.view', 'attendance.view'])->pluck('id'));
        $user->membership->roles()->sync([$role->id]);

        $json = $this->summary($user->fresh())->assertOk()->json();

        $this->assertNotNull($json['attendance']);
        $this->assertNull($json['today_board']);
        $this->assertNull($json['month']);
        $this->assertNull($json['people']);
        $this->assertNull($json['payroll']);
        $this->assertNull($json['attention']['corrections']);
        $this->assertNull($json['attention']['probation_ending']);
    }
}
