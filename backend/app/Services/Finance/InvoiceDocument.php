<?php

namespace App\Services\Finance;

use App\Models\Customer;
use App\Models\FinanceSetting;
use App\Models\Invoice;
use App\Models\InvoiceItem;
use BaconQrCode\Common\ErrorCorrectionLevel;
use BaconQrCode\Encoder\Encoder;
use Carbon\CarbonImmutable;

/**
 * Draws an invoice. data() gathers everything that gets printed; render() puts
 * it through a template. An issued invoice is always drawn from the data and
 * the template version saved when it was issued, whatever changed since.
 */
class InvoiceDocument
{
    /** Names, contacts and so on, as both the seller's settings and the customer hold them. */
    private const PARTY = ['name_en', 'name_km', 'address_en', 'address_km', 'phone', 'email', 'vat_tin'];

    private const MONEY = ['gross', 'item_discount', 'subtotal', 'invoice_discount', 'vat_amount', 'total', 'total_usd', 'total_khr'];

    public function __construct(private FinanceSettings $settings, private FinanceLogo $logos) {}

    /** @return array<string, mixed> */
    public function data(Invoice $invoice, FinanceSetting $settings): array
    {
        return [
            'language' => $settings->language,
            'accent' => $settings->accent,
            'hidden' => $settings->hidden_fields ?? [],
            'logo_path' => $settings->logo_path,
            'seller' => $settings->only(self::PARTY),
            'customer' => $invoice->customer->only([...self::PARTY, 'kind', 'contact_en', 'contact_km']),
            'invoice' => [
                ...$invoice->only(['number', 'type', 'currency', 'exchange_rate', 'vat_rate', 'prices_include_vat', 'description', 'payment_terms', 'notes', ...self::MONEY]),
                'issue_date' => $invoice->issue_date->toDateString(),
                'due_date' => $invoice->due_date->toDateString(),
                'exchange_rate_date' => $invoice->exchange_rate_date->toDateString(),
                'link_token' => $invoice->link_token,
            ],
            'items' => $invoice->items->map(fn (InvoiceItem $item) => $item->only(['description', 'description_km', 'quantity', 'unit', 'unit_price', 'discount', 'total']))->values()->all(),
        ];
    }

    /** The invoice as a complete web page, ready to print. */
    public function html(Invoice $invoice): string
    {
        if ($invoice->snapshot) {
            return $this->render($invoice->snapshot, (string) $invoice->template_code, (int) $invoice->template_version, match ($invoice->status) {
                'cancelled', 'paid' => $invoice->status,
                default => null,
            }, $invoice->status === 'paid' ? $this->paidOn($invoice) : null);
        }

        $settings = $this->settings->for($invoice->company);
        $template = $this->settings->template($settings);
        $invoice->loadMissing(['items', 'customer']);

        return $this->render($this->data($invoice, $settings), $template->code, $template->version, null);
    }

    /** The day the last payment that still counts came in: reversed ones and their reversals don't. */
    private function paidOn(Invoice $invoice): ?string
    {
        return $invoice->payments()->whereNull('reverses_id')->whereDoesntHave('reversal')->get()->max('paid_on')?->toDateString();
    }

    /** An example invoice with the given settings, to see a design before choosing it. */
    public function sample(FinanceSetting $settings, InvoiceCalculator $calculator): string
    {
        $currency = $settings->default_currency;
        $price = fn (string $usd) => $currency === 'KHR' ? Decimal::mul($usd, 4000) : $usd;
        $items = [
            ['description' => 'Office chair', 'description_km' => 'កៅអីការិយាល័យ', 'quantity' => '4', 'unit' => 'pcs', 'unit_price' => $price('65'), 'discount_type' => 'percent', 'discount_value' => '10'],
            ['description' => 'Delivery', 'description_km' => 'ការដឹកជញ្ជូន', 'quantity' => '1', 'unit' => null, 'unit_price' => $price('12.50')],
        ];
        $today = CarbonImmutable::today();
        $invoice = new Invoice([
            'number' => collect([$settings->number_prefix, $settings->number_yearly ? $today->year : null, str_pad('1', $settings->number_padding, '0', STR_PAD_LEFT)])->filter()->join('-'),
            'type' => 'vat', 'currency' => $currency, 'exchange_rate' => $settings->default_exchange_rate ?? 4000, 'vat_rate' => $settings->vat_rate,
            'prices_include_vat' => false, 'payment_terms' => $settings->payment_terms, 'notes' => $settings->notes,
            'issue_date' => $today, 'due_date' => $today->addDays($settings->due_days), 'exchange_rate_date' => $today, 'link_token' => 'sample',
        ]);
        $money = $calculator->calculate([...$invoice->getAttributes(), 'items' => $items]);
        $lines = $money['items'];
        unset($money['items']);
        $invoice->fill($money);
        $invoice->setRelation('items', collect($items)->map(fn ($item, $i) => new InvoiceItem([...$item, ...$lines[$i]])));
        $invoice->setRelation('customer', new Customer([
            'kind' => 'company', 'name_en' => 'Sample Customer Co., Ltd.', 'name_km' => 'ក្រុមហ៊ុន អតិថិជនគំរូ', 'phone' => '012 345 678',
            'address_en' => 'Street 271, Phnom Penh', 'address_km' => 'ផ្លូវ ២៧១ រាជធានីភ្នំពេញ', 'vat_tin' => 'K001-000000000',
        ]));
        $template = $this->settings->template($settings);

        return $this->render($this->data($invoice, $settings), $template->code, $template->version, 'sample');
    }

    /** "ថ្ងៃទី១៨ ខែមករា ឆ្នាំ២០២៧" */
    public static function khmerDate(string $date): string
    {
        $months = ['មករា', 'កុម្ភៈ', 'មីនា', 'មេសា', 'ឧសភា', 'មិថុនា', 'កក្កដា', 'សីហា', 'កញ្ញា', 'តុលា', 'វិច្ឆិកា', 'ធ្នូ'];
        [$year, $month, $day] = array_map(intval(...), explode('-', $date));
        $digits = fn (int $number) => strtr((string) $number, ['០', '១', '២', '៣', '៤', '៥', '៦', '៧', '៨', '៩']);

        return "ថ្ងៃទី{$digits($day)} ខែ{$months[$month - 1]} ឆ្នាំ{$digits($year)}";
    }

    /**
     * @param  array<string, mixed>  $data  from data()
     * @param  string|null  $stamp  cancelled, paid or sample: printed across the top. Not part of the saved data, so it follows the status.
     * @param  string|null  $stampDate  printed after the stamp
     */
    private function render(array $data, string $template, int $version, ?string $stamp, ?string $stampDate = null): string
    {
        $language = $data['language'];
        $invoice = $data['invoice'];
        $shows = fn (string $field) => ! in_array($field, $data['hidden'], true);
        $words = require resource_path("views/invoices/v{$version}/words.php");

        return view("invoices.v{$version}.{$template}", [
            ...$data,
            'shows' => $shows,
            // A fixed word in the invoice's language: one line, or Khmer then English.
            'word' => fn (string $key, string $between = ' ') => match ($language) {
                'en' => $words[$key][1],
                'km' => $words[$key][0],
                default => $words[$key][0].$between.$words[$key][1],
            },
            // What the company typed in two languages: [first line, second line]. Falls back to whichever it has.
            'both' => function (array $from, string $key) use ($language): array {
                $en = $from["{$key}_en"] ?? null;
                $km = $from["{$key}_km"] ?? null;

                return match (true) {
                    $language === 'en' => [$en ?: $km, null],
                    $language === 'km' => [$km ?: $en, null],
                    default => [$km ?: $en, $km ? $en : null],
                };
            },
            'money' => fn ($value, ?string $currency = null) => Decimal::format($value, $currency ?? $invoice['currency']),
            // Up to four decimals for cheap things ($0.0417), two otherwise.
            'unitPrice' => fn ($value) => $invoice['currency'] === 'USD' && Decimal::compare($value, Decimal::money($value, 'USD')) !== 0
                ? '$'.Decimal::plain($value) : Decimal::format($value, $invoice['currency']),
            'plain' => Decimal::plain(...),
            'date' => fn (string $date) => CarbonImmutable::parse($date)->format('d/m/Y'),
            'khmerDate' => $language !== 'en' && $shows('khmer_date') ? self::khmerDate($invoice['issue_date']) : null,
            'stamp' => $stamp,
            'stampDate' => $stampDate,
            'logo' => $shows('logo') ? $this->logos->dataUri($data['logo_path']) : null,
            'barcode' => $shows('barcode') && $invoice['number'] ? self::svg(Code128::svg($invoice['number'])) : null,
            'qr' => $shows('qr') && $invoice['link_token'] ? self::svg($this->qr(config('frontend.url')."/dashboard/finance/invoices/open/{$invoice['link_token']}")) : null,
        ])->render();
    }

    private static function svg(string $svg): string
    {
        return 'data:image/svg+xml;base64,'.base64_encode($svg);
    }

    private function qr(string $content): string
    {
        $matrix = Encoder::encode($content, ErrorCorrectionLevel::M())->getMatrix();
        $size = $matrix->getWidth();
        $path = '';
        for ($y = 0; $y < $size; $y++) {
            for ($x = 0; $x < $size; $x++) {
                if ($matrix->get($x, $y) === 1) {
                    $path .= 'M'.($x + 4).' '.($y + 4).'h1v1h-1z';
                }
            }
        }
        $box = $size + 8;

        return "<svg xmlns=\"http://www.w3.org/2000/svg\" width=\"{$box}\" height=\"{$box}\" viewBox=\"0 0 {$box} {$box}\" shape-rendering=\"crispEdges\"><path d=\"{$path}\" fill=\"#000\"/></svg>";
    }
}
