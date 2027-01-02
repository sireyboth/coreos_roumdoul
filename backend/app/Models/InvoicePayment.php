<?php

namespace App\Models;

use App\Models\Concerns\BelongsToCompany;
use Carbon\CarbonInterface;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasOne;
use LogicException;

/**
 * Money received for an invoice, or the reversal of such a payment (reverses_id
 * set, amounts below zero). Rows are only ever added.
 *
 * @property CarbonInterface $paid_on
 * @property string $applied_amount
 * @property string $withheld_amount
 */
class InvoicePayment extends Model
{
    use BelongsToCompany;

    public const METHODS = ['cash', 'bank_transfer', 'khqr'];

    protected $guarded = ['id'];

    protected $hidden = ['company_id', 'client_key'];

    protected function casts(): array
    {
        return [
            'paid_on' => 'date:Y-m-d',
            'amount' => 'decimal:2',
            'exchange_rate' => 'decimal:2',
            'applied_amount' => 'decimal:2',
            'withheld_amount' => 'decimal:2',
        ];
    }

    protected static function booted(): void
    {
        static::updating(fn () => throw new LogicException('A payment cannot be changed. Reverse it instead.'));
        static::deleting(fn () => throw new LogicException('A payment cannot be deleted. Reverse it instead.'));
    }

    /** @return BelongsTo<Invoice, $this> */
    public function invoice(): BelongsTo
    {
        return $this->belongsTo(Invoice::class);
    }

    /** @return HasOne<InvoicePayment, $this> */
    public function reversal(): HasOne
    {
        return $this->hasOne(self::class, 'reverses_id');
    }

    /** @return BelongsTo<User, $this> */
    public function createdBy(): BelongsTo
    {
        return $this->belongsTo(User::class, 'created_by');
    }
}
