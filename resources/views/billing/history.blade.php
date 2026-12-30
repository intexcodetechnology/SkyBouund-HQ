<!DOCTYPE html>
<html lang="en">
<head>
    <meta charset="utf-8">
    <title>Billing history</title>
    <style>
        @page { margin: 28px 32px 40px; }
        body { font-family: 'DejaVu Sans', sans-serif; font-size: 9px; color: #1a1714; }
        .band { background: #111111; color: #ffffff; padding: 16px 20px; border-radius: 8px; }
        .band .brand { font-size: 9px; letter-spacing: 2px; text-transform: uppercase; color: #f5b800; }
        .band h1 { font-size: 18px; margin: 4px 0 0; }
        .test { border: 1px solid #9a6700; color: #9a6700; padding: 8px 12px; margin-top: 12px; font-weight: bold; }
        .meta { width: 100%; margin: 14px 0; border-collapse: collapse; }
        .meta td { padding: 3px 0; vertical-align: top; }
        .meta .k { width: 90px; color: #5c5446; }
        table.rows { width: 100%; border-collapse: collapse; }
        table.rows th { background: #111111; color: #ffffff; text-align: left; padding: 6px; font-size: 8px; }
        table.rows td { border-bottom: 1px solid #ece6d8; padding: 6px; vertical-align: top; }
        table.rows tr { page-break-inside: avoid; }
        table.rows .num { text-align: right; white-space: nowrap; }
        table.rows .total td { font-weight: bold; background: #faf7ef; }
        .ref { font-size: 7px; color: #5c5446; }
        .note { font-size: 8px; color: #5c5446; margin-top: 14px; }
    </style>
</head>
<body>
    <div class="band">
        <div class="brand">SkyBound HQ</div>
        <h1>Billing history</h1>
    </div>
    @if ($hasTest)
        <div class="test">Includes TEST payments. No real money was charged for them. Not valid for payment or tax purposes.</div>
    @endif
    <table class="meta">
        <tr><td class="k">Organization</td><td>{{ $organisation }}</td><td class="k">Period</td><td>{{ $filters['from'] || $filters['to'] ? ($filters['from'] ?? 'Start').' to '.($filters['to'] ?? 'today') : 'All dates' }}</td></tr>
        <tr><td class="k">Billing email</td><td>{{ $email }}</td><td class="k">Status</td><td>{{ $filters['status'] ? ucfirst($filters['status']) : 'All' }}</td></tr>
        <tr><td class="k">Generated</td><td>{{ $generated }} ({{ $timezone }})</td><td class="k">Type</td><td>{{ $filters['type'] ? $types[$filters['type']] : 'All' }}</td></tr>
    </table>
    <table class="rows">
        <thead><tr><th>Date</th><th>Description</th><th>Invoice / reference</th><th>Method</th><th>Status</th><th class="num">Amount (MYR)</th></tr></thead>
        <tbody>
            @forelse ($payments as $payment)
                <tr>
                    <td>{{ ($payment->verified_at ?? $payment->created_at)->setTimezone($timezone)->format('d M Y') }}</td>
                    <td>{{ $payment->subscription->snapshot['name'] ?? 'Subscription payment' }}</td>
                    <td>{{ $payment->invoice?->number ?? '—' }}<div class="ref">{{ $payment->verified_reference ?? $payment->submitted_reference }}</div></td>
                    <td>{{ match ($payment->payment_method) { 'dummy_card' => 'Test card', 'dummy_fpx' => 'Test FPX', default => $payment->provider === 'dummy' ? 'Test bank' : ucfirst($payment->provider) } }}</td>
                    <td>{{ ucfirst(str_replace('_', ' ', $payment->status)) }}</td>
                    <td class="num">{{ number_format($payment->amount / 100, 2) }}</td>
                </tr>
            @empty
                <tr><td colspan="6">No payments match these filters.</td></tr>
            @endforelse
            <tr class="total"><td colspan="5">Total paid</td><td class="num">{{ number_format($paidTotal / 100, 2) }}</td></tr>
        </tbody>
    </table>
    <p class="note">{{ $total }} record(s) match.@if ($total > $payments->count()) Only the latest {{ $payments->count() }} are listed; the total covers all of them.@endif The total counts paid records only. This is a summary, not an invoice.</p>
</body>
</html>
