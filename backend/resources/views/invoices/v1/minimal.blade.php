@extends('invoices.v1.parts.page')
@php([$name1, $name2] = $both($seller, 'name'))
@section('style')
h1 { font-size: 19pt; font-weight: 600; line-height: 1.45; margin-top: 10px; }
.items th { background: none; color: #555b66; }
.grand td { border-top: 0; font-size: 15pt; font-weight: 600; color: {{ $accent }}; }
@endsection
@section('body')
<div class="row"><div class="grow">@if ($logo)<img class="logo" src="{{ $logo }}" alt="">@endif<h1 class="accent">{!! nl2br(e($word($invoice['type'], "\n"))) !!}</h1></div>@include('invoices.v1.parts.codes')</div>
<div class="block row">
<div class="grow"><div class="party">{{ $name1 }}</div>@if ($name2)<div class="strong">{{ $name2 }}</div>@endif<div class="small">@include('invoices.v1.parts.seller')</div></div>
<div class="grow">@include('invoices.v1.parts.buyer')</div>
<div class="grow">@include('invoices.v1.parts.meta')</div>
</div>
@include('invoices.v1.parts.items')
<div class="block row"><div class="grow">@include('invoices.v1.parts.extra')</div>@include('invoices.v1.parts.sums')</div>
@endsection
