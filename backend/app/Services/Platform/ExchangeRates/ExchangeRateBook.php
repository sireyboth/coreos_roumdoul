<?php

namespace App\Services\Platform\ExchangeRates;

use App\Models\TaxExchangeRate;

/**
 * The official riel-per-dollar rate for tax, one per month. Payroll reads it
 * when a run is calculated; approved runs keep the figure they were paid with.
 */
class ExchangeRateBook
{
    /** @return array<int, array{id: int, month: string, rate: string}> */
    public function all(): array
    {
        return TaxExchangeRate::query()->orderByDesc('month')->get()
            ->map(fn (TaxExchangeRate $rate) => $this->present($rate))
            ->all();
    }

    /** @param  array{month: string, rate: numeric-string|int|float}  $data */
    public function save(TaxExchangeRate $rate, array $data): void
    {
        $rate->fill(['month' => $data['month'], 'rate' => $data['rate']])->save();
    }

    public function delete(TaxExchangeRate $rate): void
    {
        $rate->delete();
    }

    /** @return array{id: int, month: string, rate: string} */
    private function present(TaxExchangeRate $rate): array
    {
        return ['id' => $rate->id, 'month' => $rate->month, 'rate' => number_format((float) $rate->rate, 2, '.', '')];
    }
}
