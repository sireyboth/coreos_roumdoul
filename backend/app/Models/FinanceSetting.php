<?php

namespace App\Models;

use App\Models\Concerns\Auditable;
use App\Models\Concerns\BelongsToCompany;
use Illuminate\Database\Eloquent\Model;

/**
 * One per company: who its invoices are from, the defaults for a new one, how
 * they are numbered and how they look. Read it through FinanceSettings::for().
 *
 * @property array<int, string>|null $hidden_fields
 */
class FinanceSetting extends Model
{
    use Auditable, BelongsToCompany;

    /** What a company may leave off its invoices. Number, date, items and total always show. */
    public const FIELDS = [
        'logo', 'seller_address', 'seller_contact', 'seller_tin',
        'customer', 'customer_address', 'customer_phone', 'customer_tin',
        'khmer_date', 'due_date', 'unit', 'item_discount', 'second_currency', 'exchange_rate',
        'terms', 'notes', 'signatures', 'barcode', 'qr',
    ];

    public const LANGUAGES = ['both', 'km', 'en'];

    protected $fillable = [
        'company_id', 'name_en', 'name_km', 'address_en', 'address_km', 'phone', 'email', 'vat_tin',
        'default_currency', 'default_exchange_rate', 'vat_rate', 'due_days', 'payment_terms', 'notes',
        'number_prefix', 'number_padding', 'number_yearly', 'template_code', 'accent', 'language', 'hidden_fields',
    ];

    protected $hidden = ['company_id', 'logo_path', 'created_at', 'updated_at'];

    protected function casts(): array
    {
        return [
            'default_exchange_rate' => 'decimal:2',
            'vat_rate' => 'decimal:2',
            'due_days' => 'integer',
            'number_padding' => 'integer',
            'number_yearly' => 'boolean',
            'hidden_fields' => 'array',
        ];
    }
}
