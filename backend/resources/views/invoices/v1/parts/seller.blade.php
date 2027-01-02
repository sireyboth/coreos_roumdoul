@php([$address1, $address2] = $both($seller, 'address'))
@if ($shows('seller_address') && $address1)<div>{{ $address1 }}</div>@if ($address2)<div>{{ $address2 }}</div>@endif @endif
@if ($shows('seller_contact') && ($seller['phone'] || $seller['email']))<div>{{ collect([$seller['phone'] ? $word('phone').': '.$seller['phone'] : null, $seller['email']])->filter()->join(' · ') }}</div>@endif
@if ($shows('seller_tin') && $seller['vat_tin'])<div>{{ $word('tin') }}: <span class="strong">{{ $seller['vat_tin'] }}</span></div>@endif
