<?php

namespace App\Models;

use App\Models\Concerns\Auditable;
use App\Models\Concerns\BelongsToCompany;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\HasMany;

/** Someone the company bills. Shared by all its branches. */
class Customer extends Model
{
    use Auditable, BelongsToCompany;

    public const KINDS = ['company', 'individual'];

    protected $fillable = [
        'company_id', 'kind', 'name_en', 'name_km', 'contact_en', 'contact_km', 'phone', 'email',
        'address_en', 'address_km', 'vat_tin', 'notes', 'is_active', 'created_by',
    ];

    protected $hidden = ['company_id', 'logo_path', 'created_by', 'updated_at'];

    protected function casts(): array
    {
        return ['is_active' => 'boolean'];
    }

    /** @return HasMany<Invoice, $this> */
    public function invoices(): HasMany
    {
        return $this->hasMany(Invoice::class);
    }
}
