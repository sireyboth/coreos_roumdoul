<?php

namespace App\Http\Controllers\Api\Account;

use App\Http\Controllers\Controller;
use App\Models\Employee;
use App\Models\EmployeeAssignment;
use App\Models\Team;
use Illuminate\Http\Request;
use Illuminate\Support\Carbon;

/**
 * Your own work details, for the profile page in the phone app: job, branch,
 * manager, start date and probation. No HR permission needed: it only ever
 * reads the caller's own employee record in their active company, never one
 * picked by id. Salary, bank and identity documents are not part of it.
 */
class MyEmployeeController extends Controller
{
    public function show(Request $request)
    {
        $user = $request->user();

        // Your own record is always yours to see, even if your branch access is limited.
        $employee = Employee::query()
            ->withoutGlobalScope('branch_access')
            ->where('company_id', $user->company_id)
            ->where('user_id', $user->id)
            ->with([
                'currentAssignment.branch:id,name',
                'currentAssignment.department:id,name',
                'currentAssignment.team:id,name',
                // Your manager may work in a branch you can't otherwise see; their name still shows.
                'currentAssignment.manager' => fn ($query) => $query->withoutGlobalScope('branch_access'),
                'company:id,timezone',
            ])
            ->first();

        abort_if($employee === null, response()->json([
            'message' => __('Your account is not linked to an employee record.'),
            'code' => 'no_employee_record',
        ], 404));

        $assignment = $employee->currentAssignment instanceof EmployeeAssignment ? $employee->currentAssignment : null;
        $manager = $assignment?->manager instanceof Employee ? $assignment->manager : null;
        $team = $assignment?->team instanceof Team ? $assignment->team : null;
        $today = now($employee->company?->timezone ?: config('attendance.default_timezone'))->toDateString();

        return [
            'id' => $employee->id,
            'name' => $employee->name,
            'name_km' => $employee->name_km,
            'nickname' => $employee->nickname,
            'employee_code' => $employee->employee_code,
            'photo_url' => $employee->photo_url,
            'phone' => $employee->phone,
            'job_title' => $employee->job_title,
            'branch' => $assignment?->branch?->name,
            'department' => $assignment?->department?->name,
            'team' => $team?->name,
            'manager' => $manager ? ['name' => $manager->name, 'photo_url' => $manager->photo_url] : null,
            'employment_status' => $employee->employment_status,
            'hire_date' => self::ymd($employee->hire_date),
            'probation' => $this->probation($employee, $today),
        ];
    }

    /**
     * Where they stand on probation, for the journey on the profile:
     * "on" (still on it), "passed" (it ended, or HR passed them early)
     * or "none" (the company never set one for them).
     *
     * @return array{state: string, end_date: ?string}
     */
    private function probation(Employee $employee, string $today): array
    {
        $end = self::ymd($employee->probation_end_date);

        $state = match (true) {
            $employee->onProbationOn($today) => 'on',
            $end !== null => 'passed',
            default => 'none',
        };

        return ['state' => $state, 'end_date' => $end];
    }

    /** A date column (cast to a date) as "Y-m-d", or null. */
    private static function ymd(mixed $date): ?string
    {
        return $date ? Carbon::parse($date)->toDateString() : null;
    }
}
