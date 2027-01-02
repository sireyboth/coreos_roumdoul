{{--
    The A4 page every design except the receipt is drawn on. Kept to plain blocks, so a long
    invoice breaks between rows (lib/pdf/paginate.ts splits blocks and tables, not grids).
    Margins are the ones the web app's PDF maker uses.
--}}
<!doctype html>
<html lang="{{ $language === 'en' ? 'en' : 'km' }}"><head><meta charset="utf-8">
<title>{{ $invoice['number'] ?? $word('draft') }}</title>
<meta name="report-footer" content="{{ $invoice['number'] }}">
@include('invoices.v1.parts.fonts')
@yield('head')
<style>
@page { size: A4; margin: 12mm 12mm 14mm; }
* { box-sizing: border-box; }
body { margin: 0; background: #fff; color: #15181f; font: 9.75pt/1.6 Inter, 'Noto Sans Khmer', sans-serif; -webkit-print-color-adjust: exact; print-color-adjust: exact; }
h1, p { margin: 0; }
table { width: 100%; border-collapse: collapse; }
.muted { color: #555b66; }
.small { font-size: 9pt; }
.strong { font-weight: 600; }
.accent { color: {{ $accent }}; }
.right { text-align: right; }
.block { break-inside: avoid; margin-top: 18px; }
.row { display: flex; gap: 24px; align-items: flex-start; }
.grow { flex: 1; min-width: 0; }
.logo { max-width: 130px; max-height: 68px; display: block; }
.name { font-size: 14pt; font-weight: 700; line-height: 1.45; }
.party { font-size: 11pt; font-weight: 700; }
.meta { margin-bottom: 7px; }
.items { margin-top: 20px; }
.items thead { display: table-header-group; }
.items tr { break-inside: avoid; }
.items th { padding: 8px; font-size: 9pt; font-weight: 600; line-height: 1.5; text-align: left; vertical-align: top; border-bottom: 1px solid #c9cdd6; background: #f0f1f5; }
.items td { padding: 8px; vertical-align: top; border-bottom: 1px solid #dfe2e8; }
.items .right { text-align: right; white-space: nowrap; }
.items th.right { white-space: normal; }
.sums { width: 300px; flex: none; }
.sums td { padding: 4px 0; vertical-align: top; }
.sums td + td { text-align: right; white-space: nowrap; padding-left: 12px; }
.grand td { font-size: 13pt; font-weight: 700; padding-top: 8px; border-top: 2px solid {{ $accent }}; }
.barcode { width: 220px; height: 46px; display: block; }
.qr { width: 88px; height: 88px; display: block; margin: 0 auto; }
.stamp { text-align: center; font-weight: 700; padding: 6px; margin-bottom: 14px; border: 2px solid #b42318; color: #b42318; }
.stamp.paid { border-color: #067647; color: #067647; background: #ecfdf3; }
.signatures { display: flex; gap: 64px; margin-top: 64px; break-inside: avoid; }
.signatures div { flex: 1; border-top: 1px solid #6b7280; padding-top: 8px; text-align: center; font-size: 9pt; }
@yield('style')
</style></head>
<body>
@if ($stamp)<div class="stamp{{ $stamp === 'paid' ? ' paid' : '' }}">{{ $word($stamp, ' / ') }}@if ($stampDate) &middot; {{ $date($stampDate) }}@endif</div>@endif
@yield('body')
@section('signatures')
@if ($shows('signatures'))
<div class="signatures"><div>{!! nl2br(e($word('buyer', "\n"))) !!}</div><div>{!! nl2br(e($word('seller_sign', "\n"))) !!}</div></div>
@endif
@show
</body></html>
