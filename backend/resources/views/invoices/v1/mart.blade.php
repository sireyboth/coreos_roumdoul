{{-- An 80 mm receipt. Black only: thermal printers have no colours. The web app sets the paper's length to the content. --}}
<!doctype html>
@php([$name1, $name2] = $both($seller, 'name'))
@php([$customer1, $customer2] = $both($customer, 'name'))
<html lang="{{ $language === 'en' ? 'en' : 'km' }}"><head><meta charset="utf-8">
<title>{{ $invoice['number'] ?? $word('draft') }}</title>
<meta name="receipt-width" content="80mm">
@include('invoices.v1.parts.fonts')
<style>
@page { size: 80mm 297mm; margin: 0; }
* { box-sizing: border-box; }
body { width: 80mm; margin: 0; padding: 4mm; background: #fff; color: #000; font: 9pt/1.55 Inter, 'Noto Sans Khmer', sans-serif; }
h1 { margin: 0; font-size: 11pt; line-height: 1.5; }
table { width: 100%; border-collapse: collapse; }
td { padding: 1px 0; vertical-align: top; }
td + td { text-align: right; padding-left: 8px; }
.center { text-align: center; }
.strong { font-weight: 600; }
.small { font-size: 8pt; }
.cut { border-top: 1px dashed #000; margin-top: 8px; padding-top: 8px; }
.logo { max-width: 40mm; max-height: 18mm; filter: grayscale(1); }
.name { font-size: 11pt; font-weight: 700; }
.sums { width: 100%; }
.grand td { font-size: 12pt; font-weight: 700; border-top: 1px solid #000; padding-top: 5px; }
.item { display: flex; justify-content: space-between; gap: 8px; }
.stamp { text-align: center; font-weight: 700; border: 1px solid #000; margin-bottom: 6px; }
.barcode { width: 64mm; height: 12mm; }
.qr { width: 26mm; height: 26mm; }
</style></head>
<body>
@if ($stamp)<div class="stamp">{{ $word($stamp, ' / ') }}@if ($stampDate)<br>{{ $date($stampDate) }}@endif</div>@endif
<div class="center">
@if ($logo)<img class="logo" src="{{ $logo }}" alt="">@endif
<div class="name">{{ $name1 }}</div>@if ($name2)<div class="strong">{{ $name2 }}</div>@endif
<div class="small">@include('invoices.v1.parts.seller')</div>
</div>
<div class="cut center"><h1>{!! nl2br(e($word($invoice['type'], "\n"))) !!}</h1></div>
<table><tbody>
<tr><td>{{ $word('number') }}</td><td class="strong">{{ $invoice['number'] ?? '-' }}</td></tr>
<tr><td>{{ $word('date') }}</td><td>{{ $date($invoice['issue_date']) }}</td></tr>
@if ($shows('customer'))<tr><td>{{ $word('customer') }}</td><td>{{ $customer1 }}@if ($customer2)<br>{{ $customer2 }}@endif</td></tr>@endif
@if ($shows('customer') && $shows('customer_tin') && $customer['vat_tin'])<tr><td>{{ $word('tin') }}</td><td>{{ $customer['vat_tin'] }}</td></tr>@endif
</tbody></table>
<div class="cut">
@foreach ($items as $item)
@php([$line1, $line2] = $both(['description_en' => $item['description'], 'description_km' => $item['description_km']], 'description'))
<div class="strong">{{ $line1 }}</div>@if ($line2)<div class="small">{{ $line2 }}</div>@endif
<div class="item"><span>{{ $plain($item['quantity']) }} x {{ $unitPrice($item['unit_price']) }}@if ($shows('item_discount') && (float) $item['discount'] > 0) (-{{ $money($item['discount']) }})@endif</span><span class="strong">{{ $money($item['total']) }}</span></div>
@endforeach
</div>
<div class="cut">@include('invoices.v1.parts.sums')</div>
@if ($shows('notes') && $invoice['notes'])<div class="cut center">{!! nl2br(e($invoice['notes'])) !!}</div>@endif
<div class="cut center">
@if ($barcode)<img class="barcode" src="{{ $barcode }}" alt=""><div class="small">{{ $invoice['number'] }}</div>@endif
@if ($qr)<div><img class="qr" src="{{ $qr }}" alt=""></div><div class="small">{{ $word('scan') }}</div>@endif
<div class="strong">{{ $word('thanks') }}</div>
</div>
</body></html>
