<?php

namespace App\Services\Attendance;

use App\Models\AttendanceCorrection;
use App\Models\AttendanceEvent;
use App\Models\Company;
use App\Models\Employee;
use Carbon\CarbonImmutable;

/**
 * The corrected day as it would look with a correction's scans added — what
 * the reviewer needs before approving:
 *
 *  - every scan of that work day, the ones already on record and the
 *    requested ones, in time order;
 *  - for each, what the calculation would count it as: the IN or OUT slot it
 *    answers, or "extra" when it answers none (e.g. a requested 06:53 "OUT"
 *    on a 06:00–14:00 shift is too far from the 14:00 OUT to count);
 *  - for a requested one, what the employee said it is.
 *
 * Uses the same pairing as the real calculation (ScanMatcher), so the
 * preview and the approved day agree.
 */
class CorrectionPreview
{
    public function __construct(private readonly AttendanceRecorder $recorder) {}

    /**
     * @return array{
     *     kind: string,
     *     schedule: ?string,
     *     slots: array<int, array{type: string, at: string}>,
     *     scans: array<int, array{at: string, requested: bool, type: ?string, counts_as: string, slot_at: ?string}>
     * }
     */
    public function for(AttendanceCorrection $correction): array
    {
        $employee = Employee::query()->withoutGlobalScopes()->findOrFail($correction->employee_id);
        $company = Company::query()->findOrFail($employee->company_id);
        $date = CarbonImmutable::parse($correction->date)->toDateString();
        $timezone = $company->timezone ?: config('attendance.default_timezone');
        $resolver = ScheduleResolver::around($company, $employee->id, $date, 1, 2);
        $expected = $resolver->resolve($employee->id, $date);
        $start = CarbonImmutable::parse($date, $timezone)->startOfDay();

        // Scans already on record for this work day (a night shift's OUT is the next morning).
        $recorded = AttendanceEvent::query()->withoutGlobalScopes()
            ->whereNull('deleted_at')
            ->where('company_id', $employee->company_id)
            ->where('employee_id', $employee->id)
            ->where('event_time', '>=', $start->subDay()->utc())
            ->where('event_time', '<', $start->addDays(2)->utc())
            ->orderBy('event_time')
            ->get()
            ->filter(fn (AttendanceEvent $event) => $this->recorder->workDateFor($employee, CarbonImmutable::parse($event->event_time), $resolver) === $date)
            ->map(fn (AttendanceEvent $event) => ['at' => CarbonImmutable::parse($event->event_time), 'requested' => false, 'type' => null]);

        // A requested scan already on record at that minute isn't added twice on approval.
        $minutes = $recorded->map(fn (array $scan) => $scan['at']->utc()->format('Y-m-d H:i'))->all();
        $requested = collect($correction->requestedScans())
            ->map(fn (array $scan) => ['at' => CarbonImmutable::instance($scan['at']), 'requested' => true, 'type' => $scan['type']])
            ->reject(fn (array $scan) => in_array($scan['at']->utc()->format('Y-m-d H:i'), $minutes, true));

        $scans = $recorded->concat($requested)->sortBy(fn (array $scan) => $scan['at']->getTimestamp())->values()->all();

        // What each scan counts as: the slot it answers by the schedule, or by
        // pairing order (IN, OUT, IN …) on a day without slots.
        $roles = array_fill(0, count($scans), ['counts_as' => 'extra', 'slot_at' => null]);
        if ($expected->isWork()) {
            $pairing = ScanMatcher::match(array_column($expected->slots, 'at'), array_column($scans, 'at'));
            foreach ($expected->slots as $k => $slot) {
                if ($pairing[$k] !== null) {
                    $roles[$pairing[$k]] = ['counts_as' => $slot['type'], 'slot_at' => $slot['at']->toIso8601String()];
                }
            }
        } else {
            foreach (array_keys($scans) as $i) {
                $roles[$i]['counts_as'] = $i % 2 === 0 ? 'in' : 'out';
            }
        }

        return [
            'kind' => $expected->kind,
            'schedule' => $expected->scheduleName,
            'slots' => array_map(fn (array $slot) => ['type' => $slot['type'], 'at' => $slot['at']->toIso8601String()], $expected->slots),
            'scans' => array_map(fn (array $scan, int $i) => [
                'at' => $scan['at']->setTimezone($timezone)->toIso8601String(),
                'requested' => $scan['requested'],
                'type' => $scan['type'],
                ...$roles[$i],
            ], $scans, array_keys($scans)),
        ];
    }
}
