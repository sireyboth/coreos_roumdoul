{{-- The layout of a printed Cambodian tax invoice: letterhead, two boxes, a ruled table with the totals under its last columns. --}}
@extends('invoices.v1.parts.page')
@php([$name1, $name2] = $both($seller, 'name'))
@php([$address1, $address2] = $both($seller, 'address'))
@php([$buyer1, $buyer2] = $both($customer, 'name'))
@php([$contact] = $both($customer, 'contact'))
@php([$buyerAddress1, $buyerAddress2] = $both($customer, 'address'))
@php($discounts = $shows('item_discount') && (float) $invoice['item_discount'] > 0)
{{-- A field name: Khmer with small English under it, or one line when the invoice is in one language. --}}
@php($label = function (string $key, string $after = '') use ($word) {
    $lines = explode("\n", $word($key, "\n"));
    return new \Illuminate\Support\HtmlString('<div>'.e($lines[0].$after).'</div>'.(isset($lines[1]) ? '<div class="en">'.e($lines[1].$after).'</div>' : ''));
})
@section('head')
<link href="https://fonts.googleapis.com/css2?family=Moul&display=swap" rel="stylesheet">
@endsection
@section('style')
.moul { font-family: Inter, Moul, 'Noto Sans Khmer', sans-serif; font-weight: {{ $language === 'en' ? 700 : 400 }}; line-height: 1.9; }
.gold { color: #b0842a; font-weight: 700; letter-spacing: .4px; text-transform: uppercase; }
.en { color: #64748b; font-size: 7.5pt; font-weight: 400; line-height: 1.4; }
.head { display: flex; justify-content: space-between; align-items: center; gap: 24px; padding-bottom: 12px; border-bottom: 4px double {{ $accent }}; }
.head .logo { max-width: 150px; max-height: 96px; }
.head .who { flex: 1; text-align: right; font-size: 8.5pt; }
.head .moul { font-size: 15pt; }
.head .gold { font-size: 11.5pt; margin-bottom: 4px; }
.tin { margin-top: 4px; font-weight: 600; }
.tin span { color: {{ $accent }}; font-size: 10pt; letter-spacing: .6px; margin-left: 4px; }
.title { text-align: center; margin: 22px 0 16px; }
.title .moul { font-size: 16pt; color: {{ $accent }}; }
.title .gold { font-size: 11.5pt; letter-spacing: 1px; }
.boxes { display: flex; gap: 24px; break-inside: avoid; }
.box { border: 1px solid #dbe1ea; border-radius: 5px; padding: 10px 12px; flex: 1; min-width: 0; }
.box.wide { flex: 1.5; }
.box h2 { margin: 0 0 8px; padding-bottom: 2px; font: 400 9.5pt/1.9 Moul, Inter, sans-serif; color: {{ $accent }}; border-bottom: 1px dotted #b8c2d0; }
.field { display: flex; gap: 10px; margin-bottom: 7px; font-size: 9pt; line-height: 1.5; }
.field > :first-child { width: 142px; flex: none; }
.box:not(.wide) .field > :first-child { width: 92px; }
.field > :last-child { flex: 1; min-width: 0; font-weight: 600; }
.number { color: #d3212d; font-size: 12pt; }
.items { table-layout: fixed; }
.items th { background: {{ $accent }}; color: #fff; border: 1px solid {{ $accent }}; font-weight: 400; vertical-align: middle; }
.items th .en { color: #fff; }
.items th > :first-child { font-weight: 600; }
.items td { border: 1px solid #c8d3e2; }
.items .mid { text-align: center; }
.under { display: flex; align-items: flex-start; gap: 24px; break-inside: avoid; }
.under .left { flex: 1; min-width: 0; padding-top: 14px; }
.totals { width: 32%; flex: none; table-layout: fixed; margin-top: -1px; }
.totals td { border: 1px solid #c8d3e2; padding: 7px 8px; text-align: right; vertical-align: middle; font-weight: 600; font-size: 9.5pt; line-height: 1.5; }
.totals td:first-child { background: #f7f8fa; font-size: 9pt; }
.totals .all td { font-size: 10.5pt; background: #f1f6f3; }
.totals .all td:first-child { background: #1e293b; color: #fff; }
.totals .all .en { color: #fff; }
.totals .second { color: {{ $accent }}; }
.rate { margin-top: 8px; text-align: right; font-size: 7.5pt; color: #64748b; }
.sign { display: flex; gap: 72px; padding: 0 36px; margin-top: 52px; break-inside: avoid; text-align: center; font-size: 9pt; font-weight: 600; }
.sign > div { flex: 1; padding-bottom: 76px; border-bottom: 1px solid #c4cbd6; }
@endsection
@section('body')
<div class="head">
@if ($logo)<img class="logo" src="{{ $logo }}" alt="">@endif
<div class="who">
<div class="moul accent">{{ $name1 }}</div>
@if ($name2)<div class="gold">{{ $name2 }}</div>@endif
@if ($shows('seller_address') && $address1)<div>{{ explode("\n", $word('address', "\n"))[0] }}: {{ $address1 }}</div>@if ($address2)<div>Address: {{ $address2 }}</div>@endif @endif
@if ($shows('seller_contact') && ($seller['phone'] || $seller['email']))<div>{{ collect([$seller['phone'] ? $word('tel', ' / ').': '.$seller['phone'] : null, $seller['email']])->filter()->join(' · ') }}</div>@endif
@if ($shows('seller_tin') && $seller['vat_tin'])<div class="tin">{{ $word('tin') }}: <span>{{ $seller['vat_tin'] }}</span></div>@endif
</div></div>
@php($title = explode("\n", $word($invoice['type'], "\n")))
<div class="title"><h1 class="moul">{{ $title[0] }}</h1>@isset($title[1])<div class="gold">{{ $title[1] }}</div>@endisset</div>
<div class="boxes">
@if ($shows('customer'))
<div class="box wide"><h2>{{ $word('customer_info', ' / ') }}</h2>
<div class="field"><div>{{ $label('customer_name', ':') }}</div><div>{{ $buyer1 }}@if ($buyer2)<div>{{ $buyer2 }}</div>@endif</div></div>
@if ($contact)<div class="field"><div>{{ $label('contact', ':') }}</div><div>{{ $contact }}</div></div>@endif
@if ($shows('customer_address') && $buyerAddress1)<div class="field"><div>{{ $label('address', ':') }}</div><div style="font-weight:400">{{ $buyerAddress1 }}@if ($buyerAddress2)<div>{{ $buyerAddress2 }}</div>@endif</div></div>@endif
@if ($shows('customer_phone') && $customer['phone'])<div class="field"><div>{{ $label('phone', ':') }}</div><div>{{ $customer['phone'] }}</div></div>@endif
@if ($shows('customer_tin') && $customer['vat_tin'])<div class="field"><div>{{ $label('customer_tin', ':') }}</div><div class="accent">{{ $customer['vat_tin'] }}</div></div>@endif
</div>
@endif
<div class="box"><h2>{{ $word('invoice_info', ' / ') }}</h2>
<div class="field"><div>{{ $label('number_long', ':') }}</div><div class="number">{{ $invoice['number'] ?? '-' }}</div></div>
<div class="field"><div>{{ $label('date', ':') }}</div><div>{{ $khmerDate ?? $date($invoice['issue_date']) }}</div></div>
@if ($shows('due_date'))<div class="field"><div>{{ $label('due', ':') }}</div><div>{{ $date($invoice['due_date']) }}</div></div>@endif
</div></div>
@if ($invoice['description'])<div class="block strong">{{ $invoice['description'] }}</div>@endif
<table class="items"><thead><tr>
<th class="mid" style="width:8%">{{ $label('no') }}</th>
<th>{{ $label('item') }}</th>
<th class="mid" style="width:12%">{{ $label('quantity_long') }}</th>
@if ($shows('unit'))<th class="mid" style="width:10%">{{ $label('unit') }}</th>@endif
@if ($discounts)<th class="right" style="width:13%">{{ $label('discount') }}</th>@endif
<th class="right" style="width:16%">{{ $label('price_long') }}</th>
<th class="right" style="width:16%">{{ $label('amount_long') }}</th>
</tr></thead><tbody>
@foreach ($items as $i => $item)
@php([$line1, $line2] = $both(['description_en' => $item['description'], 'description_km' => $item['description_km']], 'description'))
<tr><td class="mid">{{ $i + 1 }}</td><td>{{ $line1 }}@if ($line2)<div class="small muted">{{ $line2 }}</div>@endif</td>
<td class="mid">{{ $plain($item['quantity']) }}</td>
@if ($shows('unit'))<td class="mid">{{ $item['unit'] }}</td>@endif
@if ($discounts)<td class="right">{{ (float) $item['discount'] > 0 ? '-'.$money($item['discount']) : '-' }}</td>@endif
<td class="right">{{ $unitPrice($item['unit_price']) }}</td>
<td class="right">{{ $money($item['total']) }}</td></tr>
@endforeach
</tbody></table>
@php($riel = $invoice['currency'] === 'USD')
<div class="under"><div class="left">@include('invoices.v1.parts.extra')@include('invoices.v1.parts.codes')</div>
<table class="totals"><tbody>
<tr><td>{{ $label('sum') }}</td><td>{{ $money($invoice['subtotal']) }}</td></tr>
@if ((float) $invoice['invoice_discount'] > 0)<tr><td>{{ $label('discount') }}</td><td>-{{ $money($invoice['invoice_discount']) }}</td></tr>@endif
@if ($invoice['type'] === 'vat')<tr><td>{{ $label('tax', ' '.$plain($invoice['vat_rate']).'%') }}@if ($invoice['prices_include_vat'])<div class="en">{{ $word('included') }}</div>@endif</td><td>{{ $money($invoice['vat_amount']) }}</td></tr>@endif
<tr class="all"><td>{{ $label('total') }}</td><td>{{ $money($invoice['total']) }}</td></tr>
@if ($shows('second_currency'))<tr><td>{{ $label($riel ? 'total_khr' : 'total_usd') }}</td><td class="second">{{ $riel ? $money($invoice['total_khr'], 'KHR') : $money($invoice['total_usd'], 'USD') }}</td></tr>@endif
</tbody></table></div>
@if ($shows('exchange_rate'))<div class="rate">{{ $word('rate', ' / ') }}: $1 = {{ $money($invoice['exchange_rate'], 'KHR') }} ({{ $date($invoice['exchange_rate_date']) }})</div>@endif
@endsection
@section('signatures')
@if ($shows('signatures'))<div class="sign"><div>{{ $label('buyer_sign') }}</div><div>{{ $label('supplier_sign') }}</div></div>@endif
@endsection
