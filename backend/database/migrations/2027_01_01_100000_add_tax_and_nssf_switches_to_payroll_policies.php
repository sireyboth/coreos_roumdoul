<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

/**
 * Whether payroll works out tax on salary and NSSF. Both on by default, so
 * nothing changes for existing companies; a company that handles one outside
 * payroll can switch it off for everyone.
 */
return new class extends Migration
{
    public function up(): void
    {
        Schema::table('payroll_policies', function (Blueprint $table) {
            $table->boolean('calculate_tax')->default(true)->after('enforce_overtime_minimums');
            $table->boolean('calculate_nssf')->default(true)->after('calculate_tax');
        });
    }

    public function down(): void
    {
        Schema::table('payroll_policies', function (Blueprint $table) {
            $table->dropColumn(['calculate_tax', 'calculate_nssf']);
        });
    }
};
