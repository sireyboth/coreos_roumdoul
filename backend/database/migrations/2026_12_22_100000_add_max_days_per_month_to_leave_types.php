<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

/**
 * The most days of one leave type a person may take in a calendar month
 * (e.g. annual leave: at most 2 a month). Null = no monthly limit, so every
 * existing leave type keeps working exactly as before.
 */
return new class extends Migration
{
    public function up(): void
    {
        Schema::table('leave_types', function (Blueprint $table) {
            $table->decimal('max_days_per_month', 6, 2)->nullable()->after('max_days_per_request');
        });
    }

    public function down(): void
    {
        Schema::table('leave_types', function (Blueprint $table) {
            $table->dropColumn('max_days_per_month');
        });
    }
};
