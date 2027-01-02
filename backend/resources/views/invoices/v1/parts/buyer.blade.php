@php([$name1, $name2] = $both($customer, 'name'))
@php([$address1, $address2] = $both($customer, 'address'))
@php([$contact] = $both($customer, 'contact'))
@if ($shows('customer'))
<div class="small muted">{{ $word('customer') }}</div>
<div class="party">{{ $name1 }}</div>
@if ($name2)<div class="strong">{{ $name2 }}</div>@endif
@if ($contact)<div>{{ $word('contact') }}: {{ $contact }}</div>@endif
@if ($shows('customer_address') && $address1)<div>{{ $address1 }}</div>@if ($address2)<div>{{ $address2 }}</div>@endif @endif
@if ($shows('customer_phone') && $customer['phone'])<div>{{ $word('phone') }}: {{ $customer['phone'] }}</div>@endif
@if ($shows('customer_tin') && $customer['vat_tin'])<div>{{ $word('tin') }}: <span class="strong">{{ $customer['vat_tin'] }}</span></div>@endif
@endif
