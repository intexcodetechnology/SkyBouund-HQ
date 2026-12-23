<!doctype html><html><head><meta charset="utf-8"><style>
body{font-family:"DejaVu Sans",sans-serif;color:#1a1714;font-size:11px;line-height:1.6}h1{color:#9a6700;font-size:26px}h2{font-size:15px}table{width:100%;border-collapse:collapse;margin-top:24px}td,th{padding:12px 8px;border-bottom:1px solid #ece6d8;text-align:left}th{background:#f3ecd9}.total{font-size:16px;font-weight:bold}.meta{color:#536168}.box{white-space:pre-wrap}
</style></head><body>
@if($d['test_document'] ?? false)
<h1>TEST DOCUMENT</h1><p><strong>NOT VALID FOR PAYMENT OR TAX PURPOSES</strong><br>Simulated {{ $documentType === 'receipt' ? 'payment receipt' : (($d['separate_receipt'] ?? false) ? 'invoice' : 'payment receipt / invoice') }}. No real funds were transferred.</p>
@endif
<img src="data:image/png;base64,{{ base64_encode(file_get_contents(public_path('brand/skybound-logo-transparent-light.png'))) }}" alt="SkyBound HQ" style="width:240px;height:auto;display:block;margin-bottom:16px"><h2>{{ $documentType === 'receipt' ? 'Payment Receipt' : 'Invoice' }} {{ $documentType === 'receipt' ? $d['payment_reference'] : $invoice->number }}</h2>
@if($documentType === 'receipt')<p>Payment received for invoice {{ $invoice->number }}.</p>@endif
@if(!empty($d['payment_method']))<p>Method: {{ $d['payment_method'] === 'dummy_card' ? 'Dummy Credit / Debit Card' : 'Dummy FPX Online Banking' }}@if(!empty($d['bank_name'])) · {{ $d['bank_name'] }}@endif<br>Verified: {{ $d['paid_at'] ?? 'See payment record' }}</p>@endif
<p class="meta">Issued {{ $invoice->issued_at->format('d M Y') }} · Paid · MYR</p>
@php
    // Older extra-agent orders were saved without issuer details; fall back to the current billing settings.
    $issuer = $d['pricing']['issuer'] ?? array_intersect_key(app(\App\Services\Billing\BillingConfiguration::class)->get(), array_flip(['issuer_name', 'issuer_address', 'issuer_registration', 'issuer_tax_id']));
@endphp
<h2>{{ $issuer['issuer_name'] ?? 'SkyBound HQ' }}</h2><div class="box">{{ $issuer['issuer_address'] ?? '' }}</div>
<p>Registration: {{ $issuer['issuer_registration'] ?? '—' }}<br>Tax ID: {{ $issuer['issuer_tax_id'] ?? '—' }}</p>
<h2>Bill to</h2><div class="box">{{ $d['billing']['company'] }}<br>{{ $d['billing']['address'] }}</div>
<p>{{ $d['billing']['email'] }}<br>Registration: {{ $d['billing']['registration_number'] }}<br>Tax ID: {{ $d['billing']['tax_id'] ?? '—' }}</p>
<table><thead><tr><th>Description</th><th>Period</th><th>Amount (MYR)</th></tr></thead><tbody><tr>@php
    // Extra agent seats run from payment until the subscription's next renewal.
    $extra = $d['pricing']['extra_users'] ?? null;
    $from = ($d['period_start'] ?? null) ?: ($extra ? $invoice->issued_at->toDateString() : null);
    $to = ($d['period_end'] ?? null) ?: ($extra['renewal_date'] ?? null);
@endphp
<td>{{ $extra ? $extra['quantity'].' extra agent'.($extra['quantity'] > 1 ? 's' : '').' × RM '.number_format($extra['monthly_amount'] / $extra['quantity'] / 100, 2).' / month' : $d['pricing']['name'].' · '.$d['cycle'] }}</td><td>{{ $from && $to ? substr($from,0,10).' to '.substr($to,0,10) : '—' }}</td><td>{{ number_format($d['pricing']['subtotal']/100,2) }}</td></tr>
<tr><td colspan="2">{{ $d['pricing']['tax_label'] ?? 'Tax' }} ({{ ($d['pricing']['tax_mode'] ?? 'none') === 'none' ? 'not charged' : number_format(($d['pricing']['tax_basis_points'] ?? 0)/100,2).'%' }})</td><td>{{ number_format($d['pricing']['tax']/100,2) }}</td></tr>
<tr class="total"><td colspan="2">Total paid</td><td>{{ number_format($d['pricing']['total']/100,2) }}</td></tr></tbody></table>
<p>Verified payment reference: {{ $d['payment_reference'] }}</p>
@if($d['test_document'] ?? false)
<p class="meta">Simulated payment only. {{ ($d['pricing']['extra_users'] ?? null) ? 'The extra agent seats were added to the subscription straight away; from the next renewal they are part of the monthly plan price.' : 'Subscription dates are assigned after registration and email verification.' }} This is not a legally issued tax invoice.</p>
@else
<p class="meta">This is a commercial invoice. It is not a validated MyInvois e-Invoice. Any required regulatory submission or credit-note processing is handled separately.</p>
@endif
</body></html>
