@if ($shows('terms') && $invoice['payment_terms'])<div class="small" style="margin-bottom:8px"><div class="strong">{{ $word('terms') }}</div>{!! nl2br(e($invoice['payment_terms'])) !!}</div>@endif
@if ($shows('notes') && $invoice['notes'])<div class="small"><div class="strong">{{ $word('notes') }}</div>{!! nl2br(e($invoice['notes'])) !!}</div>@endif
