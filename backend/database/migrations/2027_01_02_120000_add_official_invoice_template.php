<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Support\Facades\DB;

/** A fifth invoice design, laid out like a printed Cambodian tax invoice. */
return new class extends Migration
{
    public function up(): void
    {
        DB::table('invoice_templates')->insertOrIgnore([
            'code' => 'official', 'version' => 1, 'name_en' => 'Official', 'name_km' => 'ផ្លូវការ',
            'sort_order' => 5, 'created_at' => now(), 'updated_at' => now(),
        ]);
    }

    public function down(): void
    {
        DB::table('invoice_templates')->where('code', 'official')->delete();
    }
};
