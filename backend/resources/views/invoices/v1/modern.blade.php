@extends('invoices.v1.parts.page')
@php([$name1, $name2] = $both($seller, 'name'))
@section('style')
.band { background: {{ $accent }}; color: #fff; padding: 22px 26px; border-radius: 12px; align-items: center; }
.band h1 { font-size: 15pt; line-height: 1.5; text-align: right; }
.band .logo { background: #fff; padding: 6px; border-radius: 8px; }
.total { background: #f0f2f5; border-radius: 12px; padding: 14px 18px; }
.total .big { font-size: 20pt; font-weight: 700; line-height: 1.3; }
.grand td { color: {{ $accent }}; border-top: 1px solid #c9cdd6; }
.foot { text-align: center; border-top: 1px solid #dfe2e8; padding-top: 10px; }
@endsection
@section('body')
<div class="row band">
@if ($logo)<img class="logo" src="{{ $logo }}" alt="">@endif
<div class="grow"><div class="name">{{ $name1 }}</div>@if ($name2)<div class="strong">{{ $name2 }}</div>@endif</div>
<h1>{!! nl2br(e($word($invoice['type'], "\n"))) !!}</h1>
</div>
<div class="block row">@include('invoices.v1.parts.meta')</div>
<div class="block row"><div class="grow">@include('invoices.v1.parts.buyer')</div>
<div class="grow total"><div class="small muted">{{ $word('total') }}</div><div class="big accent">{{ $money($invoice['total']) }}</div>@if ($shows('second_currency'))<div class="strong">{{ $invoice['currency'] === 'USD' ? $money($invoice['total_khr'], 'KHR') : $money($invoice['total_usd'], 'USD') }}</div>@endif</div></div>
@include('invoices.v1.parts.items')
<div class="block row"><div class="grow">@include('invoices.v1.parts.extra')@include('invoices.v1.parts.codes')</div>@include('invoices.v1.parts.sums')</div>
<div class="block foot small muted">@include('invoices.v1.parts.seller')</div>
@endsection
