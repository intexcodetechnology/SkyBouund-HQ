<?php

namespace Tests\Support;

/** Minimal XLSX fixture, without requiring the optional PHP zip extension. */
final class CustomerWorkbook
{
    public static function make(array $rows, bool $compressed = false, ?string $sheetXml = null): string
    {
        $sheet = '<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><dimension ref="A1:M'.count($rows).'"/><sheetData>';
        foreach ($rows as $index => $values) {
            $sheet .= '<row r="'.($index + 1).'">';
            foreach ($values as $column => $value) {
                $sheet .= '<c r="'.chr(65 + $column).($index + 1).'" t="inlineStr"><is><t>'.htmlspecialchars((string) $value, ENT_XML1, 'UTF-8').'</t></is></c>';
            }
            $sheet .= '</row>';
        }
        $sheet .= '</sheetData></worksheet>';
        $sheet = $sheetXml ?? $sheet;
        $entries = [
            '[Content_Types].xml' => '<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/><Override PartName="/xl/worksheets/sheet1.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/></Types>',
            '_rels/.rels' => '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/></Relationships>',
            'xl/workbook.xml' => '<workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><sheets><sheet name="Customers" sheetId="1" r:id="rId1"/></sheets></workbook>',
            'xl/_rels/workbook.xml.rels' => '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet1.xml"/></Relationships>',
            'xl/worksheets/sheet1.xml' => $sheet,
        ];
        $archive = '';
        $directory = '';
        foreach ($entries as $name => $data) {
            $offset = strlen($archive);
            $crc = crc32($data);
            $size = strlen($data);
            $encoded = $compressed ? gzdeflate($data) : $data;
            $encodedSize = strlen($encoded);
            $method = $compressed ? 8 : 0;
            $archive .= "PK\x03\x04".pack('vvvvvVVVvv', 20, 0, $method, 0, 0, $crc, $encodedSize, $size, strlen($name), 0).$name.$encoded;
            $directory .= "PK\x01\x02".pack('vvvvvvVVVvvvvvVV', 20, 20, 0, $method, 0, 0, $crc, $encodedSize, $size, strlen($name), 0, 0, 0, 0, 0, $offset).$name;
        }

        return $archive.$directory."PK\x05\x06".pack('vvvvVVv', 0, 0, count($entries), count($entries), strlen($directory), strlen($archive), 0);
    }
}
