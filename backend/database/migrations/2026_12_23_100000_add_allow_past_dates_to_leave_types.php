<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

/**
 * Whether staff may ask for this leave on a day that has already passed.
 * Off by default: leave is asked for ahead. Sick leave is turned on for every
 * existing company, because staff report a sick day afterwards (as they do today).
 * HR recording leave for someone is never held to this.
 */
return new class extends Migration
{
    public function up(): void
    {
        Schema::table('leave_types', function (Blueprint $table) {
            $table->boolean('allow_past_dates')->default(false)->after('min_notice_days');
        });

        DB::table('leave_types')->where('code', 'sick')->update(['allow_past_dates' => true]);
    }

    public function down(): void
    {
        Schema::table('leave_types', function (Blueprint $table) {
            $table->dropColumn('allow_past_dates');
        });
    }
};
