<?php

namespace App\Models;

use App\Models\Concerns\Auditable;
use App\Models\Concerns\BelongsToCompany;
use Illuminate\Database\Eloquent\Model;

/** A product or service sold often, ready to put on an invoice. Holds no stock. */
class FinanceItem extends Model
{
    use Auditable, BelongsToCompany;

    public const KINDS = ['product', 'service'];

    protected $fillable = ['company_id', 'kind', 'name_en', 'name_km', 'unit', 'unit_price', 'currency', 'taxable', 'is_active'];

    protected $hidden = ['company_id', 'created_at', 'updated_at'];

    protected function casts(): array
    {
        return ['unit_price' => 'decimal:4', 'taxable' => 'boolean', 'is_active' => 'boolean'];
    }
}
