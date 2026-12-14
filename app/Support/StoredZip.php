<?php

namespace App\Support;

/** Minimal uncompressed ZIP writer for small generated XLSX files (no ext-zip dependency). */
final class StoredZip
{
    /** @param array<string, string> $entries path => contents */
    public static function pack(array $entries): string
    {
        $archive = '';
        $directory = '';
        foreach ($entries as $name => $data) {
            $offset = strlen($archive);
            $crc = crc32($data);
            $size = strlen($data);
            $archive .= "PK\x03\x04".pack('vvvvvVVVvv', 20, 0, 0, 0, 33, $crc, $size, $size, strlen($name), 0).$name.$data;
            $directory .= "PK\x01\x02".pack('vvvvvvVVVvvvvvVV', 20, 20, 0, 0, 0, 33, $crc, $size, $size, strlen($name), 0, 0, 0, 0, 0, $offset).$name;
        }

        return $archive.$directory."PK\x05\x06".pack('vvvvVVv', 0, 0, count($entries), count($entries), strlen($directory), strlen($archive), 0);
    }
}
