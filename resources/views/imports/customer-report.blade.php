<!DOCTYPE html>
<html lang="en">
<head>
    <meta charset="utf-8">
    <title>{{ $report['title'] }}</title>
    <style>
        @page { margin: 28px 32px 40px; }
        body { font-family: 'DejaVu Sans', sans-serif; font-size: 10px; color: #193c45; }
        .band { background: #0b3a46; color: #ffffff; padding: 16px 20px; border-radius: 8px; }
        .band .brand { font-size: 9px; letter-spacing: 2px; text-transform: uppercase; color: #8fe3ee; }
        .band h1 { font-size: 18px; margin: 4px 0 0; }
        .meta { width: 100%; margin: 14px 0 6px; border-collapse: collapse; }
        .meta td { padding: 3px 0; vertical-align: top; }
        .meta .k { width: 90px; color: #5b6b73; }
        h2 { font-size: 11px; text-transform: uppercase; letter-spacing: 1px; color: #0b3a46; margin: 18px 0 8px; }
        .summary { width: 100%; border-collapse: separate; border-spacing: 6px 0; margin: 0 -6px; }
        .summary td { border: 1px solid #c9d6db; border-radius: 6px; padding: 8px 10px; text-align: left; }
        .summary .n { font-size: 16px; font-weight: bold; }
        .summary .l { font-size: 8px; color: #5b6b73; text-transform: uppercase; letter-spacing: 0.5px; }
        .t-ok { border-top: 3px solid #10b981 !important; }
        .t-warn { border-top: 3px solid #d4a017 !important; }
        .t-bad { border-top: 3px solid #ef4444 !important; }
        .t-neutral { border-top: 3px solid #0b3a46 !important; }
        table.rows { width: 100%; border-collapse: collapse; }
        table.rows th { background: #0b3a46; color: #ffffff; text-align: left; padding: 7px 8px; font-size: 9px; text-transform: uppercase; letter-spacing: 0.5px; }
        table.rows td { border-bottom: 1px solid #dfe8ec; padding: 7px 8px; vertical-align: top; }
        table.rows tr:nth-child(even) td { background: #f4f8fa; }
        .pill { display: inline-block; padding: 2px 7px; border-radius: 9px; font-size: 8.5px; font-weight: bold; white-space: nowrap; }
        .p-ok { background: #d1fae5; color: #065f46; }
        .p-warn { background: #fef3c7; color: #92400e; }
        .p-bad { background: #fee2e2; color: #991b1b; }
        .p-neutral { background: #e2e8f0; color: #334155; }
        .empty { padding: 16px; text-align: center; color: #065f46; background: #ecfdf5; border-radius: 6px; }
        .foot { margin-top: 16px; font-size: 8px; color: #5b6b73; }
    </style>
</head>
<body>
    <div class="band">
        <div class="brand">SkyBound HQ · Command Centre</div>
        <h1>{{ $report['title'] }}</h1>
    </div>
    <table class="meta">
        <tr><td class="k">Branch</td><td>{{ $report['branch'] }}</td></tr>
        <tr><td class="k">Generated</td><td>{{ $report['generated'] }}</td></tr>
        <tr><td class="k">Import status</td><td>{{ $report['stage'] }}</td></tr>
    </table>

    <h2>Summary</h2>
    <table class="summary">
        <tr>
            @foreach ($report['summary'] as $item)
                <td class="t-{{ $item['tone'] }}">
                    <div class="n">{{ $item['count'] }}</div>
                    <div class="l">{{ $item['label'] }}</div>
                </td>
            @endforeach
        </tr>
    </table>

    <h2>Rows needing attention ({{ count($report['rows']) }})</h2>
    @if ($report['rows'])
        <table class="rows">
            <thead>
                <tr><th style="width: 70px">Row</th><th style="width: 110px">Status</th><th>Details</th></tr>
            </thead>
            <tbody>
                @foreach ($report['rows'] as $row)
                    <tr>
                        <td>{{ $row['row'] }}</td>
                        <td><span class="pill p-{{ $row['tone'] }}">{{ $row['label'] }}</span></td>
                        <td>{{ $row['details'] }}</td>
                    </tr>
                @endforeach
            </tbody>
        </table>
    @else
        <div class="empty">No errors. Every selected row was imported or updated.</div>
    @endif

    <p class="foot">Row numbers refer to the uploaded spreadsheet (row 1 is the header). Customer names, phone and IC numbers are intentionally excluded from this report.</p>
</body>
</html>
