@if ($invoice['description'])<div class="block strong">{{ $invoice['description'] }}</div>@endif
@php($discounts = $shows('item_discount') && (float) $invoice['item_discount'] > 0)
<table class="items"><thead><tr>
<th style="width:6%">{!! nl2br(e($word('no', "\n"))) !!}</th>
<th>{!! nl2br(e($word('item', "\n"))) !!}</th>
<th class="right" style="width:10%">{!! nl2br(e($word('quantity', "\n"))) !!}</th>
@if ($shows('unit'))<th style="width:10%">{!! nl2br(e($word('unit', "\n"))) !!}</th>@endif
<th class="right" style="width:15%">{!! nl2br(e($word('price', "\n"))) !!}</th>
@if ($discounts)<th class="right" style="width:13%">{!! nl2br(e($word('discount', "\n"))) !!}</th>@endif
<th class="right" style="width:16%">{!! nl2br(e($word('amount', "\n"))) !!}</th>
</tr></thead><tbody>
@foreach ($items as $i => $item)
@php([$line1, $line2] = $both(['description_en' => $item['description'], 'description_km' => $item['description_km']], 'description'))
<tr><td>{{ $i + 1 }}</td><td><div class="strong">{{ $line1 }}</div>@if ($line2)<div class="small muted">{{ $line2 }}</div>@endif</td>
<td class="right">{{ $plain($item['quantity']) }}</td>
@if ($shows('unit'))<td>{{ $item['unit'] }}</td>@endif
<td class="right">{{ $unitPrice($item['unit_price']) }}</td>
@if ($discounts)<td class="right">{{ (float) $item['discount'] > 0 ? '-'.$money($item['discount']) : '-' }}</td>@endif
<td class="right strong">{{ $money($item['total']) }}</td></tr>
@endforeach
</tbody></table>
