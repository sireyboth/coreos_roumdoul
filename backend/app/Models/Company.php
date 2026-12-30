<?php

namespace App\Models;

use App\Services\AuditLogger;
use Carbon\CarbonImmutable;
use Carbon\CarbonInterface;
use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\HasMany;
use Illuminate\Database\Eloquent\Relations\HasManyThrough;
use Illuminate\Database\Eloquent\Relations\HasOne;
use Illuminate\Database\Eloquent\SoftDeletes;

/**
 * report_codes: the company's own look for each day status (App\Support\ReportCodes); null = the defaults.
 *
 * @property CarbonInterface|null $trial_ends_at
 * @property array<string, array{code: string, color: string, text?: string, bold?: bool}>|null $report_codes
 */
class Company extends Model
{
    use HasFactory, SoftDeletes;

    /**
     * Not using the Auditable trait here: a company's own audit log always
     * belongs to itself (company_id = its own id), even for "created", which
     * happens during registration before anyone is logged in to attribute it
     * to. Every other Auditable model can rely on the current user's company.
     */
    protected static function booted(): void
    {
        static::created(fn (self $company) => AuditLogger::record('company.created', $company, $company->getAttributes(), $company->id));
        static::updated(function (self $company) {
            $changes = $company->getChanges();
            unset($changes['updated_at']);

            if (! empty($changes)) {
                AuditLogger::record('company.updated', $company, $changes, $company->id);
            }
        });
        static::deleted(fn (self $company) => AuditLogger::record('company.deleted', $company, [], $company->id));
    }

    protected $fillable = [
        'name',
        'slug',
        'company_code',
        'display_name',
        'email',
        'phone',
        'industry',
        'timezone',
        'country_code',
        'default_currency',
        'status',
        'trial_ends_at',
        'default_rest_days',
        'allow_self_approval',
        'probation_length',
        'probation_unit',
        'probation_reminder_days',
        'late_warning_limit',
        'late_warning_counts_early',
        'report_codes',
    ];

    /** How a probation length is counted. */
    public const PROBATION_UNITS = ['days', 'months'];

    protected function casts(): array
    {
        return [
            'trial_ends_at' => 'datetime',
            'default_rest_days' => 'array',
            'allow_self_approval' => 'boolean',
            'probation_length' => 'integer',
            'probation_reminder_days' => 'integer',
            'late_warning_limit' => 'integer',
            'late_warning_counts_early' => 'boolean',
            'report_codes' => 'array',
        ];
    }

    /**
     * The last day of probation for someone starting on $hireDate, using the
     * company's default length: 3 months from 1 Oct ends on 31 Dec, 60 days
     * from 1 Oct ends on 29 Nov. Null without a hire date or with a length of 0.
     */
    public function probationEndFor(\DateTimeInterface|string|null $hireDate): ?CarbonImmutable
    {
        if (! $hireDate || ! $this->probation_length) {
            return null;
        }

        $start = CarbonImmutable::parse($hireDate)->startOfDay();
        $end = $this->probation_unit === 'days'
            ? $start->addDays($this->probation_length)
            : $start->addMonthsNoOverflow($this->probation_length);

        return $end->subDay();
    }

    public function memberships(): HasMany
    {
        return $this->hasMany(CompanyMembership::class);
    }

    public function roles(): HasMany
    {
        return $this->hasMany(CompanyRole::class);
    }

    /** @return HasManyThrough<User, CompanyMembership, $this> */
    public function users(): HasManyThrough
    {
        return $this->hasManyThrough(
            User::class,
            CompanyMembership::class,
            'company_id',
            'id',
            'id',
            'user_id',
        );
    }

    public function branches(): HasMany
    {
        return $this->hasMany(Branch::class);
    }

    public function departments(): HasMany
    {
        return $this->hasMany(Department::class);
    }

    public function teams(): HasMany
    {
        return $this->hasMany(Team::class);
    }

    public function employees(): HasMany
    {
        return $this->hasMany(Employee::class);
    }

    /** @return HasOne<Subscription, $this> */
    public function subscription(): HasOne
    {
        return $this->hasOne(Subscription::class)->latestOfMany();
    }

    public function moduleEntitlements(): HasMany
    {
        return $this->hasMany(CompanyModuleEntitlement::class);
    }

    public function usageRecords(): HasMany
    {
        return $this->hasMany(UsageRecord::class);
    }

    public function supportAccessSessions(): HasMany
    {
        return $this->hasMany(SupportAccessSession::class);
    }

    public function workLocations(): HasMany
    {
        return $this->hasMany(WorkLocation::class);
    }

    public function workSchedules(): HasMany
    {
        return $this->hasMany(WorkSchedule::class);
    }

    public function holidays(): HasMany
    {
        return $this->hasMany(Holiday::class);
    }

    public function schedules(): HasMany
    {
        return $this->hasMany(Schedule::class);
    }

    /**
     * Modules this company can currently use: an explicit entitlement row
     * always wins, otherwise it falls back to whatever the active plan grants.
     * A time-boxed override (starts_at/ends_at) only wins while "now" is
     * inside that window — outside it, the override is ignored entirely and
     * access falls back to the plan, rather than staying stuck on forever.
     */
    public function hasModule(string $moduleKey): bool
    {
        $module = Module::query()->where('code', $moduleKey)->first();

        if (! $module) {
            return false;
        }

        $override = $this->moduleEntitlements()->where('module_id', $module->id)->first();

        if ($override && $this->entitlementIsActive($override)) {
            return $override->is_enabled;
        }

        return $this->subscription
            ?->plan
            ?->modules()
            ->where('modules.id', $module->id)
            ->exists() ?? false;
    }

    /**
     * Whether each active module is on for this company, in a fixed number of
     * queries no matter how many modules exist. Same rules as hasModule():
     * a currently-active override wins, otherwise the plan decides. Used by
     * /me, which every page waits on.
     *
     * @return array<string, bool> module code => enabled
     */
    public function moduleAccess(): array
    {
        $modules = Module::query()->where('status', 'active')->get();

        $overrides = $this->moduleEntitlements()->orderBy('id')->get()->groupBy('module_id')->map->first();
        $planModuleIds = $this->subscription?->plan?->modules()->pluck('modules.id')->flip() ?? collect();

        return $modules->mapWithKeys(function (Module $module) use ($overrides, $planModuleIds) {
            $override = $overrides->get($module->id);

            $enabled = $override && $this->entitlementIsActive($override)
                ? (bool) $override->is_enabled
                : $planModuleIds->has($module->id);

            return [$module->code => $enabled];
        })->all();
    }

    private function entitlementIsActive(CompanyModuleEntitlement $entitlement): bool
    {
        $now = now();

        if ($entitlement->starts_at && $now->lt($entitlement->starts_at)) {
            return false;
        }

        if ($entitlement->ends_at && $now->gt($entitlement->ends_at)) {
            return false;
        }

        return true;
    }

    /**
     * A trial that has run past its own end date but was never explicitly
     * moved to active/suspended/cancelled by a platform admin — access is
     * cut the same way a suspended company's is.
     */
    public function isTrialExpired(): bool
    {
        return $this->status === 'trial'
            && $this->trial_ends_at !== null
            && $this->trial_ends_at->isPast();
    }

    /**
     * Plan limits are null = unlimited. Used to stop a company adding more
     * branches/employees than their plan allows before it becomes a billing
     * dispute instead of a validation error.
     */
    public function hasReachedBranchLimit(): bool
    {
        $limit = $this->subscription?->plan?->max_branches;

        return $limit !== null && $this->branchCount() >= $limit;
    }

    public function hasReachedEmployeeLimit(): bool
    {
        $limit = $this->subscription?->plan?->max_employees;

        return $limit !== null && $this->employeeCount() >= $limit;
    }

    public function branchCount(): int
    {
        return $this->branches()->count();
    }

    /**
     * The company's real headcount. Skips the branch-access filter: a
     * manager restricted to one branch must not see (and be limited by) a
     * smaller number than the plan is actually billed on.
     */
    public function employeeCount(): int
    {
        return $this->employees()->withoutGlobalScope('branch_access')->count();
    }
}
