<?php

namespace App\Services\Finance;

/**
 * Exact money maths on decimal strings. Payroll's Money works on floats; an
 * invoice has to add up to the cent, every time, so nothing here is a float.
 */
final class Decimal
{
    /** Extra digits kept while working, before the one rounding at the end. */
    private const SCALE = 12;

    /** @return numeric-string */
    public static function of(string|int|float|null $value): string
    {
        $value = is_float($value) ? sprintf('%.'.self::SCALE.'F', $value) : trim((string) $value);

        return is_numeric($value) && ! str_contains(strtolower($value), 'e') ? $value : '0';
    }

    /** @return numeric-string */
    public static function add(string|int|float|null ...$values): string
    {
        return array_reduce($values, fn (string $sum, $value) => bcadd(self::of($sum), self::of($value), self::SCALE), '0');
    }

    /** @return numeric-string */
    public static function sub(string|int|float|null $a, string|int|float|null $b): string
    {
        return bcsub(self::of($a), self::of($b), self::SCALE);
    }

    /** @return numeric-string */
    public static function mul(string|int|float|null $a, string|int|float|null $b): string
    {
        return bcmul(self::of($a), self::of($b), self::SCALE);
    }

    /** Dividing by zero gives zero: a missing rate is caught by validation, not here. @return numeric-string */
    public static function div(string|int|float|null $a, string|int|float|null $b): string
    {
        return bccomp(self::of($b), '0', self::SCALE) === 0 ? '0' : bcdiv(self::of($a), self::of($b), self::SCALE);
    }

    public static function compare(string|int|float|null $a, string|int|float|null $b): int
    {
        return bccomp(self::of($a), self::of($b), self::SCALE);
    }

    /** @return numeric-string */
    public static function min(string $a, string $b): string
    {
        return self::of(self::compare($a, $b) <= 0 ? $a : $b);
    }

    /** Dollars to the cent, riel to the whole riel. */
    public static function places(string $currency): int
    {
        return $currency === 'KHR' ? 0 : 2;
    }

    /** Halves round away from zero. Always two decimals, as the columns hold: "12.50", "4050.00". @return numeric-string */
    public static function money(string|int|float|null $value, string $currency): string
    {
        $places = self::places($currency);
        $value = self::of($value);
        $half = '0.'.str_repeat('0', $places).'5';
        $rounded = bccomp($value, '0', self::SCALE) < 0 ? bcsub($value, $half, $places) : bcadd($value, $half, $places);

        return bcadd($rounded, '0', 2);
    }

    /** As printed: "$1,234.50", "1,234,500 ៛". */
    public static function format(string|int|float|null $value, string $currency): string
    {
        $value = self::money($value, $currency);
        $minus = str_starts_with($value, '-') ? '-' : '';
        [$whole, $cents] = explode('.', ltrim($value, '-'));
        $whole = (string) preg_replace('/\B(?=(\d{3})+$)/', ',', $whole);

        return $currency === 'KHR' ? "{$minus}{$whole} ៛" : "{$minus}\${$whole}.{$cents}";
    }

    /** A number without trailing zeros: "2", "1.5", "0.0417". */
    public static function plain(string|int|float|null $value): string
    {
        $value = self::of($value);

        return str_contains($value, '.') ? rtrim(rtrim($value, '0'), '.') : $value;
    }
}
