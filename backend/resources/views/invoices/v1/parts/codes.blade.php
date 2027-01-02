@if ($barcode || $qr)
<div class="row" style="margin-top:14px">
@if ($barcode)<div><img class="barcode" src="{{ $barcode }}" alt="{{ $invoice['number'] }}"><div class="small" style="text-align:center">{{ $invoice['number'] }}</div></div>@endif
@if ($qr)<div class="small" style="width:120px;text-align:center"><img class="qr" src="{{ $qr }}" alt="">{!! nl2br(e($word('scan', "\n"))) !!}</div>@endif
</div>
@endif
