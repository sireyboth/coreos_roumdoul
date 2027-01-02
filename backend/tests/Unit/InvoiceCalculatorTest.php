<?php

namespace Tests\Unit;

use App\Services\Finance\Code128;
use App\Services\Finance\Decimal;
use App\Services\Finance\InvoiceCalculator;
use App\Services\Finance\InvoiceDocument;
use PHPUnit\Framework\TestCase;

class InvoiceCalculatorTest extends TestCase
{
    /** @param  array<string, mixed>  $changes */
    private function calculate(array $items, array $changes = []): array
    {
        return (new InvoiceCalculator)->calculate([
            'type' => 'vat', 'currency' => 'USD', 'exchange_rate' => '4100', 'vat_rate' => '10', 'prices_include_vat' => false,
            'discount_type' => 'percent', 'discount_value' => '0', ...$changes,
            'items' => array_map(fn ($item) => ['discount_type' => 'percent', 'discount_value' => 0, 'taxable' => true, ...$item], $items),
        ]);
    }

    public function test_discounts_come_off_before_vat_and_both_currencies_are_given(): void
    {
        $result = $this->calculate([
            ['quantity' => '2', 'unit_price' => '100', 'discount_value' => '10'],
            ['quantity' => '1.5', 'unit_price' => '20'],
        ], ['discount_type' => 'fixed', 'discount_value' => '10']);

        // 180 + 30 = 210, less 10 = 200, plus 10% = 220.
        $this->assertSame(['gross' => '230.00', 'item_discount' => '20.00', 'subtotal' => '210.00', 'invoice_discount' => '10.00', 'vat_amount' => '20.00', 'total' => '220.00', 'total_usd' => '220.00', 'total_khr' => '902000.00'],
            array_diff_key($result, ['items' => 0]));
        $this->assertSame(['gross' => '200.00', 'discount' => '20.00', 'total' => '180.00'], $result['items'][0]);
    }

    public function test_vat_already_in_the_price_is_taken_out_not_added(): void
    {
        $result = $this->calculate([['quantity' => 1, 'unit_price' => '110']], ['prices_include_vat' => true]);

        $this->assertSame('10.00', $result['vat_amount']);
        $this->assertSame('110.00', $result['total']);
    }

    public function test_untaxed_lines_carry_no_vat_and_share_the_invoice_discount(): void
    {
        $result = $this->calculate([['quantity' => 1, 'unit_price' => 100], ['quantity' => 1, 'unit_price' => 300, 'taxable' => false]], ['discount_value' => 50]);

        // Half off 400 leaves 200, of which a quarter is taxable: 50 × 10%.
        $this->assertSame('5.00', $result['vat_amount']);
        $this->assertSame('205.00', $result['total']);
    }

    public function test_a_commercial_invoice_has_no_vat(): void
    {
        $this->assertSame('100.00', $this->calculate([['quantity' => 1, 'unit_price' => 100]], ['type' => 'commercial'])['total']);
    }

    public function test_riel_has_no_decimals_and_halves_round_up(): void
    {
        $result = $this->calculate([['quantity' => '0.5', 'unit_price' => '4001']], ['currency' => 'KHR', 'type' => 'commercial']);

        $this->assertSame('2001.00', $result['total']);
        $this->assertSame('0.49', $result['total_usd']);
        $this->assertSame('0.02', Decimal::money('0.015', 'USD'));
        $this->assertSame('-0.02', Decimal::money('-0.015', 'USD'));
        // As a float this is 1.00499…, which would round the wrong way.
        $this->assertSame('1.01', Decimal::money('1.005', 'USD'));
    }

    public function test_a_discount_never_takes_more_than_the_price(): void
    {
        $result = $this->calculate([['quantity' => 1, 'unit_price' => 5, 'discount_type' => 'fixed', 'discount_value' => 9]], ['discount_type' => 'fixed', 'discount_value' => 9]);

        $this->assertSame('0.00', $result['total']);
    }

    public function test_money_khmer_dates_and_barcodes_are_written_correctly(): void
    {
        $this->assertSame('$1,234,567.50', Decimal::format('1234567.5', 'USD'));
        $this->assertSame('-4,100 ៛', Decimal::format('-4100', 'KHR'));
        $this->assertSame('ថ្ងៃទី១៨ ខែមករា ឆ្នាំ២០២៧', InvoiceDocument::khmerDate('2027-01-18'));

        // Start, one symbol a character, check and stop: 11 units each, stop 13, plus the quiet sides.
        $this->assertStringContainsString('width="'.(11 * (strlen('INV-2027-0001') + 2) + 13 + 20).'"', Code128::svg('INV-2027-0001'));
    }
}
