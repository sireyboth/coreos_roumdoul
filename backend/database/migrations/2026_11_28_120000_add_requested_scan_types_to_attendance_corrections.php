<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    /**
     * What the employee says each requested scan is: an IN or an OUT, keyed by
     * the scan's UTC time as stored in requested_scans. Null (older requests,
     * older app versions) = not said; the schedule decides, as always.
     */
    public function up(): void
    {
        Schema::table('attendance_corrections', function (Blueprint $table) {
            $table->json('requested_scan_types')->nullable()->after('requested_scans');
        });
    }

    public function down(): void
    {
        Schema::table('attendance_corrections', fn (Blueprint $table) => $table->dropColumn('requested_scan_types'));
    }
};
