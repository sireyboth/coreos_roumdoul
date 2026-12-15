<?php

namespace App\Services\Schedules;

use App\Models\DayOff;
use App\Models\Employee;
use App\Models\Holiday;
use App\Models\Schedule;
use App\Services\Attendance\AttendanceRecorder;
use App\Services\AuditLogger;
use Carbon\CarbonImmutable;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Support\Collection;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\ValidationException;

/**
 * Gives many employees the same one-off day(s) off in one step ("the sales
 * team is off on the 24th after the year-end event"). Each person gets an
 * ordinary day-off row, exactly as if added one at a time, so attendance,
 * payroll and the calendar treat them the same.
 *
 * Days that can't take one are skipped and counted, never failed on:
 * someone who already has that day off, a date on their roster (a roster
 * entry and a day off can't share a date), a company holiday (already off),
 * someone who has left, or a day already paid for that person. A locked
 * month refuses the whole request, like every other roster change.
 */
class BulkDayOffService
{
    public const MAX_EMPLOYEES = 300;

    public const MAX_DAYS = 31;

    public const MAX_ENTRIES = 3000;

    public function __construct(private readonly AttendanceRecorder $recorder) {}

    /**
     * @param  array<int, int>  $employeeIds
     * @return array{dry_run: bool, created: int, skipped: array<string, int>}
     */
    public function add(int $companyId, array $employeeIds, string $from, string $to, ?string $reason, bool $dryRun = false): array
    {
        $start = CarbonImmutable::createFromFormat('Y-m-d', $from)->startOfDay();
        $end = CarbonImmutable::createFromFormat('Y-m-d', $to)->startOfDay();

        if ($start->diffInDays($end) + 1 > self::MAX_DAYS) {
            throw ValidationException::withMessages(['to' => [__('Pick a range of at most :n days at a time.', ['n' => self::MAX_DAYS])]]);
        }

        for ($month = $start->startOfMonth(); $month->lte($end); $month = $month->addMonth()) {
            $this->recorder->assertUnlocked($companyId, $month->toDateString(), 'from');
        }

        // Through the company and branch-access scopes, so ids the caller
        // can't see (or that belong to another company) are rejected.
        $employees = Employee::query()->with('company')->whereIn('id', $employeeIds)->get();
        if ($employees->count() !== count($employeeIds)) {
            throw ValidationException::withMessages(['employee_ids' => [__('Some of those employees couldn\'t be found.')]]);
        }

        $dates = [];
        for ($day = $start; $day->lte($end); $day = $day->addDay()) {
            $dates[] = $day->toDateString();
        }

        if (count($dates) * $employees->count() > self::MAX_ENTRIES) {
            throw ValidationException::withMessages(['employee_ids' => [__('That would create more than :n entries at once. Use fewer people or a shorter range.', ['n' => self::MAX_ENTRIES])]]);
        }

        $ids = $employees->pluck('id');
        $alreadyOff = $this->keyed(DayOff::query(), $ids, $from, $to);
        $rostered = $this->keyed(Schedule::query(), $ids, $from, $to);
        $holidays = $this->holidayDates($from, $to);

        $skipped = ['already_off' => 0, 'rostered' => 0, 'holiday' => 0, 'employee_left' => 0, 'paid' => 0];
        $rows = [];
        $now = now();

        foreach ($employees as $employee) {
            if ($employee->hasLeft()) {
                $skipped['employee_left'] += count($dates);

                continue;
            }

            foreach ($dates as $date) {
                $key = $employee->id.'|'.$date;

                if ($holidays->contains($date)) {
                    $skipped['holiday']++;
                } elseif ($alreadyOff->has($key)) {
                    $skipped['already_off']++;
                } elseif ($rostered->has($key)) {
                    $skipped['rostered']++;
                } elseif ($this->recorder->isLocked($companyId, $date, $employee->id)) {
                    $skipped['paid']++;
                } else {
                    $rows[] = [
                        'company_id' => $companyId,
                        'employee_id' => $employee->id,
                        'date' => $date,
                        'reason' => $reason,
                        'created_at' => $now,
                        'updated_at' => $now,
                    ];
                }
            }
        }

        if (! $dryRun && $rows !== []) {
            DB::transaction(function () use ($rows) {
                // insertOrIgnore: if someone added the same day a moment ago,
                // the unique (employee, date) rule skips it instead of aborting.
                foreach (array_chunk($rows, 500) as $chunk) {
                    DayOff::query()->insertOrIgnore($chunk);
                }
            });

            // One audit entry for the whole batch (the bulk insert bypasses per-row auditing).
            AuditLogger::record('day_off.bulk_created', null, [
                'employees' => $employees->count(), 'from' => $from, 'to' => $to, 'created' => count($rows), 'reason' => $reason,
            ], $companyId);

            $this->recalculate($employees, $rows);
        }

        return [
            'dry_run' => $dryRun,
            'created' => count($rows),
            'skipped' => $skipped,
        ];
    }

    /**
     * "employeeId|date" => true for every row of the given table in the range.
     * whereDate keeps this identical across databases.
     *
     * @param  Builder<DayOff>|Builder<Schedule>  $query
     * @param  Collection<int, int>  $ids
     * @return Collection<string, bool>
     */
    private function keyed($query, Collection $ids, string $from, string $to): Collection
    {
        return $query->whereIn('employee_id', $ids)
            ->whereDate('date', '>=', $from)->whereDate('date', '<=', $to)
            ->get(['employee_id', 'date'])
            ->mapWithKeys(fn ($row) => [$row->employee_id.'|'.self::day($row->date) => true]);
    }

    /**
     * The company's holidays that fall in the range, yearly ones included.
     *
     * @return Collection<int, string>
     */
    private function holidayDates(string $from, string $to): Collection
    {
        $start = CarbonImmutable::parse($from);
        $end = CarbonImmutable::parse($to);

        return Holiday::query()
            ->where(fn ($q) => $q->whereDate('date', '>=', $from)->whereDate('date', '<=', $to)->orWhere('is_recurring_yearly', true))
            ->get()
            ->flatMap(function (Holiday $holiday) use ($start, $end) {
                if (! $holiday->is_recurring_yearly) {
                    return [self::day($holiday->date)];
                }

                // The same month and day in every year the range touches.
                return collect(range($start->year, $end->year))
                    ->map(fn (int $year) => sprintf('%04d-%s', $year, substr(self::day($holiday->date), 5)))
                    ->filter(fn (string $date) => $date >= $start->toDateString() && $date <= $end->toDateString())
                    ->all();
            })
            ->unique()
            ->values();
    }

    /** A date cast or raw column value as YYYY-MM-DD. */
    private static function day(mixed $value): string
    {
        return CarbonImmutable::parse($value)->toDateString();
    }

    /**
     * Days already started now have a different plan; future days have nothing recorded yet.
     *
     * @param  Collection<int, Employee>  $employees
     * @param  array<int, array{employee_id: int, date: string}>  $rows
     */
    private function recalculate(Collection $employees, array $rows): void
    {
        foreach (collect($rows)->groupBy('employee_id') as $employeeId => $entries) {
            $employee = $employees->firstWhere('id', $employeeId);
            $today = now($employee->company->timezone ?: config('attendance.default_timezone'))->toDateString();
            $past = $entries->pluck('date')->filter(fn (string $date) => $date <= $today)->sort()->values();

            if ($past->isNotEmpty()) {
                // One pass over the span is cheaper than one per date.
                $this->recorder->recalculateRange($employee, $past->first(), $past->last());
            }
        }
    }
}
