<?php

namespace App\Services\Payroll;

use App\Models\Company;
use App\Models\Payslip;
use App\Models\PayslipLine;
use App\Services\Attendance\MonthlyAttendance;
use Carbon\CarbonImmutable;

/**
 * The days behind each deduction line (late, absent, unpaid leave ...), so a
 * payslip can say when a deduction happened, not only how much.
 *
 * New payslips save the days on their lines when calculated. Payslips made
 * before that (often in approved, locked runs) are filled in when read: the
 * same rule runs again on the attendance of the payslip's days and the rates
 * saved on the payslip, and only its day list is kept. Nothing is written, so
 * a locked run never changes.
 */
class DeductionDays
{
    /** The rules whose lines get a day list. */
    private const TEMPLATES = ['absence', 'unpaid_leave', 'late', 'early_leave', 'unpaid_permission'];

    public function __construct(private readonly PayTemplates $templates) {}

    /**
     * The per-day lists the rules read, from one employee's attendance totals.
     *
     * @param  array<string, mixed>  $attendance  from MonthlyAttendance
     * @return array<string, list<array<string, mixed>>>
     */
    public static function vars(array $attendance, bool $missingScanIsAbsent): array
    {
        return [
            'late_dates' => $attendance['late_dates'] ?? [],
            'early_leave_dates' => $attendance['early_leave_dates'] ?? [],
            'absent_dates' => [
                ...array_map(fn (string $date) => ['date' => $date], $attendance['absent_dates'] ?? []),
                ...($missingScanIsAbsent ? array_map(fn (string $date) => ['date' => $date, 'missing_scan' => true], $attendance['incomplete_dates'] ?? []) : []),
            ],
            'unpaid_leave_dates' => $attendance['unpaid_leave_dates'] ?? [],
            'unpaid_permission_dates' => $attendance['unpaid_permission_dates'] ?? [],
        ];
    }

    /**
     * Adds details.occurrences to the payslip's deduction lines that have none
     * (in memory only). Needs lines, employee and payRun loaded.
     */
    public function fill(Payslip $payslip): void
    {
        $missing = $payslip->lines->filter(fn (PayslipLine $line) => in_array($line->details['template'] ?? null, self::TEMPLATES, true)
            && ! isset($line->details['occurrences']));
        $employed = $payslip->inputs['employed'] ?? null;
        if ($missing->isEmpty() || $payslip->employee === null || $employed === null) {
            return;
        }

        $company = Company::query()->find($payslip->company_id);
        if ($company === null) {
            return;
        }
        $attendance = MonthlyAttendance::for(
            $company, collect([$payslip->employee]), CarbonImmutable::parse($employed['from']), CarbonImmutable::parse($employed['to']),
        )->get($payslip->employee->id);

        // The rates and counts saved on the payslip, so each day costs what it did then.
        $vars = [
            ...($payslip->inputs['variables'] ?? []),
            ...self::vars($attendance, ($payslip->inputs['missing_scan_policy'] ?? null) === 'absent'),
            'late_by_day' => $attendance['late_by_day'],
            'early_leave_by_day' => $attendance['early_leave_by_day'],
        ];

        foreach ($missing as $line) {
            $details = $line->details;
            $result = $this->templates->run($details['template'], $details['params'] ?? [], $vars, $payslip->currency);
            if (isset($result['occurrences'])) {
                $line->details = [...$details, 'occurrences' => $result['occurrences']];
            }
        }
    }
}
