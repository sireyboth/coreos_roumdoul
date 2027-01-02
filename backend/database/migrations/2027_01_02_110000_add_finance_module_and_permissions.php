<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Support\Facades\DB;

/**
 * The Finance module and its permissions. Off for every company until it is
 * switched on for them. Only company admins get the permissions; an owner
 * hands them to other roles.
 */
return new class extends Migration
{
    private const PERMISSIONS = [
        'customers.view', 'customers.manage', 'finance_items.view', 'finance_items.manage',
        'invoices.view', 'invoices.manage', 'invoices.issue', 'invoices.cancel',
        'invoice_payments.view', 'invoice_payments.manage', 'invoice_payments.reverse',
        'finance_settings.view', 'finance_settings.manage', 'finance_settings.templates', 'finance_reports.view',
    ];

    private const PLATFORM = ['invoice_templates.view', 'invoice_templates.manage'];

    public function up(): void
    {
        DB::table('modules')->insertOrIgnore([
            'code' => 'finance', 'name' => 'Finance', 'description' => 'Customers, invoices and payments received.',
            'created_at' => now(), 'updated_at' => now(),
        ]);

        $admins = DB::table('company_roles')->where('code', 'company-admin')->pluck('id');
        foreach (self::PERMISSIONS as $code) {
            DB::table('company_permissions')->insertOrIgnore(['code' => $code, 'name' => $code, 'created_at' => now(), 'updated_at' => now()]);
            $permission = DB::table('company_permissions')->where('code', $code)->value('id');
            $admins->chunk(500)->each(fn ($ids) => DB::table('company_role_permission')->insertOrIgnore(
                $ids->map(fn ($id) => ['company_role_id' => $id, 'company_permission_id' => $permission, 'created_at' => now()])->all(),
            ));
        }

        foreach (self::PLATFORM as $code) {
            DB::table('platform_permissions')->insertOrIgnore(['code' => $code, 'name' => $code, 'created_at' => now(), 'updated_at' => now()]);
        }
    }

    public function down(): void
    {
        $ids = DB::table('company_permissions')->whereIn('code', self::PERMISSIONS)->pluck('id');
        DB::table('company_role_permission')->whereIn('company_permission_id', $ids)->delete();
        DB::table('company_permissions')->whereIn('id', $ids)->delete();
        DB::table('platform_permissions')->whereIn('code', self::PLATFORM)->delete();
        DB::table('modules')->where('code', 'finance')->delete();
    }
};
