<?php

namespace Tests\Support;

/** Genuine BIFF8 workbook in an OLE compound document, with text cells. */
final class LegacyCustomerWorkbook
{
    public static function make(array $rows): string
    {
        $record = fn ($type, $data) => pack('vv', $type, strlen($data)).$data;
        $bof = fn ($type) => $record(0x0809, pack('vvvvVV', 0x0600, $type, 0x0DBB, 1997, 0, 6));
        $strings = [];
        foreach ($rows as $row) {
            foreach ($row as $value) {
                $strings[] = (string) $value;
            }
        }
        $sst = pack('VV', count($strings), count($strings));
        foreach ($strings as $value) {
            $sst .= pack('vC', strlen($value), 0).$value;
        }
        $bounds = fn ($offset) => $record(0x0085, pack('VCCCC', $offset, 0, 0, 9, 0).'Customers');
        $prefix = $bof(0x0005).$record(0x0042, pack('v', 1252));
        $tail = $record(0x00FC, $sst).$record(0x000A, '');
        $global = $prefix.$bounds(strlen($prefix.$bounds(0).$tail)).$tail;
        $sheet = $bof(0x0010).$record(0x0200, pack('VVvvv', 0, count($rows), 0, max(array_map('count', $rows)), 0));
        $index = 0;
        foreach ($rows as $r => $row) {
            foreach ($row as $c => $value) {
                $sheet .= $record(0x00FD, pack('vvvV', $r, $c, 0, $index++));
            }
        }
        $workbook = str_pad($global.$sheet.$record(0x000A, ''), 4096, "\0");
        if (strlen($workbook) !== 4096) {
            throw new \RuntimeException('Fixture too large');
        }
        $header = str_repeat("\0", 512);
        $header = substr_replace($header, hex2bin('d0cf11e0a1b11ae1'), 0, 8);
        foreach ([24 => pack('vvvv', 0x003E, 3, 0xFFFE, 9), 32 => pack('v', 6), 44 => pack('V', 1), 48 => pack('V', 1), 56 => pack('V', 4096), 60 => pack('V', 0xFFFFFFFE), 68 => pack('V', 0xFFFFFFFE)] as $offset => $value) {
            $header = substr_replace($header, $value, $offset, strlen($value));
        }
        $header = substr_replace($header, pack('V', 0).str_repeat(pack('V', 0xFFFFFFFF), 108), 76, 436);
        $fat = [0xFFFFFFFD, 0xFFFFFFFE, 3, 4, 5, 6, 7, 8, 9, 0xFFFFFFFE];
        $fat = pack('V*', ...array_pad($fat, 128, 0xFFFFFFFF));
        $entry = function ($name, $type, $start, $size, $child) {
            $data = str_repeat("\0", 128);
            $encoded = mb_convert_encoding($name."\0", 'UTF-16LE', 'UTF-8');
            $data = substr_replace($data, $encoded, 0, strlen($encoded));
            foreach ([64 => pack('vCC', strlen($encoded), $type, 1), 68 => pack('VVV', 0xFFFFFFFF, 0xFFFFFFFF, $child), 116 => pack('VVV', $start, $size, 0)] as $offset => $value) {
                $data = substr_replace($data, $value, $offset, strlen($value));
            }

            return $data;
        };
        $directory = $entry('Root Entry', 5, 0xFFFFFFFE, 0, 1).$entry('Workbook', 2, 2, 4096, 0xFFFFFFFF).str_repeat("\0", 256);

        return $header.$fat.$directory.$workbook;
    }
}
