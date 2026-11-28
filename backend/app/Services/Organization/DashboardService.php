<?php

namespace App\Services\Organization;

use App\Models\AttendanceCorrection;
use App\Models\AttendanceDay;
use App\Models\Branch;
use App\Models\Company;
use App\Models\CompanyMembership;
use App\Models\Employee;
use App\Models\EmployeeAssignment;
use App\Models\EmployeeRequest;
use App\Models\EmployeeRequestDay;
use App\Models\PayRun;
use App\Models\User;
use App\Services\Attendance\ScheduleResolver;
use App\Services\Requests\EmployeeRequestService;
use App\Support\Birthdays;
use Carbon\CarbonImmutable;
use Illuminate\Database\Eloquent\Builder;

/**
 * The owner's dashboard in one response: today's floor, what is waiting on
 * them, how the month is going, the team, and payroll. Everything is counted
 * in the database; only today's board walks the schedule, for one day.
 *
 * Each section is null when the caller may not see that data, so the page
 * shows only what applies to them. Older keys (employees, branches,
 * attendance) stay exactly as they were for older clients.
 */
final class DashboardService
{
    /** How many names a "who" list on the dashboard carries. */
    private const LIST_LIMIT = 8;

    public function __construct(private readonly EmployeeRequestService $requests) {}

    /** @return array<string, mixed> */
    public function summary(User $user): array
    {
        $company = $user->company;
        $membership = $user->membership;
        // The route only lets in signed-in members of an active company.
        abort_unless($company instanceof Company && $membership instanceof CompanyMembership, 403);
        $timezone = $company->timezone ?: config('attendance.default_timezone');
        $now = CarbonImmutable::now($timezone);
        $today = $now->toDateString();

        // Permissions and modules looked up once each, not again in every section.
        $codes = $membership->permissionCodes();
        $has = fn (string $code) => in_array($code, $codes, true);
        $modules = ['attendance' => $company->hasModule('attendance'), 'payroll' => $company->hasModule('payroll'), 'birthdays' => $company->hasModule('birthdays')];
        $can = [
            'employees' => $has('employees.view'),
            'branches' => $has('branches.view'),
            'attendance' => $has('attendance.view') && $modules['attendance'],
            'manage_attendance' => $has('attendance.manage') && $modules['attendance'],
            'payroll' => $has('payroll.view') && $modules['payroll'],
            // Requests live in the attendance module.
            'requests' => $modules['attendance'],
            'birthdays' => $has('employees.view') && $modules['birthdays'],
        ];

        $attendance = $can['attendance'] ? $this->attendance($user, $can['manage_attendance'], $timezone, $today) : null;
        $board = $can['manage_attendance'] ? $this->todayBoard($company, $now) : null;

        return [
            'today' => $today,
            'employees' => $can['employees'] ? Employee::query()->count() : null,
            'branches' => $can['branches'] ? Branch::query()->count() : null,
            'attendance' => $attendance,
            'today_board' => $board,
            'attention' => $this->attention($user, $company, $now, $can, $attendance, $board),
            'month' => $can['manage_attendance'] ? $this->month($now) : null,
            'people' => $can['employees'] ? $this->people($now) : null,
            'payroll' => $can['payroll'] ? $this->payroll() : null,
        ];
    }

    /**
     * The original attendance block (kept as it was): today's check-ins, the
     * last 7 days and the latest scans. Managers see everyone they may see; anyone else, themselves.
     *
     * @return array<string, mixed>
     */
    private function attendance(User $user, bool $manages, string $timezone, string $today): array
    {

        // whereHas('employee') also applies a branch-limited manager's branch restriction.
        $days = fn () => AttendanceDay::query()->whereHas('employee', function ($q) use ($user, $manages) {
            if (! $manages) {
                $q->where('user_id', $user->id);
            }
        });

        $week = collect(range(6, 0))->map(fn (int $ago) => CarbonImmutable::parse($today)->subDays($ago)->toDateString());

        $perDay = $days()
            ->whereDate('date', '>=', $week->first())->whereDate('date', '<=', $today)
            ->where('scan_count', '>', 0)
            // Late people counted in the same pass, so it costs no extra query.
            ->selectRaw('date as day, count(*) as total, sum(case when late_minutes > 0 then 1 else 0 end) as late')->groupBy('date')
            ->toBase()->get()
            ->keyBy(fn ($row) => substr((string) $row->day, 0, 10));

        $recent = $days()->with('employee')
            ->where('scan_count', '>', 0)
            // id last: same-minute scans still come out in one fixed order (newest first) on every database.
            ->orderByDesc('date')->orderByDesc('last_scan_at')->orderByDesc('id')->limit(6)->get()
            ->map(fn (AttendanceDay $d) => [
                'id' => $d->id,
                'date' => $d->date->toDateString(),
                'status' => $d->status,
                'late_minutes' => $d->late_minutes,
                'check_in' => $d->first_scan_at?->setTimezone($timezone)->format('H:i'),
                // Only a real "last" scan once there's more than one.
                'check_out' => $d->scan_count > 1 ? $d->last_scan_at?->setTimezone($timezone)->format('H:i') : null,
                'exceptions' => $d->exceptions ?? [],
                'employee' => [
                    'id' => $d->employee->id,
                    'name' => $d->employee->name,
                    'photo_url' => $d->employee->append('photo_url')->photo_url,
                ],
            ]);

        return [
            'checked_in_today' => (int) ($perDay[$today]->total ?? 0),
            'late_today' => (int) ($perDay[$today]->late ?? 0),
            'pending_corrections' => AttendanceCorrection::query()->where('status', 'pending')
                ->when(! $manages, fn ($q) => $q->whereHas('employee', fn ($e) => $e->where('user_id', $user->id)))
                ->count(),
            'pending_overtime' => $manages ? $days()->where('overtime_status', 'pending')->count() : null,
            // Last 7 days, oldest first, including days with none.
            'week' => $week->map(fn (string $day) => ['date' => $day, 'count' => (int) ($perDay[$day]->total ?? 0)])->values(),
            'recent' => $recent,
        ];
    }

    /**
     * Today, person by person, against their schedule: who should be working,
     * who is in, who is late, who hasn't checked in although their shift has
     * started, who is on leave or off, and who has no schedule at all.
     *
     * @return array<string, mixed>
     */
    private function todayBoard(Company $company, CarbonImmutable $now): array
    {
        $today = $now->toDateString();
        $employees = Employee::query()
            ->whereNotIn('employment_status', Employee::NO_CHECK_IN_STATUSES)
            ->get();
        $records = AttendanceDay::query()
            ->whereIn('employee_id', $employees->pluck('id'))
            ->whereDate('date', $today)
            ->get()->keyBy('employee_id');
        $resolver = new ScheduleResolver($company, $employees->pluck('id'), $today, $today);

        $counts = ['scheduled' => 0, 'present' => 0, 'late' => 0, 'not_checked_in' => 0, 'not_started' => 0, 'on_leave' => 0, 'off' => 0, 'unscheduled' => 0];
        $missing = [];
        $late = [];

        foreach ($employees as $employee) {
            $expected = $resolver->resolve($employee->id, $today);
            $record = $records->get($employee->id);
            $scanned = $record !== null && $record->scan_count > 0;

            if ($expected->kind === 'leave') {
                $counts['on_leave']++;

                continue;
            }
            if ($expected->kind === 'unscheduled') {
                $counts['unscheduled']++;

                continue;
            }
            if (! $expected->isWork()) {
                $counts['off']++;

                continue;
            }

            $counts['scheduled']++;
            // Half a day of leave still leaves a half to work: counted as working, flagged as leave too.
            if ($expected->leave !== null) {
                $counts['on_leave']++;
            }

            if ($scanned) {
                $counts['present']++;
                if ($record->late_minutes > 0) {
                    $counts['late']++;
                    $late[] = ['employee' => $employee, 'minutes' => (int) $record->late_minutes, 'check_in' => $record->first_scan_at?->setTimezone($now->timezone)->format('H:i')];
                }
            } elseif ($expected->firstSlotAt() !== null && $expected->firstSlotAt()->lessThanOrEqualTo($now)) {
                $counts['not_checked_in']++;
                $missing[] = ['employee' => $employee, 'starts_at' => $expected->firstSlotAt()->setTimezone($now->timezone)->format('H:i')];
            } else {
                $counts['not_started']++;
            }
        }

        $person = fn (Employee $e) => ['id' => $e->id, 'name' => $e->name, 'photo_url' => $e->append('photo_url')->photo_url];

        return [
            ...$counts,
            // Longest-waiting first: the earliest shift start.
            'not_checked_in_list' => collect($missing)->sortBy('starts_at')->take(self::LIST_LIMIT)
                ->map(fn ($m) => ['employee' => $person($m['employee']), 'starts_at' => $m['starts_at']])->values(),
            'late_list' => collect($late)->sortByDesc('minutes')->take(self::LIST_LIMIT)
                ->map(fn ($l) => ['employee' => $person($l['employee']), 'minutes' => $l['minutes'], 'check_in' => $l['check_in']])->values(),
        ];
    }

    /**
     * Everything waiting on this person, as counts. null = not theirs to see.
     *
     * @param  array<string, bool>  $can
     * @param  array<string, mixed>|null  $attendance  the attendance block, whose manager counts are reused
     * @param  array<string, mixed>|null  $board
     * @return array<string, int|null>
     */
    private function attention(User $user, Company $company, CarbonImmutable $now, array $can, ?array $attendance, ?array $board): array
    {
        $probationDays = max(14, (int) ($company->probation_reminder_days ?? 0));

        $birthdays = null;
        if ($can['birthdays']) {
            $birthdays = Employee::query()
                ->whereNotIn('employment_status', Employee::LEFT_STATUSES)
                ->whereNotNull('date_of_birth')
                ->get(['id', 'date_of_birth'])
                ->filter(fn (Employee $e) => $e->date_of_birth !== null && $now->startOfDay()->diffInDays(Birthdays::next($e->date_of_birth, $now->startOfDay())) < 7)
                ->count();
        }

        return [
            'requests' => $can['requests'] ? $this->requests->waitingOn(EmployeeRequest::query(), $user)->count() : null,
            // A manager's counts from the attendance block (for anyone else those are only their own).
            'corrections' => $can['manage_attendance'] ? $attendance['pending_corrections'] ?? null : null,
            'overtime' => $can['manage_attendance'] ? $attendance['pending_overtime'] ?? null : null,
            'unscheduled' => $board['unscheduled'] ?? null,
            'probation_ending' => $can['employees'] ? Employee::query()
                ->where('employment_status', 'probation')
                ->whereNotNull('probation_end_date')
                ->whereDate('probation_end_date', '<=', $now->addDays($probationDays)->toDateString())
                ->count() : null,
            'probation_days' => $can['employees'] ? $probationDays : null,
            'birthdays' => $birthdays,
            'payroll_to_approve' => $can['payroll'] ? PayRun::query()->where('status', 'calculated')->count() : null,
        ];
    }

    /**
     * The month so far, day by day — on time, late, absent — with totals
     * compared to the same days of last month, and who was late most.
     *
     * @return array<string, mixed>
     */
    private function month(CarbonImmutable $now): array
    {
        $start = $now->startOfMonth();
        $today = $now->toDateString();
        $days = fn () => AttendanceDay::query()->whereHas('employee');

        $perDay = $days()
            ->whereDate('date', '>=', $start->toDateString())->whereDate('date', '<=', $today)
            ->selectRaw($this->tally().', date as day')->groupBy('date')
            ->toBase()->get()
            ->keyBy(fn ($row) => substr((string) $row->day, 0, 10));

        // Last month, up to the same day (or its last day, for a shorter month).
        $previousStart = $start->subMonthNoOverflow();
        $previousEnd = $previousStart->addDays($now->day - 1)->min($previousStart->endOfMonth());
        $previous = $days()
            ->whereDate('date', '>=', $previousStart->toDateString())->whereDate('date', '<=', $previousEnd->toDateString())
            ->selectRaw($this->tally())
            ->toBase()->first();

        $series = [];
        for ($day = $start; $day->lte($now->startOfDay()); $day = $day->addDay()) {
            $row = $perDay->get($day->toDateString());
            $series[] = [
                'date' => $day->toDateString(),
                'on_time' => (int) ($row->present ?? 0) - (int) ($row->late ?? 0),
                'late' => (int) ($row->late ?? 0),
                'absent' => (int) ($row->absent ?? 0),
            ];
        }

        $topLate = $days()
            ->whereDate('date', '>=', $start->toDateString())->whereDate('date', '<=', $today)
            ->where('scan_count', '>', 0)->where('late_minutes', '>', 0)
            ->selectRaw('employee_id, count(*) as days, sum(late_minutes) as minutes')
            ->groupBy('employee_id')
            ->orderByDesc('days')->orderByDesc('minutes')->orderBy('employee_id')
            ->limit(5)->toBase()->get();
        $names = Employee::query()->whereIn('id', $topLate->pluck('employee_id'))->get()->keyBy('id');

        // Through the request: it carries the company and the employee (and so the branch limit).
        $leaveDays = (float) EmployeeRequestDay::query()
            ->whereHas('request', fn (Builder $q) => $q->where('type', 'leave')->where('status', 'approved')->whereHas('employee'))
            ->whereDate('date', '>=', $start->toDateString())->whereDate('date', '<=', $today)
            ->sum('portion');

        return [
            'from' => $start->toDateString(),
            'to' => $today,
            'days' => $series,
            'totals' => $this->totals($perDay->reduce(fn (array $carry, $row) => [
                'present' => $carry['present'] + (int) $row->present,
                'late' => $carry['late'] + (int) $row->late,
                'absent' => $carry['absent'] + (int) $row->absent,
                'late_minutes' => $carry['late_minutes'] + (int) $row->late_minutes,
            ], ['present' => 0, 'late' => 0, 'absent' => 0, 'late_minutes' => 0])),
            'previous' => [
                'from' => $previousStart->toDateString(),
                'to' => $previousEnd->toDateString(),
                ...$this->totals([
                    'present' => (int) ($previous->present ?? 0),
                    'late' => (int) ($previous->late ?? 0),
                    'absent' => (int) ($previous->absent ?? 0),
                    'late_minutes' => (int) ($previous->late_minutes ?? 0),
                ]),
            ],
            'leave_days' => round($leaveDays, 1),
            'top_late' => $topLate->filter(fn ($row) => $names->has($row->employee_id))->map(fn ($row) => [
                'employee' => ['id' => (int) $row->employee_id, 'name' => $names[$row->employee_id]->name, 'photo_url' => $names[$row->employee_id]->append('photo_url')->photo_url],
                'days' => (int) $row->days,
                'minutes' => (int) $row->minutes,
            ])->values(),
        ];
    }

    /** One pass over attendance days: worked, late, absent, late minutes. */
    private function tally(): string
    {
        return 'sum(case when scan_count > 0 then 1 else 0 end) as present, '
            .'sum(case when scan_count > 0 and late_minutes > 0 then 1 else 0 end) as late, '
            ."sum(case when status = 'absent' then 1 else 0 end) as absent, "
            .'sum(case when scan_count > 0 then late_minutes else 0 end) as late_minutes';
    }

    /**
     * @param  array{present: int, late: int, absent: int, late_minutes: int}  $t
     * @return array<string, int|float|null>
     */
    private function totals(array $t): array
    {
        $expected = $t['present'] + $t['absent'];

        return [
            ...$t,
            // Of the days people were expected in, the share they came. null when there was nothing to count.
            'attendance_rate' => $expected > 0 ? round($t['present'] / $expected * 100, 1) : null,
            'on_time_rate' => $t['present'] > 0 ? round(($t['present'] - $t['late']) / $t['present'] * 100, 1) : null,
        ];
    }

    /**
     * The team: how many, who joined and left this month, and where they work.
     *
     * @return array<string, mixed>
     */
    private function people(CarbonImmutable $now): array
    {
        $from = $now->startOfMonth()->toDateString();
        // "Before tomorrow", so a date stored with a time (SQLite) still counts on its last day.
        $to = $now->addDay()->toDateString();
        $left = "'".implode("','", Employee::LEFT_STATUSES)."'";

        $byBranch = EmployeeAssignment::query()
            ->whereNull('effective_to')
            ->whereHas('employee', fn (Builder $q) => $q->whereNotIn('employment_status', Employee::LEFT_STATUSES))
            ->selectRaw('branch_id, count(*) as total')
            ->groupBy('branch_id')
            ->toBase()->get();
        $branchNames = Branch::query()->whereIn('id', $byBranch->pluck('branch_id')->filter())->pluck('name', 'id');

        // All four counts in one pass.
        $counts = Employee::query()->selectRaw(
            "sum(case when employment_status not in ({$left}) then 1 else 0 end) as active, "
            ."sum(case when employment_status = 'probation' then 1 else 0 end) as on_probation, "
            ."sum(case when employment_status not in ({$left}) and hire_date >= ? and hire_date < ? then 1 else 0 end) as joined, "
            ."sum(case when employment_status in ({$left}) and termination_date >= ? and termination_date < ? then 1 else 0 end) as left_count",
            [$from, $to, $from, $to],
        )->toBase()->first();

        return [
            'active' => (int) ($counts->active ?? 0),
            'on_probation' => (int) ($counts->on_probation ?? 0),
            'joined_this_month' => (int) ($counts->joined ?? 0),
            'left_this_month' => (int) ($counts->left_count ?? 0),
            // Largest first; people with no branch are listed as branch null.
            'by_branch' => $byBranch->map(fn ($row) => [
                'branch' => $row->branch_id && $branchNames->has($row->branch_id) ? ['id' => (int) $row->branch_id, 'name' => $branchNames[$row->branch_id]] : null,
                'total' => (int) $row->total,
            ])->sortByDesc('total')->values(),
        ];
    }

    /**
     * The latest payroll month: each pay group's run and what it costs, the
     * month before for comparison, and how many runs wait for approval.
     *
     * @return array<string, mixed>
     */
    private function payroll(): array
    {
        $months = PayRun::query()->select('month')->distinct()->orderByDesc('month')->limit(2)->pluck('month');
        $latest = $months->first();

        $runs = $latest === null ? collect() : PayRun::query()->with('payGroup:id,name')->where('month', $latest)->orderBy('id')->get();

        return [
            'month' => $latest,
            'runs' => $runs->map(fn (PayRun $run) => [
                'id' => $run->id,
                'group' => $run->payGroup?->name,
                'period_start' => $run->period_start->toDateString(),
                'period_end' => $run->period_end->toDateString(),
                'status' => $run->status,
            ])->values(),
            'totals' => $this->payTotals($runs),
            'previous_month' => $months->get(1),
            'previous_totals' => $months->count() > 1
                ? $this->payTotals(PayRun::query()->where('month', $months->get(1))->get())
                : null,
            'awaiting_approval' => PayRun::query()->where('status', 'calculated')->count(),
        ];
    }

    /**
     * Each run's totals added up per currency.
     *
     * @param  iterable<PayRun>  $runs
     * @return array<string, array{employees: int, gross: float, net: float, employer_cost: float}>
     */
    private function payTotals(iterable $runs): array
    {
        $sum = [];
        foreach ($runs as $run) {
            foreach ($run->totals ?? [] as $currency => $t) {
                $sum[$currency] ??= ['employees' => 0, 'gross' => 0.0, 'net' => 0.0, 'employer_cost' => 0.0];
                $sum[$currency]['employees'] += (int) ($t['employees'] ?? 0);
                $sum[$currency]['gross'] += (float) ($t['gross'] ?? 0);
                $sum[$currency]['net'] += (float) ($t['net'] ?? 0);
                $sum[$currency]['employer_cost'] += (float) ($t['employer_cost'] ?? 0);
            }
        }

        return $sum;
    }
}
