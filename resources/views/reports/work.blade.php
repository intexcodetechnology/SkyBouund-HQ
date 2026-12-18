<!DOCTYPE html>
<html lang="en">
<head>
    <meta charset="utf-8">
    <title>Agent work report</title>
    <style>
        @page { margin: 28px 32px 40px; }
        body { font-family: 'DejaVu Sans', sans-serif; font-size: 9px; color: #193c45; }
        .band { background: #0b3a46; color: #ffffff; padding: 16px 20px; border-radius: 8px; }
        .band .brand { font-size: 9px; letter-spacing: 2px; text-transform: uppercase; color: #8fe3ee; }
        .band h1 { font-size: 18px; margin: 4px 0 0; }
        .meta { width: 100%; margin: 14px 0 6px; border-collapse: collapse; }
        .meta td { padding: 3px 0; vertical-align: top; }
        .meta .k { width: 80px; color: #5b6b73; }
        h2 { font-size: 11px; text-transform: uppercase; letter-spacing: 1px; color: #0b3a46; margin: 18px 0 8px; }
        table.rows { width: 100%; border-collapse: collapse; }
        table.rows th { background: #0b3a46; color: #ffffff; text-align: left; padding: 6px; font-size: 8px; }
        table.rows td { border-bottom: 1px solid #dfe8ec; padding: 6px; vertical-align: top; }
        table.rows tr { page-break-inside: avoid; }
        table.rows .num { text-align: right; }
        table.rows .total td { font-weight: bold; background: #f4f8fa; }
        .note, .foot { font-size: 8px; color: #5b6b73; }
        .foot { margin-top: 16px; }
    </style>
</head>
<body>
    <div class="band">
        <div class="brand">SkyBound HQ · Command Centre</div>
        <h1>Agent work report</h1>
    </div>
    <table class="meta">
        <tr><td class="k">Branch</td><td>{{ $branch }}</td><td class="k">Agent</td><td>{{ $agent }}</td></tr>
        <tr><td class="k">Period</td><td>{{ $period['from'] }} to {{ $period['to'] }}</td><td class="k">Generated</td><td>{{ $generated }} ({{ $timezone }})</td></tr>
    </table>

    <h2>Agent performance</h2>
    <table class="rows">
        <thead>
            <tr>
                <th>Agent</th><th class="num">Customers</th>
                @foreach ($outcomes as $label)<th class="num">{{ $label }}</th>@endforeach
                <th class="num">Open follow-ups</th><th class="num">Overdue</th>
            </tr>
        </thead>
        <tbody>
            @foreach ($performance as $row)
                <tr>
                    <td>{{ $row['name'] }}</td><td class="num">{{ $row['customers'] }}</td>
                    @foreach ($row['results'] as $count)<td class="num">{{ $count }}</td>@endforeach
                    <td class="num">{{ $row['open'] }}</td><td class="num">{{ $row['overdue'] }}</td>
                </tr>
            @endforeach
            @if (count($performance) > 1)
                <tr class="total">
                    <td>Total</td><td class="num">{{ $totals['customers'] }}</td>
                    @foreach ($totals['results'] as $count)<td class="num">{{ $count }}</td>@endforeach
                    <td class="num">{{ $totals['open'] }}</td><td class="num">{{ $totals['overdue'] }}</td>
                </tr>
            @endif
        </tbody>
    </table>
    <p class="note">Each customer counts once per agent, under the last result that agent set in the period. Follow-ups are as of today.</p>

    <h2>Work records</h2>
    @if ($shortened)
        <p class="note">Showing the latest {{ count($rows) }} records. Download the work records CSV for the full list.</p>
    @endif
    @if (count($rows))
        <table class="rows">
            <thead><tr><th>Date</th><th>Agent</th><th>Customer</th><th>Activity</th><th>Status change</th></tr></thead>
            <tbody>
                @foreach ($rows as $row)
                    <tr>
                        <td>{{ $row['local'] }}</td><td>{{ $row['agent'] }}</td><td>{{ $row['customer'] }}</td><td>{{ $row['activity'] }}</td>
                        <td>{{ $row['to'] ? ($row['from'] ? $row['from'].' → '.$row['to'] : $row['to']) : '—' }}</td>
                    </tr>
                @endforeach
            </tbody>
        </table>
    @else
        <p>No work recorded in this period.</p>
    @endif

    <p class="foot">Phone and IC numbers are not included. Spreadsheet imports are not counted as agent work. Call counts are unavailable until telephony is connected.</p>
</body>
</html>
