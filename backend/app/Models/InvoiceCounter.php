<?php

namespace App\Models;

use App\Models\Concerns\BelongsToCompany;
use Illuminate\Database\Eloquent\Model;

/**
 * The next invoice number of a company, per year. Only InvoiceNumberer writes it.
 *
 * @property int $next_number
 */
class InvoiceCounter extends Model
{
    use BelongsToCompany;

    protected $fillable = ['company_id', 'year', 'next_number'];

    protected function casts(): array
    {
        return ['year' => 'integer', 'next_number' => 'integer'];
    }
}
