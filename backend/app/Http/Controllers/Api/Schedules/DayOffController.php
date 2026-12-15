<?php

namespace App\Http\Controllers\Api\Schedules;

use App\Http\Controllers\Controller;
use App\Models\DayOff;
use App\Models\Employee;
use App\Models\Schedule;
use App\Services\Attendance\AttendanceRecorder;
use App\Services\Schedules\BulkDayOffService;
use Illuminate\Http\Request;
use Illuminate\Validation\ValidationException;

/**
 * One-off days off for one person ("Dara is off on the 12th"). They beat the
 * person's schedule assignment for that date; a roster override and a day
 * off can't share a date.
 */
class DayOffController extends Controller
{
    public function __construct(private readonly AttendanceRecorder $recorder) {}

    public function store(Request $request)
    {
        $data = $request->validate([
            'employee_id' => ['required', 'integer'],
            'date' => ['required', 'date_format:Y-m-d'],
            'reason' => ['nullable', 'string', 'max:255'],
        ]);

        // findOrFail goes through the company and branch-access scopes, so a
        // manager can only mark days off for people they can actually see.
        $employee = Employee::query()->findOrFail($data['employee_id']);
        $this->recorder->assertUnlocked($employee->company_id, $data['date'], employeeId: $employee->id);

        if (DayOff::query()->where('employee_id', $employee->id)->whereDate('date', $data['date'])->exists()) {
            throw ValidationException::withMessages(['date' => [__('This day is already marked as a day off.')]]);
        }

        if (Schedule::query()->where('employee_id', $employee->id)->whereDate('date', $data['date'])->exists()) {
            throw ValidationException::withMessages([
                'date' => [__('This employee has a roster entry on that day. Remove it from the roster first.')],
            ]);
        }

        $dayOff = DayOff::query()->create([
            'employee_id' => $employee->id,
            'date' => $data['date'],
            'reason' => $data['reason'] ?? null,
        ]);
        $this->recalculate($employee, $data['date']);

        return response()->json($dayOff, 201);
    }

    /**
     * The same day(s) off for many employees at once. Days that can't take
     * one are skipped and counted (see BulkDayOffService). With dry_run it
     * only reports what it would do.
     */
    public function bulk(Request $request, BulkDayOffService $service)
    {
        $data = $request->validate([
            'employee_ids' => ['required', 'array', 'min:1', 'max:'.BulkDayOffService::MAX_EMPLOYEES],
            'employee_ids.*' => ['integer', 'distinct'],
            'from' => ['required', 'date_format:Y-m-d'],
            'to' => ['required', 'date_format:Y-m-d', 'after_or_equal:from'],
            'reason' => ['nullable', 'string', 'max:255'],
            'dry_run' => ['boolean'],
        ]);

        return $service->add(
            $request->user()->company_id,
            array_map('intval', $data['employee_ids']),
            $data['from'],
            $data['to'],
            $data['reason'] ?? null,
            (bool) ($data['dry_run'] ?? false),
        );
    }

    public function destroy(DayOff $dayOff)
    {
        // Through the employee, so a branch-limited manager only reaches their branches.
        abort_unless(Employee::query()->whereKey($dayOff->employee_id)->exists(), 404);
        $date = $dayOff->date->toDateString();
        $this->recorder->assertUnlocked($dayOff->company_id, $date, employeeId: $dayOff->employee_id);

        $employee = $dayOff->employee;
        $dayOff->delete();
        $this->recalculate($employee, $date);

        return response()->noContent();
    }

    private function recalculate(?Employee $employee, string $date): void
    {
        if ($employee && $date <= now($employee->company->timezone ?: config('attendance.default_timezone'))->toDateString()) {
            $this->recorder->recalculate($employee, $date);
        }
    }
}
