<?php

namespace App\Services;

use Illuminate\Validation\ValidationException;

/** Bound decompression before the XLSX reader parses any user-supplied XML. */
final class CustomerWorkbookGuard
{
    /**
     * With $allowPictures, embedded pictures (xl/media/*) are allowed: they are
     * bounded separately and skip the XML scan, since raw image bytes are not markup.
     */
    public function validate(string $archive, bool $allowPictures = false): void
    {
        $end = strrpos($archive, "PK\x05\x06");
        if ($end === false || strlen($archive) < $end + 22) {
            $this->reject();
        }
        $directory = unpack('ventries/Vsize/Voffset', substr($archive, $end + 10, 10));
        $media = 0;
        if ($directory['entries'] > ($allowPictures ? 1200 : 100) || $directory['entries'] === 0 || $end < $directory['offset'] + $directory['size'] || substr_count($archive, "PK\x03\x04") !== $directory['entries']) {
            $this->reject();
        }
        $position = $directory['offset'];
        $total = 0;
        $offsets = [];
        for ($entry = 0; $entry < $directory['entries']; $entry++) {
            if (substr($archive, $position, 4) !== "PK\x01\x02" || strlen($archive) < $position + 46) {
                $this->reject();
            }
            $meta = unpack('vflags/vmethod', substr($archive, $position + 8, 4));
            $sizes = unpack('Vcompressed/Vexpanded/vname/vextra/vcomment', substr($archive, $position + 20, 18));
            $offset = unpack('Voffset', substr($archive, $position + 42, 4))['offset'];
            if (in_array($offset, $offsets, true)) {
                $this->reject();
            }
            $offsets[] = $offset;
            if ($meta['flags'] & 1 || ! in_array($meta['method'], [0, 8], true) || $sizes['expanded'] > 8 * 1024 * 1024 || substr($archive, $offset, 4) !== "PK\x03\x04" || strlen($archive) < $offset + 30) {
                $this->reject();
            }
            $local = unpack('vname/vextra', substr($archive, $offset + 26, 4));
            $localMeta = unpack('vflags/vmethod', substr($archive, $offset + 6, 4));
            $localSizes = unpack('Vcompressed/Vexpanded', substr($archive, $offset + 18, 8));
            if ($localMeta !== $meta || (! ($meta['flags'] & 8) && ($localSizes['compressed'] !== $sizes['compressed'] || $localSizes['expanded'] !== $sizes['expanded']))) {
                $this->reject();
            }
            $start = $offset + 30 + $local['name'] + $local['extra'];
            if ($start + $sizes['compressed'] > $directory['offset']) {
                $this->reject();
            }
            $compressed = substr($archive, $start, $sizes['compressed']);
            $contents = $meta['method'] === 8 ? @gzinflate($compressed, 8 * 1024 * 1024) : $compressed;
            if ($contents === false || strlen($contents) !== $sizes['expanded']) {
                $this->reject();
            }
            $name = substr($archive, $position + 46, $sizes['name']);
            if ($allowPictures && preg_match('#^xl/media/[^/]+\.(?:png|jpe?g|gif|webp|bmp)$#iD', $name)) {
                $media += strlen($contents);
                if ($media > 48 * 1024 * 1024) {
                    $this->reject();
                }
                $position += 46 + $sizes['name'] + $sizes['extra'] + $sizes['comment'];

                continue;
            }
            $total += strlen($contents);
            if ($total > 8 * 1024 * 1024 || preg_match('/<!DOCTYPE|<!ENTITY|<(?:(?:\w+):)?f(?:\s|>)/i', $contents)) {
                $this->reject();
            }
            $position += 46 + $sizes['name'] + $sizes['extra'] + $sizes['comment'];
        }
    }

    private function reject(): never
    {
        throw ValidationException::withMessages(['file' => 'Use a valid, unencrypted .xlsx workbook with values only (no formulas), up to 8 MB expanded.']);
    }
}
