<?php

namespace App\Services\Platform\Dashboard\Rules;

use App\Models\TaxExchangeRate;

/** Last month's payroll is run now; without its official rate, companies fall back to their own. */
class MissingExchangeRate implements Rule
{
    use DescribesCompany;

    public function key(): string
    {
        return 'exchange_rate';
    }

    public function permission(): string
    {
        return 'tax_exchange_rates.view';
    }

    public function items(): array
    {
        $month = now('Asia/Phnom_Penh')->subMonthNoOverflow()->format('Y-m');

        return TaxExchangeRate::query()->where('month', $month)->exists() ? [] : [$this->item(null, ['month' => $month])];
    }
}
