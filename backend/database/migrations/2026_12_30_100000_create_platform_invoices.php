<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

/**
 * What our platform team has billed each company, recorded by hand. Nothing
 * here charges anyone, and companies don't see it.
 */
return new class extends Migration
{
    private const CODES = ['billing.view', 'billing.manage'];

    public function up(): void
    {
        Schema::create('platform_invoices', function (Blueprint $table) {
            $table->id();
            $table->foreignId('company_id')->constrained()->restrictOnDelete();
            $table->string('number', 20)->nullable()->unique();
            // Whole cents, like plan_prices: no floating point.
            $table->unsignedBigInteger('amount_cents');
            $table->string('currency', 3)->default('USD');
            $table->date('period_start')->nullable();
            $table->date('period_end')->nullable();
            $table->date('due_on');
            $table->string('status', 10)->default('open');
            $table->date('paid_on')->nullable();
            $table->string('payment_method', 50)->nullable();
            $table->string('void_reason')->nullable();
            $table->string('note')->nullable();
            $table->foreignId('created_by_platform_admin_id')->nullable()->constrained('platform_admins')->nullOnDelete();
            $table->timestamps();

            $table->index(['status', 'due_on']);
        });

        foreach (self::CODES as $code) {
            DB::table('platform_permissions')->insertOrIgnore(['code' => $code, 'name' => $code, 'created_at' => now(), 'updated_at' => now()]);
        }
    }

    public function down(): void
    {
        Schema::dropIfExists('platform_invoices');
        DB::table('platform_permissions')->whereIn('code', self::CODES)->delete();
    }
};
