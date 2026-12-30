<?php

namespace App\Models;

use App\Models\Concerns\BelongsToCompany;
use Carbon\CarbonInterface;
use Illuminate\Database\Eloquent\Model;

/**
 * Our bill to a company. Deliberately not Auditable: that would put it, with
 * our internal note, into the company's own activity log. InvoiceBook logs it
 * as a platform event instead.
 *
 * The date columns are plain "YYYY-MM-DD" days with no time zone.
 *
 * @property int $amount_cents
 * @property string|null $number
 * @property string $status
 * @property string $due_on
 * @property CarbonInterface $created_at
 */
class PlatformInvoice extends Model
{
    use BelongsToCompany;

    protected $fillable = [
        'company_id',
        'number',
        'amount_cents',
        'currency',
        'period_start',
        'period_end',
        'due_on',
        'status',
        'paid_on',
        'payment_method',
        'void_reason',
        'note',
        'created_by_platform_admin_id',
    ];

    protected function casts(): array
    {
        return ['amount_cents' => 'integer'];
    }
}
