<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

/**
 * Finance module: a company bills its own customers. (platform_invoices, on
 * the admin side, is something else: our bills to the companies.)
 *
 * An issued invoice never changes: `snapshot` holds everything it was printed
 * with, and template_code + template_version say which design drew it.
 * Payments are never edited or deleted either; a reversal is its own row.
 */
return new class extends Migration
{
    public function up(): void
    {
        // Platform-owned: the designs companies choose from. The design itself is code
        // (resources/views/invoices); this row names it, orders it and shows or hides it.
        Schema::create('invoice_templates', function (Blueprint $table) {
            $table->id();
            $table->string('code', 40)->unique();
            $table->unsignedSmallInteger('version')->default(1);
            $table->string('name_en', 80);
            $table->string('name_km', 80);
            $table->boolean('is_active')->default(true);
            $table->unsignedSmallInteger('sort_order')->default(0);
            $table->timestamps();
        });

        Schema::create('finance_settings', function (Blueprint $table) {
            $table->id();
            $table->foreignId('company_id')->unique()->constrained()->cascadeOnDelete();
            // Who the invoice is from.
            $table->string('name_en')->nullable();
            $table->string('name_km')->nullable();
            $table->string('address_en', 500)->nullable();
            $table->string('address_km', 500)->nullable();
            $table->string('phone', 50)->nullable();
            $table->string('email')->nullable();
            $table->string('vat_tin', 50)->nullable();
            $table->string('logo_path')->nullable();
            // Defaults for a new invoice.
            $table->string('default_currency', 3)->default('USD');
            $table->decimal('default_exchange_rate', 10, 2)->nullable();
            $table->decimal('vat_rate', 5, 2)->default(10);
            $table->unsignedSmallInteger('due_days')->default(14);
            $table->string('payment_terms', 500)->nullable();
            $table->string('notes', 1000)->nullable();
            // Numbering.
            $table->string('number_prefix', 12)->default('INV');
            $table->unsignedTinyInteger('number_padding')->default(4);
            $table->boolean('number_yearly')->default(true);
            // Look.
            $table->string('template_code', 40)->default('classic');
            $table->string('accent', 7)->default('#4338ca');
            $table->string('language', 4)->default('both');
            $table->json('hidden_fields')->nullable();
            $table->timestamps();
        });

        // The next number, per company and year (year 0 = numbering that never restarts).
        Schema::create('invoice_counters', function (Blueprint $table) {
            $table->id();
            $table->foreignId('company_id')->constrained()->cascadeOnDelete();
            $table->unsignedSmallInteger('year');
            $table->unsignedInteger('next_number')->default(1);
            $table->timestamps();
            $table->unique(['company_id', 'year']);
        });

        Schema::create('customers', function (Blueprint $table) {
            $table->id();
            $table->foreignId('company_id')->constrained()->cascadeOnDelete();
            $table->string('kind', 12)->default('company');
            $table->string('name_en')->nullable();
            $table->string('name_km')->nullable();
            $table->string('contact_en')->nullable();
            $table->string('contact_km')->nullable();
            $table->string('phone', 50)->nullable();
            $table->string('email')->nullable();
            $table->string('address_en', 500)->nullable();
            $table->string('address_km', 500)->nullable();
            $table->string('vat_tin', 50)->nullable();
            $table->string('logo_path')->nullable();
            $table->text('notes')->nullable();
            $table->boolean('is_active')->default(true);
            $table->foreignId('created_by')->nullable()->constrained('users')->nullOnDelete();
            $table->timestamps();
            $table->index(['company_id', 'is_active']);
        });

        // Things sold often, picked onto an invoice. No stock here: that is Inventory's job.
        Schema::create('finance_items', function (Blueprint $table) {
            $table->id();
            $table->foreignId('company_id')->constrained()->cascadeOnDelete();
            $table->string('kind', 12)->default('product');
            $table->string('name_en')->nullable();
            $table->string('name_km')->nullable();
            $table->string('unit', 30)->nullable();
            $table->decimal('unit_price', 16, 4);
            $table->string('currency', 3)->default('USD');
            $table->boolean('taxable')->default(true);
            $table->boolean('is_active')->default(true);
            $table->timestamps();
            $table->index(['company_id', 'is_active']);
        });

        Schema::create('invoices', function (Blueprint $table) {
            $table->id();
            $table->foreignId('company_id')->constrained()->cascadeOnDelete();
            // Null = the whole company; only people who can see every branch see those.
            $table->foreignId('branch_id')->nullable()->constrained();
            $table->foreignId('customer_id')->constrained();
            $table->string('number', 40)->nullable();
            $table->string('type', 12);
            $table->string('status', 12)->default('draft');
            $table->date('issue_date');
            $table->date('due_date');
            $table->string('currency', 3);
            $table->decimal('exchange_rate', 10, 2);
            $table->date('exchange_rate_date');
            $table->decimal('vat_rate', 5, 2)->default(0);
            $table->boolean('prices_include_vat')->default(false);
            $table->string('discount_type', 8)->default('percent');
            $table->decimal('discount_value', 16, 2)->default(0);
            $table->string('description', 500)->nullable();
            $table->string('payment_terms', 500)->nullable();
            $table->string('notes', 1000)->nullable();
            // Worked out by InvoiceCalculator, in the invoice's own currency.
            $table->decimal('gross', 16, 2)->default(0);
            $table->decimal('item_discount', 16, 2)->default(0);
            $table->decimal('subtotal', 16, 2)->default(0);
            $table->decimal('invoice_discount', 16, 2)->default(0);
            $table->decimal('vat_amount', 16, 2)->default(0);
            $table->decimal('total', 16, 2)->default(0);
            $table->decimal('total_usd', 16, 2)->default(0);
            $table->decimal('total_khr', 18, 2)->default(0);
            // Kept up to date by InvoicePaymentService from the payment rows.
            $table->decimal('amount_paid', 16, 2)->default(0);
            $table->decimal('amount_withheld', 16, 2)->default(0);
            $table->decimal('balance', 16, 2)->default(0);
            $table->json('snapshot')->nullable();
            $table->string('template_code', 40)->nullable();
            $table->unsignedSmallInteger('template_version')->nullable();
            // In the printed QR link, so a link can't be guessed from a number.
            $table->string('link_token', 40)->nullable()->unique();
            // Sent by the client when creating: the same request twice makes one invoice.
            $table->string('client_key', 64)->nullable();
            $table->timestamp('issued_at')->nullable();
            $table->foreignId('issued_by')->nullable()->constrained('users')->nullOnDelete();
            $table->timestamp('cancelled_at')->nullable();
            $table->foreignId('cancelled_by')->nullable()->constrained('users')->nullOnDelete();
            $table->string('cancel_reason', 500)->nullable();
            $table->foreignId('created_by')->nullable()->constrained('users')->nullOnDelete();
            $table->timestamps();
            $table->unique(['company_id', 'number']);
            $table->unique(['company_id', 'client_key']);
            $table->index(['company_id', 'status', 'due_date']);
            $table->index(['company_id', 'issue_date']);
            $table->index(['company_id', 'customer_id']);
        });

        Schema::create('invoice_items', function (Blueprint $table) {
            $table->id();
            $table->foreignId('company_id')->constrained()->cascadeOnDelete();
            $table->foreignId('invoice_id')->constrained()->cascadeOnDelete();
            $table->foreignId('finance_item_id')->nullable()->constrained()->nullOnDelete();
            $table->unsignedSmallInteger('position');
            $table->string('description', 500)->nullable();
            $table->string('description_km', 500)->nullable();
            $table->decimal('quantity', 14, 3);
            $table->string('unit', 30)->nullable();
            $table->decimal('unit_price', 16, 4);
            $table->string('discount_type', 8)->default('percent');
            $table->decimal('discount_value', 16, 2)->default(0);
            $table->boolean('taxable')->default(true);
            $table->decimal('gross', 16, 2);
            $table->decimal('discount', 16, 2);
            $table->decimal('total', 16, 2);
            $table->timestamps();
            $table->index(['invoice_id', 'position']);
        });

        Schema::create('invoice_payments', function (Blueprint $table) {
            $table->id();
            $table->foreignId('company_id')->constrained()->cascadeOnDelete();
            $table->foreignId('invoice_id')->constrained();
            // A reversal points at the payment it undoes, with the same amounts below zero.
            // Unique: a payment can only be reversed once.
            $table->foreignId('reverses_id')->nullable()->unique()->constrained('invoice_payments');
            $table->date('paid_on');
            $table->string('method', 16);
            // What was handed over, in its own currency…
            $table->string('currency', 3);
            $table->decimal('amount', 18, 2);
            $table->decimal('exchange_rate', 10, 2);
            // …and what that is worth in the invoice's currency.
            $table->decimal('applied_amount', 16, 2);
            // Tax the customer kept back to pay themselves: settles the invoice, but isn't money received.
            $table->decimal('withheld_amount', 16, 2)->default(0);
            $table->string('reference', 100)->nullable();
            $table->string('received_by', 120)->nullable();
            $table->string('notes', 500)->nullable();
            $table->string('reason', 500)->nullable();
            $table->string('client_key', 64)->nullable();
            $table->foreignId('created_by')->nullable()->constrained('users')->nullOnDelete();
            $table->timestamps();
            $table->unique(['company_id', 'client_key']);
            $table->index(['company_id', 'paid_on']);
        });

        foreach ([['classic', 'Classic', 'បុរាណ'], ['modern', 'Modern', 'ទំនើប'], ['minimal', 'Minimal', 'សាមញ្ញ'], ['mart', 'Mart receipt (80 mm)', 'បង្កាន់ដៃហាង (80 មម)']] as $i => [$code, $en, $km]) {
            DB::table('invoice_templates')->insert(['code' => $code, 'version' => 1, 'name_en' => $en, 'name_km' => $km, 'sort_order' => $i + 1, 'created_at' => now(), 'updated_at' => now()]);
        }
    }

    public function down(): void
    {
        foreach (['invoice_payments', 'invoice_items', 'invoices', 'finance_items', 'customers', 'invoice_counters', 'finance_settings', 'invoice_templates'] as $table) {
            Schema::dropIfExists($table);
        }
    }
};
