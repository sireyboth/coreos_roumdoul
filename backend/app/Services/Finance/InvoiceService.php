<?php

namespace App\Services\Finance;

use App\Models\Customer;
use App\Models\FinanceItem;
use App\Models\Invoice;
use App\Models\User;
use App\Services\AuditLogger;
use Illuminate\Database\UniqueConstraintViolationException;
use Illuminate\Support\Arr;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;
use Illuminate\Validation\ValidationException;

/**
 * An invoice's life: draft → issued → (paid, see InvoicePaymentService) or
 * cancelled. Anything that needs an invoice, a future POS sale included, should
 * come through saveDraft() and issue().
 */
class InvoiceService
{
    /** Well inside the money columns, in either currency. */
    private const MAX_TOTAL = '99999999999';

    public function __construct(
        private InvoiceCalculator $calculator,
        private InvoiceNumberer $numbers,
        private InvoiceDocument $document,
        private FinanceSettings $settings,
    ) {}

    /**
     * Creates a draft, or replaces one. $data is validated already (InvoiceRequest);
     * records it names are looked up inside the user's company here.
     *
     * @param  array<string, mixed>  $data
     */
    public function saveDraft(User $user, array $data, ?Invoice $invoice = null): Invoice
    {
        // The same "create" sent twice (a double click, a retry): give back the first.
        if (! $invoice && ! empty($data['client_key']) && $same = Invoice::query()->where('client_key', $data['client_key'])->first()) {
            return $same;
        }

        $current = $invoice?->customer_id;
        $customer = Customer::query()->where(fn ($q) => $q->where('is_active', true)->orWhere('id', $current))->find($data['customer_id'])
            ?? throw ValidationException::withMessages(['customer_id' => [__('Choose a customer.')]]);
        $this->checkItems($data['items']);
        $money = $this->calculator->calculate($data);
        if (Decimal::compare($money['gross'], self::MAX_TOTAL) > 0) {
            throw ValidationException::withMessages(['items' => [__('The total is too large.')]]);
        }

        $save = fn () => DB::transaction(function () use ($user, $data, $invoice, $customer, $money) {
            if ($invoice) {
                $invoice = $this->lock($invoice);
                $this->assertDraft($invoice);
            }

            $values = [
                ...Arr::except($data, ['items', 'client_key']),
                ...Arr::except($money, ['items']),
                'customer_id' => $customer->id,
                'vat_rate' => $data['type'] === 'vat' ? $data['vat_rate'] : 0,
                'balance' => $money['total'],
            ];
            $new = ! $invoice;
            if ($new) {
                $invoice = Invoice::query()->create([...$values, 'company_id' => $user->company_id, 'status' => 'draft', 'client_key' => $data['client_key'] ?? null, 'created_by' => $user->id]);
            } else {
                $invoice->update($values);
                $invoice->items()->delete();
            }

            foreach ($data['items'] as $i => $item) {
                $invoice->items()->create([
                    ...Arr::only($item, ['finance_item_id', 'description', 'description_km', 'quantity', 'unit', 'unit_price', 'discount_type', 'discount_value', 'taxable']),
                    ...$money['items'][$i],
                    'company_id' => $invoice->company_id,
                    'position' => $i + 1,
                ]);
            }
            $this->log($new ? 'invoice.created' : 'invoice.updated', $invoice);

            return $invoice;
        });

        try {
            return $save();
        } catch (UniqueConstraintViolationException $e) {
            // Two identical requests at the very same moment: the other one won.
            return Invoice::query()->where('client_key', $data['client_key'] ?? null)->first() ?? throw $e;
        }
    }

    public function deleteDraft(Invoice $invoice): void
    {
        DB::transaction(function () use ($invoice) {
            $invoice = $this->lock($invoice);
            $this->assertDraft($invoice);
            $this->log('invoice.deleted', $invoice);
            $invoice->delete();
        });
    }

    /**
     * Recalculates, takes the next number and freezes the invoice, all or nothing.
     * $number: only for an old invoice that already has one (InvoiceImporter).
     */
    public function issue(User $user, Invoice $invoice, ?string $number = null, ?string $reason = null): Invoice
    {
        return DB::transaction(function () use ($user, $invoice, $number, $reason) {
            $invoice = $this->lock($invoice);
            $this->assertDraft($invoice);
            $invoice->load(['items', 'customer']);

            $money = $this->calculator->calculate([...$invoice->getAttributes(), 'items' => $invoice->items->map->getAttributes()->all()]);
            if (Decimal::compare($money['total'], 0) <= 0) {
                throw ValidationException::withMessages(['items' => [__('The total must be more than zero.')]]);
            }

            $settings = $this->settings->for($this->settings->company($user));
            $template = $this->settings->template($settings);
            $year = (int) $invoice->issue_date->format('Y');
            if ($number !== null) {
                $this->numbers->claim($settings, $year, $number);
            }
            $invoice->fill([
                ...Arr::except($money, ['items']),
                'balance' => $money['total'],
                'number' => $number ?? $this->numbers->take($settings, $year),
                'link_token' => Str::random(32),
                'template_code' => $template->code,
                'template_version' => $template->version,
                'issued_at' => now(),
                'issued_by' => $user->id,
                'status' => 'issued',
            ]);
            $invoice->snapshot = $this->document->data($invoice, $settings);
            $invoice->save();
            $this->log('invoice.issued', $invoice, $reason);

            return $invoice;
        });
    }

    public function cancel(User $user, Invoice $invoice, string $reason): Invoice
    {
        return DB::transaction(function () use ($user, $invoice, $reason) {
            $invoice = $this->lock($invoice);

            if ($invoice->isDraft() || $invoice->status === 'cancelled') {
                throw ValidationException::withMessages(['invoice' => [__('Only an issued invoice can be cancelled.')]]);
            }
            if (Decimal::compare(Decimal::add($invoice->amount_paid, $invoice->amount_withheld), 0) !== 0) {
                throw ValidationException::withMessages(['invoice' => [__('This invoice has payments. Reverse them first, then cancel it.')]]);
            }

            $invoice->update(['status' => 'cancelled', 'balance' => 0, 'cancelled_at' => now(), 'cancelled_by' => $user->id, 'cancel_reason' => $reason]);
            $this->log('invoice.cancelled', $invoice, $reason);

            return $invoice;
        });
    }

    /** Everything that changes an invoice queues here, so two people can't act on it at once. */
    public function lock(Invoice $invoice): Invoice
    {
        return Invoice::query()->whereKey($invoice->id)->lockForUpdate()->firstOrFail();
    }

    private function assertDraft(Invoice $invoice): void
    {
        if (! $invoice->isDraft()) {
            throw ValidationException::withMessages(['invoice' => [__('This invoice is already issued, so it can\'t be changed or deleted.')]]);
        }
    }

    /** @param  array<int, array<string, mixed>>  $items */
    private function checkItems(array $items): void
    {
        $ids = collect($items)->pluck('finance_item_id')->filter()->unique();

        if ($ids->isNotEmpty() && FinanceItem::query()->whereIn('id', $ids)->count() !== $ids->count()) {
            throw ValidationException::withMessages(['items' => [__('A product or service on this invoice no longer exists.')]]);
        }
    }

    private function log(string $event, Invoice $invoice, ?string $reason = null): void
    {
        AuditLogger::record($event, $invoice, [
            ...$invoice->only(['number', 'type', 'status', 'currency', 'total', 'customer_id']),
            'issue_date' => $invoice->issue_date->toDateString(),
            'due_date' => $invoice->due_date->toDateString(),
        ], reason: $reason);
    }
}
