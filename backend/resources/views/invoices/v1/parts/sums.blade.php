@php($other = $invoice['currency'] === 'USD' ? $money($invoice['total_khr'], 'KHR') : $money($invoice['total_usd'], 'USD'))
<table class="sums"><tbody>
<tr><td>{{ $word('subtotal') }}</td><td>{{ $money($invoice['subtotal']) }}</td></tr>
@if ((float) $invoice['invoice_discount'] > 0)<tr><td>{{ $word('discount') }}</td><td>-{{ $money($invoice['invoice_discount']) }}</td></tr>@endif
@if ($invoice['type'] === 'vat')<tr><td>{{ $word('vat_amount') }} ({{ $plain($invoice['vat_rate']) }}%)@if ($invoice['prices_include_vat'])<div class="small muted">{{ $word('included') }}</div>@endif</td><td>{{ $money($invoice['vat_amount']) }}</td></tr>@endif
<tr class="grand"><td>{{ $word('total') }}</td><td>{{ $money($invoice['total']) }}</td></tr>
@if ($shows('second_currency'))<tr><td></td><td class="strong">{{ $other }}</td></tr>@endif
@if ($shows('exchange_rate'))<tr><td colspan="2" class="small muted">{{ $word('rate') }}: $1 = {{ $money($invoice['exchange_rate'], 'KHR') }} ({{ $date($invoice['exchange_rate_date']) }})</td></tr>@endif
</tbody></table>
