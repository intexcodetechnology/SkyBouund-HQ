<!doctype html><html><head><meta charset="utf-8"><style>
body{font-family:"DejaVu Sans",sans-serif;color:#263238;font-size:11px;line-height:1.6}h1{color:#156f4e;font-size:26px}h2{font-size:15px}table{width:100%;border-collapse:collapse;margin-top:24px}td,th{padding:12px 8px;border-bottom:1px solid #e4e8e7;text-align:left}th{background:#e9f0ee}.total{font-size:16px;font-weight:bold}.meta{color:#536168}.box{white-space:pre-wrap}
</style></head><body>
<img src="data:image/png;base64,{{ base64_encode(file_get_contents(public_path('brand/skybound-logo-transparent.png'))) }}" alt="SkyBound HQ" style="background:#0B1D26;width:240px;height:auto;display:block;margin-bottom:16px"><h2>Invoice {{ $invoice->number }}</h2>
<p class="meta">Issued {{ $invoice->issued_at->format('d M Y') }} · Paid · MYR</p>
<h2>{{ $d['pricing']['issuer']['issuer_name'] }}</h2><div class="box">{{ $d['pricing']['issuer']['issuer_address'] }}</div>
<p>Registration: {{ $d['pricing']['issuer']['issuer_registration'] }}<br>Tax ID: {{ $d['pricing']['issuer']['issuer_tax_id'] ?? '—' }}</p>
<h2>Bill to</h2><div class="box">{{ $d['billing']['company'] }}<br>{{ $d['billing']['address'] }}</div>
<p>{{ $d['billing']['email'] }}<br>Registration: {{ $d['billing']['registration_number'] }}<br>Tax ID: {{ $d['billing']['tax_id'] ?? '—' }}</p>
<table><thead><tr><th>Description</th><th>Period</th><th>Amount (MYR)</th></tr></thead><tbody><tr><td>{{ $d['pricing']['name'] }} · {{ $d['cycle'] }}</td><td>{{ substr($d['period_start'],0,10) }} to {{ substr($d['period_end'],0,10) }}</td><td>{{ number_format($d['pricing']['subtotal']/100,2) }}</td></tr>
<tr><td colspan="2">{{ $d['pricing']['tax_label'] ?? 'Tax' }} ({{ $d['pricing']['tax_mode'] === 'none' ? 'not charged' : number_format($d['pricing']['tax_basis_points']/100,2).'%' }})</td><td>{{ number_format($d['pricing']['tax']/100,2) }}</td></tr>
<tr class="total"><td colspan="2">Total paid</td><td>{{ number_format($d['pricing']['total']/100,2) }}</td></tr></tbody></table>
<p>Verified payment reference: {{ $d['payment_reference'] }}</p>
<p class="meta">This is a commercial invoice. It is not a validated MyInvois e-Invoice. Any required regulatory submission or credit-note processing is handled separately.</p>
</body></html>
