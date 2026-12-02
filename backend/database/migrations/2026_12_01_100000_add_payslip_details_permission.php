<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Support\Facades\DB;

/**
 * payslip_details.view: seeing the breakdown on your own payslip (how each
 * line was worked out, the days behind each deduction, the attendance it came
 * from) becomes a permission the owner sets per role. Everyone saw it until
 * now, so every existing role keeps it; take it away per role.
 */
return new class extends Migration
{
    public function up(): void
    {
        DB::table('company_permissions')->insertOrIgnore(['code' => 'payslip_details.view', 'name' => 'payslip_details.view', 'created_at' => now(), 'updated_at' => now()]);
        $permission = DB::table('company_permissions')->where('code', 'payslip_details.view')->value('id');

        DB::table('company_roles')->orderBy('id')->pluck('id')->chunk(500)->each(function ($roleIds) use ($permission) {
            DB::table('company_role_permission')->insertOrIgnore($roleIds->map(fn ($roleId) => [
                'company_role_id' => $roleId, 'company_permission_id' => $permission, 'created_at' => now(),
            ])->all());
        });
    }

    public function down(): void
    {
        $id = DB::table('company_permissions')->where('code', 'payslip_details.view')->value('id');
        DB::table('company_role_permission')->where('company_permission_id', $id)->delete();
        DB::table('company_permissions')->where('id', $id)->delete();
    }
};
