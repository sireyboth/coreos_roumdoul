<?php

namespace App\Services\Finance;

/**
 * Works out an invoice: line discounts, then the invoice discount, then VAT.
 * The one place this is done; every client shows these numbers.
 *
 * Each line is rounded on its own, so the printed lines add up to the printed
 * subtotal. VAT is rounded once, on the taxable part of what is left after the
 * invoice discount (shared over taxable and untaxed lines by their value).
 */
class InvoiceCalculator
{
    /**
     * @param  array<string, mixed>  $invoice  type, currency, exchange_rate, vat_rate, prices_include_vat, discount_type, discount_value, items
     * @return array<string, mixed> the invoice's money columns, plus `items`: gross, discount and total per line
     */
    public function calculate(array $invoice): array
    {
        $currency = (string) $invoice['currency'];
        $round = fn ($value) => Decimal::money($value, $currency);
        $gross = $discounts = $subtotal = $taxable = '0';
        $items = [];

        foreach ($invoice['items'] as $item) {
            $line = $round(Decimal::mul($item['quantity'], $item['unit_price']));
            $off = $this->discount($line, $item['discount_type'] ?? 'percent', $item['discount_value'] ?? 0, $currency);
            $net = $round(Decimal::sub($line, $off));

            $gross = Decimal::add($gross, $line);
            $discounts = Decimal::add($discounts, $off);
            $subtotal = Decimal::add($subtotal, $net);
            if ($item['taxable'] ?? true) {
                $taxable = Decimal::add($taxable, $net);
            }
            $items[] = ['gross' => $line, 'discount' => $off, 'total' => $net];
        }

        $invoiceDiscount = $this->discount($subtotal, $invoice['discount_type'] ?? 'percent', $invoice['discount_value'] ?? 0, $currency);
        $after = Decimal::sub($subtotal, $invoiceDiscount);
        $base = Decimal::div(Decimal::mul($after, $taxable), $subtotal);

        // A commercial invoice shows no VAT at all.
        $rate = $invoice['type'] === 'vat' ? Decimal::of($invoice['vat_rate'] ?? 0) : '0';
        $included = (bool) ($invoice['prices_include_vat'] ?? false);
        $vat = $round(Decimal::div(Decimal::mul($base, $rate), $included ? Decimal::add(100, $rate) : 100));
        $total = $round($included ? $after : Decimal::add($after, $vat));

        return [
            'gross' => $round($gross),
            'item_discount' => $round($discounts),
            'subtotal' => $round($subtotal),
            'invoice_discount' => $invoiceDiscount,
            'vat_amount' => $vat,
            'total' => $total,
            'total_usd' => $this->convert($total, $currency, 'USD', $invoice['exchange_rate']),
            'total_khr' => $this->convert($total, $currency, 'KHR', $invoice['exchange_rate']),
            'items' => $items,
        ];
    }

    /** An amount in another currency. The rate is always riel for one dollar. */
    public function convert(string $amount, string $from, string $to, string|int|float $rate): string
    {
        return Decimal::money(match (true) {
            $from === $to => $amount,
            $to === 'KHR' => Decimal::mul($amount, $rate),
            default => Decimal::div($amount, $rate),
        }, $to);
    }

    /** Never more than the amount it is taken from. */
    private function discount(string $amount, string $type, string|int|float|null $value, string $currency): string
    {
        $off = $type === 'percent' ? Decimal::div(Decimal::mul($amount, $value), 100) : Decimal::of($value);

        return Decimal::min(Decimal::money($off, $currency), Decimal::money($amount, $currency));
    }
}
