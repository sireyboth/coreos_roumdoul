<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Support\Facades\DB;

/** The admin app's Team page: seeing and managing platform admins and their roles. */
return new class extends Migration
{
    private const CODES = ['team.view', 'team.manage'];

    public function up(): void
    {
        foreach (self::CODES as $code) {
            DB::table('platform_permissions')->insertOrIgnore(['code' => $code, 'name' => $code, 'created_at' => now(), 'updated_at' => now()]);
        }
    }

    public function down(): void
    {
        DB::table('platform_permissions')->whereIn('code', self::CODES)->delete();
    }
};
