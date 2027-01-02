<?php

namespace App\Models;

use App\Models\Concerns\BelongsToCompany;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

/** One line of an invoice. Written only by InvoiceService, while the invoice is a draft. */
class InvoiceItem extends Model
{
    use BelongsToCompany;

    protected $guarded = ['id'];

    protected $hidden = ['company_id', 'invoice_id', 'created_at', 'updated_at'];

    protected function casts(): array
    {
        return [
            'quantity' => 'decimal:3',
            'unit_price' => 'decimal:4',
            'discount_value' => 'decimal:2',
            'taxable' => 'boolean',
            'gross' => 'decimal:2',
            'discount' => 'decimal:2',
            'total' => 'decimal:2',
        ];
    }

    /** @return BelongsTo<Invoice, $this> */
    public function invoice(): BelongsTo
    {
        return $this->belongsTo(Invoice::class);
    }
}
