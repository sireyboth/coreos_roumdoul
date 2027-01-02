<?php

namespace App\Services\Finance;

use App\Models\FinanceSetting;
use App\Models\Invoice;
use App\Models\InvoiceCounter;
use Illuminate\Validation\ValidationException;

/**
 * Gives out invoice numbers: one sequence per company, restarting each year if
 * the company wants. A number is taken only inside the transaction that issues
 * the invoice, so a failed issue uses none and two at once can't share one.
 */
class InvoiceNumberer
{
    /** Call inside a transaction: the counter stays locked until it commits. */
    public function take(FinanceSetting $settings, int $year): string
    {
        $counter = $this->lock($settings, $year);
        $next = $counter->next_number;

        // After a change of prefix or padding a number may already be taken; skip past it.
        while ($this->used($settings->company_id, $number = $this->format($settings, $year, $next))) {
            $next++;
        }
        $counter->update(['next_number' => $next + 1]);

        return $number;
    }

    /** What the next invoice would be called. A hint for the screen: take() decides. */
    public function preview(FinanceSetting $settings, int $year): string
    {
        return $this->format($settings, $year, $this->next($settings, $year));
    }

    public function next(FinanceSetting $settings, int $year): int
    {
        return (int) (InvoiceCounter::query()->withoutGlobalScope('company')
            ->where('company_id', $settings->company_id)->where('year', $this->key($settings, $year))->value('next_number') ?? 1);
    }

    /** Sets the next number. It can only go up, so no number is ever given twice. */
    public function setNext(FinanceSetting $settings, int $year, int $next): void
    {
        $counter = $this->lock($settings, $year);

        if ($next < $counter->next_number) {
            throw ValidationException::withMessages(['next_number' => [__('The next number can only go up. It is :number now.', ['number' => $counter->next_number])]]);
        }
        $counter->update(['next_number' => $next]);
    }

    /** An old invoice brought its own number. If it follows the company's pattern, new ones carry on after it. */
    public function claim(FinanceSetting $settings, int $year, string $number): void
    {
        $value = preg_match('/(\d{1,9})$/', $number, $match) ? (int) $match[1] : 0;

        if ($value > 0 && $this->format($settings, $year, $value) === $number) {
            $counter = $this->lock($settings, $year);
            $counter->update(['next_number' => max($counter->next_number, $value + 1)]);
        }
    }

    private function lock(FinanceSetting $settings, int $year): InvoiceCounter
    {
        $key = ['company_id' => $settings->company_id, 'year' => $this->key($settings, $year)];
        // Two first invoices at once: the second insert is ignored, then both queue for the row.
        InvoiceCounter::query()->insertOrIgnore([...$key, 'next_number' => 1, 'created_at' => now(), 'updated_at' => now()]);

        return InvoiceCounter::query()->withoutGlobalScope('company')->where($key)->lockForUpdate()->firstOrFail();
    }

    private function key(FinanceSetting $settings, int $year): int
    {
        return $settings->number_yearly ? $year : 0;
    }

    private function format(FinanceSetting $settings, int $year, int $number): string
    {
        return collect([$settings->number_prefix, $settings->number_yearly ? $year : null, str_pad((string) $number, $settings->number_padding, '0', STR_PAD_LEFT)])
            ->filter(fn ($part) => $part !== null && $part !== '')->join('-');
    }

    private function used(int $companyId, string $number): bool
    {
        return Invoice::query()->withoutGlobalScopes()->where('company_id', $companyId)->where('number', $number)->exists();
    }
}
