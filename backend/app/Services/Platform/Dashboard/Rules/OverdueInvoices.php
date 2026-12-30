<?php

namespace App\Services\Platform\Dashboard\Rules;

use App\Models\PlatformInvoice;
use App\Services\Platform\Billing\InvoiceBook;
use App\Services\Platform\Plans\Money;

class OverdueInvoices implements Rule
{
    use DescribesCompany;

    public function key(): string
    {
        return 'overdue_invoices';
    }

    public function permission(): string
    {
        return 'billing.view';
    }

    public function items(): array
    {
        return PlatformInvoice::query()
            ->where('status', 'open')
            ->where('due_on', '<', InvoiceBook::today())
            ->with('company')
            ->orderBy('due_on')
            ->get()
            ->map(fn (PlatformInvoice $invoice) => $this->item($invoice->company, [
                'number' => $invoice->number,
                'amount' => Money::fromCents($invoice->amount_cents),
                'date' => substr($invoice->due_on, 0, 10),
            ]))
            ->all();
    }
}
