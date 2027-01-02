@extends('invoices.v1.parts.page')
@php([$name1, $name2] = $both($seller, 'name'))
@section('style')
.title { border-top: 2px solid {{ $accent }}; padding-top: 14px; text-align: center; }
.title h1 { font-size: 17pt; line-height: 1.5; }
.box { border: 1px solid #c9cdd6; padding: 12px 16px; }
@endsection
@section('body')
<div class="row">
@if ($logo)<img class="logo" src="{{ $logo }}" alt="">@endif
<div class="grow"><div class="name accent">{{ $name1 }}</div>@if ($name2)<div class="strong">{{ $name2 }}</div>@endif<div class="small">@include('invoices.v1.parts.seller')</div></div>
</div>
<div class="block title"><h1>{!! nl2br(e($word($invoice['type'], "\n"))) !!}</h1></div>
<div class="block box row"><div class="grow" style="flex:1.5">@include('invoices.v1.parts.buyer')</div><div class="grow">@include('invoices.v1.parts.meta')</div></div>
@include('invoices.v1.parts.items')
<div class="block row"><div class="grow">@include('invoices.v1.parts.extra')@include('invoices.v1.parts.codes')</div>@include('invoices.v1.parts.sums')</div>
@endsection
