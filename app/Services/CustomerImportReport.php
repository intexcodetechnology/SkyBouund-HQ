<?php

namespace App\Services;

use App\Models\CustomerImportBatch;
use App\Services\Tenancy\TenantContext;
use App\Support\StoredZip;
use Dompdf\Dompdf;
use Dompdf\Options;
use Illuminate\Support\Facades\DB;

/**
 * Error report for a customer import in CSV, XLSX or PDF.
 * Contains spreadsheet row numbers, statuses and validation messages only:
 * never names, phone numbers, IC numbers or other customer values.
 */
final class CustomerImportReport
{
    public const FORMATS = ['csv', 'xlsx', 'pdf'];

    private const LABELS = [
        'valid' => 'Ready to import', 'invalid' => 'Invalid', 'duplicate' => 'Possible duplicate',
        'imported' => 'Imported', 'updated' => 'Updated', 'skipped' => 'Skipped', 'removed' => 'Removed', 'failed' => 'Failed',
    ];

    private const SUMMARY_LABELS = ['total' => 'Rows in file'];

    /**
     * @return array{title: string, branch: string, generated: string, stage: string, summary: list<array{label: string, count: int, tone: string}>, rows: list<array{row: int, status: string, label: string, tone: string, details: string}>}
     */
    public function data(CustomerImportBatch $batch): array
    {
        $scope = app(TenantContext::class)->current();
        $branch = DB::table('branches')->where('organisation_id', $scope['organisation_id'])->where('id', $scope['branch_id'])->value('name');
        $rows = [];
        foreach ($batch->report ?? [] as $row) {
            if ($row['errors']) {
                $rows[] = ['row' => (int) $row['row'], 'status' => $row['status'], 'label' => $this->label($row['status']), 'tone' => $this->tone($row['status']), 'details' => implode(' ', $row['errors'])];
            }
        }
        $summary = [];
        foreach ($batch->summary ?? [] as $key => $count) {
            $summary[] = ['label' => self::SUMMARY_LABELS[$key] ?? $this->label($key), 'count' => (int) $count, 'tone' => $key === 'total' ? 'neutral' : $this->tone($key)];
        }

        return [
            'title' => 'Customer import error report',
            'branch' => (string) ($branch ?? '—'),
            'generated' => now()->timezone(config('app.timezone'))->format('d M Y, H:i T'),
            'stage' => $batch->status === 'completed' ? 'Completed' : 'Preview (not imported yet)',
            'summary' => $summary,
            'rows' => $rows,
        ];
    }

    public function csv(CustomerImportBatch $batch): string
    {
        $output = fopen('php://temp', 'w+b');
        if ($output === false) {
            throw new \RuntimeException('Unable to build the import report.');
        }
        fwrite($output, "\xEF\xBB\xBF"); // UTF-8 BOM so Excel opens it correctly.
        fputcsv($output, ['Spreadsheet Row', 'Status', 'Details'], ',', '"', '');
        foreach ($this->data($batch)['rows'] as $row) {
            fputcsv($output, [$row['row'], $row['label'], $this->safe($row['details'])], ',', '"', '');
        }
        rewind($output);
        $csv = (string) stream_get_contents($output);
        fclose($output);

        return $csv;
    }

    public function xlsx(CustomerImportBatch $batch): string
    {
        $data = $this->data($batch);
        $sheet = [];
        $sheet[] = [[$data['title'], 1]];
        $sheet[] = [['Branch', 2], [$data['branch'], 0]];
        $sheet[] = [['Generated', 2], [$data['generated'], 0]];
        $sheet[] = [['Import status', 2], [$data['stage'], 0]];
        $sheet[] = [];
        $sheet[] = [['Summary', 8]];
        foreach ($data['summary'] as $item) {
            $sheet[] = [[$item['label'], 0], [$item['count'], 9]];
        }
        $sheet[] = [];
        $header = count($sheet) + 1;
        $sheet[] = [['Spreadsheet Row', 3], ['Status', 3], ['Details', 3]];
        $tones = ['ok' => 5, 'warn' => 6, 'bad' => 7, 'neutral' => 4];
        foreach ($data['rows'] as $row) {
            $sheet[] = [[$row['row'], 9], [$row['label'], $tones[$row['tone']]], [$this->safe($row['details']), 4]];
        }
        if (! $data['rows']) {
            $sheet[] = [['No errors. Every selected row was imported or updated.', 4]];
        }
        $last = count($sheet);

        $xml = '';
        foreach ($sheet as $index => $cells) {
            $number = $index + 1;
            $xml .= '<row r="'.$number.'">';
            foreach ($cells as $column => [$value, $style]) {
                $ref = chr(65 + $column).$number;
                $xml .= is_int($value)
                    ? '<c r="'.$ref.'" s="'.$style.'"><v>'.$value.'</v></c>'
                    : '<c r="'.$ref.'" s="'.$style.'" t="inlineStr"><is><t xml:space="preserve">'.htmlspecialchars($value, ENT_XML1, 'UTF-8').'</t></is></c>';
            }
            $xml .= '</row>';
        }

        $styles = '<styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">'
            .'<fonts count="8">'
            .'<font><sz val="11"/><name val="Calibri"/></font>'
            .'<font><b/><sz val="16"/><color rgb="FF0B3A46"/><name val="Calibri"/></font>'
            .'<font><sz val="10"/><color rgb="FF5B6B73"/><name val="Calibri"/></font>'
            .'<font><b/><sz val="11"/><color rgb="FFFFFFFF"/><name val="Calibri"/></font>'
            .'<font><b/><sz val="12"/><color rgb="FF0B3A46"/><name val="Calibri"/></font>'
            .'<font><b/><sz val="11"/><color rgb="FF065F46"/><name val="Calibri"/></font>'
            .'<font><b/><sz val="11"/><color rgb="FF92400E"/><name val="Calibri"/></font>'
            .'<font><b/><sz val="11"/><color rgb="FF991B1B"/><name val="Calibri"/></font>'
            .'</fonts>'
            .'<fills count="6">'
            .'<fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill>'
            .'<fill><patternFill patternType="solid"><fgColor rgb="FF0B3A46"/></patternFill></fill>'
            .'<fill><patternFill patternType="solid"><fgColor rgb="FFD1FAE5"/></patternFill></fill>'
            .'<fill><patternFill patternType="solid"><fgColor rgb="FFFEF3C7"/></patternFill></fill>'
            .'<fill><patternFill patternType="solid"><fgColor rgb="FFFEE2E2"/></patternFill></fill>'
            .'</fills>'
            .'<borders count="2"><border/><border><left style="thin"><color rgb="FFC9D6DB"/></left><right style="thin"><color rgb="FFC9D6DB"/></right><top style="thin"><color rgb="FFC9D6DB"/></top><bottom style="thin"><color rgb="FFC9D6DB"/></bottom></border></borders>'
            .'<cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs>'
            .'<cellXfs count="10">'
            .'<xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/>'
            .'<xf numFmtId="0" fontId="1" fillId="0" borderId="0" xfId="0" applyFont="1"/>'
            .'<xf numFmtId="0" fontId="2" fillId="0" borderId="0" xfId="0" applyFont="1"/>'
            .'<xf numFmtId="0" fontId="3" fillId="2" borderId="1" xfId="0" applyFont="1" applyFill="1" applyBorder="1"><alignment vertical="center"/></xf>'
            .'<xf numFmtId="0" fontId="0" fillId="0" borderId="1" xfId="0" applyBorder="1" applyAlignment="1"><alignment vertical="top" wrapText="1"/></xf>'
            .'<xf numFmtId="0" fontId="5" fillId="3" borderId="1" xfId="0" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment vertical="top"/></xf>'
            .'<xf numFmtId="0" fontId="6" fillId="4" borderId="1" xfId="0" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment vertical="top"/></xf>'
            .'<xf numFmtId="0" fontId="7" fillId="5" borderId="1" xfId="0" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment vertical="top"/></xf>'
            .'<xf numFmtId="0" fontId="4" fillId="0" borderId="0" xfId="0" applyFont="1"/>'
            .'<xf numFmtId="0" fontId="0" fillId="0" borderId="1" xfId="0" applyBorder="1" applyAlignment="1"><alignment horizontal="left" vertical="top"/></xf>'
            .'</cellXfs></styleSheet>';

        $worksheet = '<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">'
            .'<dimension ref="A1:C'.$last.'"/>'
            .'<sheetViews><sheetView workbookViewId="0" showGridLines="0"><pane ySplit="'.$header.'" topLeftCell="A'.($header + 1).'" activePane="bottomLeft" state="frozen"/></sheetView></sheetViews>'
            .'<cols><col min="1" max="1" width="18" customWidth="1"/><col min="2" max="2" width="24" customWidth="1"/><col min="3" max="3" width="90" customWidth="1"/></cols>'
            .'<sheetData>'.$xml.'</sheetData>'
            .($data['rows'] ? '<autoFilter ref="A'.$header.':C'.$last.'"/>' : '')
            .'<mergeCells count="1"><mergeCell ref="A1:C1"/></mergeCells>'
            .'<pageSetup orientation="landscape" fitToWidth="1" fitToHeight="0"/>'
            .'</worksheet>';

        return StoredZip::pack([
            '[Content_Types].xml' => '<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/><Override PartName="/xl/worksheets/sheet1.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/><Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/></Types>',
            '_rels/.rels' => '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/></Relationships>',
            'xl/workbook.xml' => '<workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><sheets><sheet name="Import errors" sheetId="1" r:id="rId1"/></sheets>'.($data['rows'] ? '<definedNames><definedName name="_xlnm._FilterDatabase" localSheetId="0" hidden="1">\'Import errors\'!$A$'.$header.':$C$'.$last.'</definedName></definedNames>' : '').'</workbook>',
            'xl/_rels/workbook.xml.rels' => '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet1.xml"/><Relationship Id="rId2" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/></Relationships>',
            'xl/styles.xml' => $styles,
            'xl/worksheets/sheet1.xml' => $worksheet,
        ]);
    }

    public function pdf(CustomerImportBatch $batch): string
    {
        $options = new Options;
        $options->set('isRemoteEnabled', false);
        $options->set('isPhpEnabled', false);
        $options->set('defaultFont', 'DejaVu Sans');
        $options->set('chroot', storage_path('app'));
        $options->set('tempDir', storage_path('app/private'));
        $pdf = new Dompdf($options);
        $pdf->loadHtml(view('imports.customer-report', ['report' => $this->data($batch)])->render());
        $pdf->setPaper('A4');
        $pdf->render();

        return $pdf->output();
    }

    private function label(string $status): string
    {
        return self::LABELS[$status] ?? ucfirst(str_replace('_', ' ', $status));
    }

    private function tone(string $status): string
    {
        return match ($status) {
            'valid', 'imported', 'updated' => 'ok',
            'duplicate', 'skipped', 'removed' => 'warn',
            'invalid', 'failed' => 'bad',
            default => 'neutral',
        };
    }

    /** Neutralise spreadsheet formula prefixes in free text. */
    private function safe(string $value): string
    {
        return preg_match('/^[=+\-@\t\r]/', $value) ? "'".$value : $value;
    }
}
