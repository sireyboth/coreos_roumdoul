<?php

namespace App\Models;

use App\Models\Concerns\BelongsToCompany;
use App\Services\Finance\Decimal;
use Carbon\CarbonInterface;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;
use LogicException;

/**
 * A bill to a customer. Not Auditable: InvoiceService and InvoicePaymentService
 * log what people did (issued, cancelled, paid) instead of every column.
 *
 * Once issued, only its payment totals and its cancellation can change; the
 * model itself refuses anything else, whoever asks.
 *
 * @property int $id
 * @property int $company_id
 * @property int|null $branch_id
 * @property string|null $number
 * @property string $type
 * @property string $status
 * @property string $currency
 * @property string $exchange_rate
 * @property string $vat_rate
 * @property string $vat_amount
 * @property string $total
 * @property string $balance
 * @property string $amount_paid
 * @property string $amount_withheld
 * @property CarbonInterface $issue_date
 * @property CarbonInterface $due_date
 * @property CarbonInterface $exchange_rate_date
 * @property CarbonInterface|null $issued_at
 * @property CarbonInterface|null $cancelled_at
 * @property array<string, mixed>|null $snapshot
 */
class Invoice extends Model
{
    use BelongsToCompany;

    public const TYPES = ['vat', 'commercial'];

    public const STATUSES = ['draft', 'issued', 'partly_paid', 'paid', 'cancelled'];

    /** Issued and still owed. */
    public const OPEN = ['issued', 'partly_paid'];

    public const CURRENCIES = ['USD', 'KHR'];

    private const MAY_CHANGE_AFTER_ISSUE = [
        'status', 'amount_paid', 'amount_withheld', 'balance', 'cancelled_at', 'cancelled_by', 'cancel_reason', 'updated_at',
    ];

    protected $guarded = ['id'];

    protected $hidden = ['company_id', 'snapshot', 'client_key'];

    protected function casts(): array
    {
        return [
            'issue_date' => 'date:Y-m-d',
            'due_date' => 'date:Y-m-d',
            'exchange_rate_date' => 'date:Y-m-d',
            'exchange_rate' => 'decimal:2',
            'vat_rate' => 'decimal:2',
            'prices_include_vat' => 'boolean',
            'discount_value' => 'decimal:2',
            'gross' => 'decimal:2',
            'item_discount' => 'decimal:2',
            'subtotal' => 'decimal:2',
            'invoice_discount' => 'decimal:2',
            'vat_amount' => 'decimal:2',
            'total' => 'decimal:2',
            'total_usd' => 'decimal:2',
            'total_khr' => 'decimal:2',
            'amount_paid' => 'decimal:2',
            'amount_withheld' => 'decimal:2',
            'balance' => 'decimal:2',
            'snapshot' => 'array',
            'template_version' => 'integer',
            'issued_at' => 'datetime',
            'cancelled_at' => 'datetime',
        ];
    }

    protected static function booted(): void
    {
        // Someone limited to some branches sees only those branches' invoices.
        static::addGlobalScope('branch_access', function (Builder $builder) {
            $user = auth()->user();
            $branchIds = $user instanceof User ? self::branchesOpenTo($user) : null;

            if ($branchIds !== null) {
                $builder->whereIn($builder->qualifyColumn('branch_id'), $branchIds);
            }
        });

        static::updating(function (Invoice $invoice) {
            if ($invoice->getOriginal('status') !== 'draft' && array_diff(array_keys($invoice->getDirty()), self::MAY_CHANGE_AFTER_ISSUE) !== []) {
                throw new LogicException('An issued invoice cannot be changed.');
            }
        });

        static::deleting(function (Invoice $invoice) {
            if ($invoice->getOriginal('status') !== 'draft') {
                throw new LogicException('An issued invoice cannot be deleted.');
            }
        });
    }

    /**
     * The branches whose invoices this person may use; null = all of them.
     *
     * @return array<int, int>|null
     */
    public static function branchesOpenTo(User $user): ?array
    {
        $membership = $user->membership;

        return $membership instanceof CompanyMembership ? $membership->accessibleBranchIds() : [];
    }

    /** @return HasMany<InvoiceItem, $this> */
    public function items(): HasMany
    {
        return $this->hasMany(InvoiceItem::class)->orderBy('position');
    }

    /** @return HasMany<InvoicePayment, $this> */
    public function payments(): HasMany
    {
        return $this->hasMany(InvoicePayment::class)->orderBy('id');
    }

    /** @return BelongsTo<Customer, $this> */
    public function customer(): BelongsTo
    {
        return $this->belongsTo(Customer::class);
    }

    /** @return BelongsTo<Branch, $this> */
    public function branch(): BelongsTo
    {
        return $this->belongsTo(Branch::class)->withTrashed();
    }

    /** @return BelongsTo<User, $this> */
    public function createdBy(): BelongsTo
    {
        return $this->belongsTo(User::class, 'created_by');
    }

    /** What a cancelled invoice had been paid, and has not been given back: paid, partly_paid or null. */
    public function paidBeforeCancelling(): ?string
    {
        $settled = Decimal::add($this->amount_paid, $this->amount_withheld);

        return match (true) {
            $this->status !== 'cancelled' || Decimal::compare($settled, 0) <= 0 => null,
            Decimal::compare($settled, $this->total) >= 0 => 'paid',
            default => 'partly_paid',
        };
    }

    public function isDraft(): bool
    {
        return $this->status === 'draft';
    }

    /** Still owed after its due date. Worked out, never stored. */
    public function isOverdue(string $today): bool
    {
        return in_array($this->status, self::OPEN, true) && $this->due_date->toDateString() < $today;
    }
}
