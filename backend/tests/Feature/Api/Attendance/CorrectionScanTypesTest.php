<?php

namespace Tests\Feature\Api\Attendance;

use App\Models\AttendanceCorrection;
use App\Models\AttendanceEvent;
use App\Models\Company;
use App\Models\Employee;
use App\Models\Plan;
use App\Models\Subscription;
use App\Models\User;
use App\Services\Company\CompanyProvisioner;
use Carbon\Carbon;
use Database\Seeders\ModuleSeeder;
use Database\Seeders\PermissionSeeder;
use Database\Seeders\PlanSeeder;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Testing\TestResponse;
use Tests\Concerns\CreatesCompanyUsers;
use Tests\Concerns\CreatesWorkSchedules;
use Tests\TestCase;

/**
 * A correction says whether each requested scan is an IN or an OUT, and the
 * reviewer can preview what each scan will actually count as by the schedule.
 */
class CorrectionScanTypesTest extends TestCase
{
    use CreatesCompanyUsers, CreatesWorkSchedules, RefreshDatabase;

    private Company $company;

    private User $admin;

    private User $user;

    private Employee $employee;

    protected function setUp(): void
    {
        parent::setUp();
        $this->seed(PermissionSeeder::class);
        $this->seed(ModuleSeeder::class);
        $this->seed(PlanSeeder::class);

        $this->company = app(CompanyProvisioner::class)->provision('Cafe', 'Boss', 'boss@cafe.test', 'password123');
        $growth = Plan::query()->where('code', 'growth')->firstOrFail();
        Subscription::query()->create(['company_id' => $this->company->id, 'plan_id' => $growth->id, 'status' => 'active']);
        $this->admin = $this->company->users()->first();

        $this->user = $this->createUserWithRole($this->company, 'employee');
        $this->employee = Employee::query()->create(['company_id' => $this->company->id, 'name' => 'Barista', 'user_id' => $this->user->id]);
        $this->assignSchedule($this->employee, $this->makeWorkSchedule($this->company, [['in', '06:00'], ['out', '14:00']]));

        Carbon::setTestNow('2026-11-27 06:24:00');
    }

    protected function tearDown(): void
    {
        Carbon::setTestNow();
        parent::tearDown();
    }

    private function request(array $body): TestResponse
    {
        return $this->actingAs($this->user)->postJson('/api/attendance/corrections', ['date' => '2026-11-25', 'reason' => 'Forgot', ...$body]);
    }

    public function test_each_scan_keeps_the_in_or_out_the_employee_picked(): void
    {
        $this->request(['scans' => ['2026-11-25T14:00', '2026-11-25T06:00'], 'scan_types' => ['out', 'in']])->assertCreated();

        $row = $this->actingAs($this->user)->getJson('/api/attendance/corrections')->assertOk()->json('data.0');

        // Sorted by time, each with its own label.
        $this->assertSame(['in', 'out'], array_column($row['requested_scan_list'], 'type'));
        $this->assertStringContainsString('T06:00', Carbon::parse($row['requested_scan_list'][0]['at'])->setTimezone('Asia/Phnom_Penh')->toIso8601String());
        $this->assertCount(2, $row['requested_times']);
    }

    public function test_older_apps_without_labels_still_work(): void
    {
        $this->request(['scans' => ['2026-11-25T14:00']])->assertCreated();
        $this->request(['date' => '2026-11-24', 'requested_check_in' => '2026-11-24 06:00:00', 'requested_check_out' => '2026-11-24 14:00:00'])->assertCreated();

        $rows = collect($this->actingAs($this->user)->getJson('/api/attendance/corrections')->json('data'))->keyBy(fn ($r) => substr($r['date'], 0, 10));

        $this->assertSame([null], array_column($rows['2026-11-25']['requested_scan_list'], 'type'));
        // The old check-in / check-out pair labels itself.
        $this->assertSame(['in', 'out'], array_column($rows['2026-11-24']['requested_scan_list'], 'type'));
    }

    public function test_an_unknown_label_is_rejected(): void
    {
        $this->request(['scans' => ['2026-11-25T06:00'], 'scan_types' => ['break']])->assertStatus(422)->assertJsonValidationErrors('scan_types.0');
    }

    public function test_preview_shows_an_out_that_is_too_early_to_count_as_the_out(): void
    {
        $id = $this->request(['scans' => ['2026-11-25T05:30', '2026-11-25T06:53'], 'scan_types' => ['in', 'out']])->json('id');

        $preview = $this->actingAs($this->admin)->getJson("/api/attendance/corrections/{$id}/preview")->assertOk()->json();

        $this->assertSame('work', $preview['kind']);
        $this->assertSame(['in', 'out'], array_column($preview['slots'], 'type'));
        $this->assertSame(['in', 'out'], array_column($preview['scans'], 'type'));
        // 05:30 answers the 06:00 IN; 06:53 is too far from the 14:00 OUT, so it counts as nothing.
        $this->assertSame(['in', 'extra'], array_column($preview['scans'], 'counts_as'));
    }

    public function test_preview_includes_scans_already_on_record(): void
    {
        AttendanceEvent::query()->create([
            'company_id' => $this->company->id, 'employee_id' => $this->employee->id,
            'event_time' => Carbon::parse('2026-11-25 06:02', 'Asia/Phnom_Penh')->utc(), 'method' => 'gps',
        ]);
        $id = $this->request(['scans' => ['2026-11-25T14:05'], 'scan_types' => ['out']])->json('id');

        $scans = $this->actingAs($this->user)->getJson("/api/attendance/corrections/{$id}/preview")->assertOk()->json('scans');

        $this->assertSame([false, true], array_column($scans, 'requested'));
        $this->assertSame(['in', 'out'], array_column($scans, 'counts_as'));
        $this->assertSame([null, 'out'], array_column($scans, 'type'));
    }

    public function test_another_employee_cannot_preview_someone_elses_correction(): void
    {
        $id = $this->request(['scans' => ['2026-11-25T06:00'], 'scan_types' => ['in']])->json('id');

        $other = $this->createUserWithRole($this->company, 'employee');
        Employee::query()->create(['company_id' => $this->company->id, 'name' => 'Other', 'user_id' => $other->id]);

        $this->actingAs($other)->getJson("/api/attendance/corrections/{$id}/preview")->assertNotFound();
    }

    public function test_approving_adds_the_scans_and_the_schedule_still_decides(): void
    {
        $id = $this->request(['scans' => ['2026-11-25T06:00', '2026-11-25T14:00'], 'scan_types' => ['in', 'out']])->json('id');

        $this->actingAs($this->admin)->postJson("/api/attendance/corrections/{$id}/approve")->assertOk()
            ->assertJsonPath('requested_scan_list.0.type', 'in');

        $this->assertSame(2, AttendanceEvent::query()->where('employee_id', $this->employee->id)->whereNull('event_type')->count());
        $this->assertSame('approved', AttendanceCorrection::query()->findOrFail($id)->status);
    }
}
