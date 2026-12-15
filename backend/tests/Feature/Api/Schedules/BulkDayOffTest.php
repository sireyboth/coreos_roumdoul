<?php

namespace Tests\Feature\Api\Schedules;

use App\Models\AttendanceDay;
use App\Models\AttendancePeriod;
use App\Models\AuditLog;
use App\Models\DayOff;
use App\Models\Employee;
use App\Models\Holiday;
use App\Models\Schedule;
use App\Models\WorkSchedule;
use App\Services\Attendance\AttendanceRecorder;
use App\Services\Company\CompanyProvisioner;
use Database\Seeders\PermissionSeeder;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Tests\Concerns\CreatesCompanyUsers;
use Tests\Concerns\CreatesWorkSchedules;
use Tests\TestCase;

class BulkDayOffTest extends TestCase
{
    use CreatesCompanyUsers, CreatesWorkSchedules, RefreshDatabase;

    private $company;

    private $admin;

    private WorkSchedule $shift;

    /** @var array<string, Employee> */
    private array $staff = [];

    protected function setUp(): void
    {
        parent::setUp();
        $this->seed(PermissionSeeder::class);
        // The test dates (September 2026) are in the past, so those days are
        // recalculated and the month can be locked.

        $this->company = app(CompanyProvisioner::class)->provision('Off Co', 'Boss', 'boss@off.test', 'password123');
        $this->admin = $this->company->users()->first();
        $this->shift = $this->makeWorkSchedule($this->company, [['in', '08:00'], ['out', '17:00']], ['name' => 'Day']);
        foreach (['A', 'B', 'C'] as $name) {
            $this->staff[$name] = Employee::query()->create(['company_id' => $this->company->id, 'name' => $name]);
        }
    }

    private function bulk(array $overrides = [], $as = null)
    {
        $this->app['auth']->forgetGuards();

        return $this->actingAs($as ?? $this->admin)->postJson('/api/days-off/bulk', $overrides + [
            'employee_ids' => collect($this->staff)->pluck('id')->all(),
            'from' => '2026-09-24',
            'to' => '2026-09-24',
            'reason' => 'Year-end party',
        ]);
    }

    public function test_many_employees_get_the_same_day_off_in_one_step(): void
    {
        $this->bulk()->assertOk()->assertJsonPath('created', 3)->assertJsonPath('dry_run', false);

        $this->assertSame(3, DayOff::query()->whereDate('date', '2026-09-24')->count());
        $this->assertSame(['Year-end party'], DayOff::query()->pluck('reason')->unique()->values()->all());
        $this->assertSame([$this->company->id], DayOff::query()->pluck('company_id')->unique()->values()->all());
        // One audit entry for the batch.
        $this->assertSame(1, AuditLog::query()->where('event', 'day_off.bulk_created')->count());
    }

    public function test_a_range_gives_every_date_in_it(): void
    {
        $this->bulk(['employee_ids' => [$this->staff['A']->id], 'from' => '2026-09-21', 'to' => '2026-09-25'])
            ->assertOk()->assertJsonPath('created', 5);

        $this->assertSame(5, DayOff::query()->where('employee_id', $this->staff['A']->id)->count());
    }

    public function test_the_calendar_shows_it_like_a_day_off_added_one_at_a_time(): void
    {
        $this->assignSchedule($this->staff['A'], $this->shift, '2026-09-01');
        $this->bulk(['employee_ids' => [$this->staff['A']->id]])->assertOk();

        $this->app['auth']->forgetGuards();
        $day = collect($this->actingAs($this->admin)->getJson('/api/calendar?month=2026-09&employee_id='.$this->staff['A']->id)->assertOk()->json('days'))
            ->firstWhere('date', '2026-09-24');

        $this->assertSame('day_off', $day['type']);
    }

    public function test_existing_days_off_roster_entries_holidays_and_people_who_left_are_skipped_and_counted(): void
    {
        DayOff::query()->create(['company_id' => $this->company->id, 'employee_id' => $this->staff['A']->id, 'date' => '2026-09-22']);
        Schedule::query()->create([
            'company_id' => $this->company->id, 'employee_id' => $this->staff['B']->id, 'work_schedule_id' => $this->shift->id, 'date' => '2026-09-23',
        ]);
        Holiday::query()->create(['company_id' => $this->company->id, 'name' => 'Big Day', 'date' => '2026-09-24']);
        // A yearly holiday from another year still lands on 25 September.
        Holiday::query()->create(['company_id' => $this->company->id, 'name' => 'Yearly', 'date' => '2020-09-25', 'is_recurring_yearly' => true]);
        $gone = Employee::query()->create(['company_id' => $this->company->id, 'name' => 'Gone', 'employment_status' => 'terminated']);

        $result = $this->bulk(['employee_ids' => [$this->staff['A']->id, $this->staff['B']->id, $gone->id], 'from' => '2026-09-21', 'to' => '2026-09-25'])
            ->assertOk();

        // 3 people x 5 days = 15. Gone = 5. The other two: 2 holidays each (4),
        // A's existing day off (1), B's roster entry (1) => 15 - 5 - 4 - 1 - 1 = 4.
        $result->assertJsonPath('created', 4)
            ->assertJsonPath('skipped.employee_left', 5)
            ->assertJsonPath('skipped.holiday', 4)
            ->assertJsonPath('skipped.already_off', 1)
            ->assertJsonPath('skipped.rostered', 1)
            ->assertJsonPath('skipped.paid', 0);

        // The roster entry is untouched, and B has no day off on its date.
        $this->assertSame(1, Schedule::query()->count());
        $this->assertFalse(DayOff::query()->where('employee_id', $this->staff['B']->id)->whereDate('date', '2026-09-23')->exists());
    }

    public function test_a_dry_run_reports_the_same_numbers_but_writes_nothing(): void
    {
        $this->bulk(['dry_run' => true])->assertOk()->assertJsonPath('dry_run', true)->assertJsonPath('created', 3);

        $this->assertSame(0, DayOff::query()->count());
    }

    public function test_running_it_twice_never_duplicates(): void
    {
        $this->bulk()->assertOk()->assertJsonPath('created', 3);
        $this->bulk()->assertOk()->assertJsonPath('created', 0)->assertJsonPath('skipped.already_off', 3);

        $this->assertSame(3, DayOff::query()->count());
    }

    public function test_past_days_are_recalculated_so_nobody_stays_absent(): void
    {
        $this->assignSchedule($this->staff['A'], $this->shift, '2026-09-01');
        app(AttendanceRecorder::class)->recalculate($this->staff['A'], '2026-09-24');
        $this->assertSame('absent', AttendanceDay::query()->where('employee_id', $this->staff['A']->id)->whereDate('date', '2026-09-24')->value('status'));

        $this->bulk(['employee_ids' => [$this->staff['A']->id]])->assertOk()->assertJsonPath('created', 1);

        $this->assertNotSame('absent', AttendanceDay::query()->where('employee_id', $this->staff['A']->id)->whereDate('date', '2026-09-24')->value('status'));
    }

    public function test_a_locked_month_is_refused(): void
    {
        AttendancePeriod::query()->withoutGlobalScopes()->create([
            'company_id' => $this->company->id, 'month' => '2026-09', 'locked_at' => now(), 'locked_by' => $this->admin->id,
        ]);

        $this->bulk()->assertStatus(422)->assertJsonValidationErrors('from');
        $this->assertSame(0, DayOff::query()->count());
    }

    public function test_the_people_and_range_are_checked(): void
    {
        $this->bulk(['employee_ids' => []])->assertStatus(422)->assertJsonValidationErrors('employee_ids');
        $this->bulk(['to' => '2026-09-01'])->assertStatus(422)->assertJsonValidationErrors('to');
        $this->bulk(['from' => '2026-09-01', 'to' => '2026-10-15'])->assertStatus(422)->assertJsonValidationErrors('to');
        $this->bulk(['reason' => str_repeat('x', 256)])->assertStatus(422)->assertJsonValidationErrors('reason');

        $this->assertSame(0, DayOff::query()->count());
    }

    public function test_another_companys_employees_are_refused(): void
    {
        $rival = app(CompanyProvisioner::class)->provision('Rival', 'Rival', 'boss@rival.test', 'password123');
        $spy = Employee::query()->create(['company_id' => $rival->id, 'name' => 'Spy']);

        $this->bulk(['employee_ids' => [$this->staff['A']->id, $spy->id]])->assertStatus(422)->assertJsonValidationErrors('employee_ids');
        $this->assertSame(0, DayOff::query()->count());
    }

    public function test_only_people_who_manage_the_roster_can_use_it(): void
    {
        $employee = $this->createUserWithRole($this->company, 'employee');

        $this->bulk([], $employee)->assertForbidden();
        $this->assertSame(0, DayOff::query()->count());
    }

    public function test_it_is_served_on_v1_too(): void
    {
        $this->app['auth']->forgetGuards();
        $this->actingAs($this->admin)->postJson('/api/v1/days-off/bulk', [
            'employee_ids' => [$this->staff['A']->id], 'from' => '2026-09-24', 'to' => '2026-09-24',
        ])->assertOk()->assertJsonPath('created', 1);
    }
}
