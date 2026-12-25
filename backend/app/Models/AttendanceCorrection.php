<?php

namespace App\Models;

use App\Models\Concerns\Auditable;
use App\Models\Concerns\BelongsToCompany;
use App\Services\AuditLogger;
use Carbon\Carbon;
use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

/**
 * @property array<int, string>|null $requested_scans UTC times
 * @property array<string, string>|null $requested_scan_types "in" | "out", keyed by a time in requested_scans
 */
class AttendanceCorrection extends Model
{
    use Auditable, BelongsToCompany, HasFactory;

    protected $fillable = [
        'company_id',
        'employee_id',
        'session_id',
        'date',
        'requested_by',
        'reason',
        'requested_check_in',
        'requested_check_out',
        'requested_scans',
        'requested_scan_types',
        'status',
        'reviewed_by',
        'reviewed_at',
        'review_notes',
    ];

    protected function casts(): array
    {
        return [
            'date' => 'date',
            'requested_check_in' => 'datetime',
            'requested_check_out' => 'datetime',
            // UTC instants, like requested_check_in/out.
            'requested_scans' => 'array',
            // { "<UTC time as in requested_scans>": "in" | "out" } — what the employee says each scan is.
            'requested_scan_types' => 'array',
            'reviewed_at' => 'datetime',
        ];
    }

    public function employee(): BelongsTo
    {
        return $this->belongsTo(Employee::class);
    }

    /** The same times as ISO strings, for the API (`requested_times`). */
    public function getRequestedTimesAttribute(): array
    {
        return array_map(fn (Carbon $time) => $time->toIso8601String(), $this->requestedTimes());
    }

    /**
     * Each scan with what the employee says it is, for the API
     * (`requested_scan_list`): [{ at, type: "in" | "out" | null }].
     */
    public function getRequestedScanListAttribute(): array
    {
        return array_map(fn (array $scan) => ['at' => $scan['at']->toIso8601String(), 'type' => $scan['type']], $this->requestedScans());
    }

    /**
     * Every scan time this correction asks to add, oldest first. Newer
     * requests list them in requested_scans; older ones only ever had a
     * check-in and/or a check-out.
     *
     * @return array<int, Carbon>
     */
    public function requestedTimes(): array
    {
        return array_column($this->requestedScans(), 'at');
    }

    /**
     * The scans with what the employee says each one is — an IN, an OUT, or
     * null when they didn't say (requests from older app versions). Only a
     * label: the day's calculation still decides from the schedule.
     *
     * @return array<int, array{at: Carbon, type: ?string}>
     */
    public function requestedScans(): array
    {
        if ($this->requested_scans) {
            $types = $this->requested_scan_types ?? [];
            $scans = array_map(fn (string $time) => ['at' => Carbon::parse($time), 'type' => $types[$time] ?? null], $this->requested_scans);
        } else {
            // The old check-in / check-out pair says which is which by itself.
            $scans = array_values(array_filter([
                $this->requested_check_in ? ['at' => $this->requested_check_in, 'type' => 'in'] : null,
                $this->requested_check_out ? ['at' => $this->requested_check_out, 'type' => 'out'] : null,
            ]));
        }

        usort($scans, fn (array $a, array $b) => $a['at']->getTimestamp() <=> $b['at']->getTimestamp());

        return $scans;
    }

    /** The note put on every scan this correction adds, so the scan says where it came from. */
    public function scanNote(): string
    {
        return "Correction #{$this->id}: {$this->reason}";
    }

    /**
     * Records the decision only if the request is still pending, in one
     * conditional UPDATE — so of two managers deciding at the same moment,
     * exactly one wins. Returns false for the one that lost. Audited like a
     * normal update.
     */
    public function decide(string $status, int $reviewerId, ?string $notes): bool
    {
        $changes = ['status' => $status, 'reviewed_by' => $reviewerId, 'reviewed_at' => now(), 'review_notes' => $notes];

        $claimed = static::query()->withoutGlobalScopes()->whereKey($this->getKey())->where('status', 'pending')->update($changes);

        if (! $claimed) {
            return false;
        }

        AuditLogger::record(static::auditEventName('updated'), $this, $changes, beforeData: ['status' => 'pending']);
        $this->refresh();

        return true;
    }

    public function requestedBy(): BelongsTo
    {
        return $this->belongsTo(User::class, 'requested_by');
    }

    public function reviewedBy(): BelongsTo
    {
        return $this->belongsTo(User::class, 'reviewed_by');
    }
}
