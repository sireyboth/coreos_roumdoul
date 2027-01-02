<div class="meta grow"><div class="small muted">{{ $word('number') }}</div><div class="strong">{{ $invoice['number'] ?? '-' }}</div></div>
<div class="meta grow"><div class="small muted">{{ $word('date') }}</div>@if ($khmerDate)<div class="strong">{{ $khmerDate }}</div>@endif<div class="{{ $khmerDate ? 'small' : 'strong' }}">{{ $date($invoice['issue_date']) }}</div></div>
@if ($shows('due_date'))<div class="meta grow"><div class="small muted">{{ $word('due') }}</div><div class="strong">{{ $date($invoice['due_date']) }}</div></div>@endif
