<?php

namespace App\Support;

/**
 * Single source of truth for what a company-scoped role can do. Used both to
 * seed the global permission catalog and to assign permissions to each new
 * company's roles when it's provisioned. Add a resource here once and every
 * company (new and existing, via re-running the seeder) gets it consistently.
 */
class CompanyPermissions
{
    public const RESOURCES = [
        'branches', 'departments', 'teams', 'employees', 'users', 'roles',
        'work_locations', 'work_schedules', 'holidays', 'schedules', 'attendance',
        // An employee's pay. Separate from employees.* on purpose: someone can
        // run the staff list without seeing what anyone earns.
        'salary',
        // Pay runs, payslips and the company's payroll rules. Kept apart from
        // salary.*: salary is one person's pay, payroll is everyone's.
        'payroll',
        // Leave and other requests: .view to send your own, .manage to approve
        // for the branches you cover. leave_policies: leave types and balances.
        'requests', 'leave_policies',
        // Finance. Writing an invoice, giving it its number and cancelling it
        // are separate rights (see EXTRA), and so are money in and money undone.
        'customers', 'finance_items', 'invoices', 'invoice_payments', 'finance_settings',
    ];

    /**
     * Permissions that don't follow the <resource>.view / .manage pattern.
     * "dashboard.view" gates the overview page: staff who only clock in and
     * check their own schedule don't need it.
     * "audit.view" reads the activity log (who changed what, when, where),
     * limited like everything else to the branches the person can see.
     * "payslip_details.view": on their OWN payslip (Profile > My pay), see how
     * each line was worked out, the days behind each deduction and the
     * attendance it came from. Without it they see only lines and amounts.
     * Its own area, not a payroll extra: payroll extras switch on payroll.view,
     * which would open everyone's pay runs.
     * "finance_reports.view": the Finance overview (invoiced, received, owed).
     */
    public const STANDALONE = ['company.manage', 'dashboard.view', 'audit.view', 'payslip_details.view', 'finance_reports.view'];

    /**
     * Extra permissions of a resource, beyond .view and .manage.
     * payroll.approve: approving a pay run is its own right, so HR can prepare
     * runs (payroll.manage) while only a manager signs them off.
     * requests.set_pay: when approving leave, choose which days are paid —
     * apart from requests.manage, so a line manager can't pay their own team.
     * finance_settings.templates: how invoices look, without the tax and numbering rules.
     */
    public const EXTRA = [
        'payroll' => ['payroll.approve'],
        'requests' => ['requests.set_pay'],
        'invoices' => ['invoices.issue', 'invoices.cancel'],
        'invoice_payments' => ['invoice_payments.reverse'],
        'finance_settings' => ['finance_settings.templates'],
    ];

    /**
     * All permission strings that exist, e.g. "branches.view", "branches.manage".
     *
     * @return array<int, string>
     */
    public static function all(): array
    {
        $permissions = self::STANDALONE;

        foreach (self::RESOURCES as $resource) {
            $permissions[] = "{$resource}.view";
            $permissions[] = "{$resource}.manage";
            array_push($permissions, ...(self::EXTRA[$resource] ?? []));
        }

        return $permissions;
    }

    /**
     * The catalog grouped for a checkbox-list UI: one entry per resource plus
     * the standalone "company.manage" permission.
     *
     * @return array<int, array{resource: string, permissions: array<int, string>}>
     */
    public static function grouped(): array
    {
        $groups = [
            ['resource' => 'dashboard', 'permissions' => ['dashboard.view']],
            ['resource' => 'company', 'permissions' => ['company.manage']],
            ['resource' => 'audit', 'permissions' => ['audit.view']],
            ['resource' => 'payslip_details', 'permissions' => ['payslip_details.view']],
            ['resource' => 'finance_reports', 'permissions' => ['finance_reports.view']],
        ];

        foreach (self::RESOURCES as $resource) {
            $groups[] = [
                'resource' => $resource,
                'permissions' => ["{$resource}.view", "{$resource}.manage", ...(self::EXTRA[$resource] ?? [])],
            ];
        }

        return $groups;
    }

    /**
     * Which permissions each default company role gets.
     *
     * @return array<string, array<int, string>>
     */
    public static function forRole(string $role): array
    {
        return match ($role) {
            'company-admin' => self::all(),
            'manager' => [
                'dashboard.view',
                'branches.view',
                'departments.view',
                'teams.view',
                'teams.manage',
                'employees.view',
                'employees.manage',
                'work_locations.view',
                'work_schedules.view',
                'work_schedules.manage',
                'holidays.view',
                'holidays.manage',
                'schedules.view',
                'schedules.manage',
                'attendance.view',
                'attendance.manage',
                'requests.view',
                'requests.manage',
                'payslip_details.view',
            ],
            'employee' => [
                'employees.view',
                'schedules.view',
                'holidays.view',
                'attendance.view',
                'requests.view',
                // Staff see why they were paid what they were; an owner can take it away per role.
                'payslip_details.view',
            ],
            default => [],
        };
    }
}
