<?php

namespace App\Services\Platform\Plans;

/** Plan prices are whole cents. Converted with integers only: floats would lose cents. */
class Money
{
    /** What a price may look like when typed: 49, 49.5 or 49.00. */
    public const PATTERN = '/^\d{1,7}(\.\d{1,2})?$/';

    public static function toCents(string $amount): int
    {
        [$whole, $fraction] = explode('.', $amount) + [1 => ''];

        return (int) $whole * 100 + (int) str_pad($fraction, 2, '0');
    }

    public static function fromCents(int $cents): string
    {
        return sprintf('%d.%02d', intdiv($cents, 100), $cents % 100);
    }
}
