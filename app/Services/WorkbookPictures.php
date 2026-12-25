<?php

namespace App\Services;

use DOMDocument;
use DOMXPath;
use ZipArchive;

/**
 * Finds the pictures placed on the first worksheet of an .xlsx workbook and
 * returns their raw bytes keyed by 1-based sheet row number.
 *
 * Both ways Excel stores a picture are read:
 *  - "Place over Cells": a drawing anchored to a cell (xl/drawings/*.xml).
 *  - "Place in Cell": a rich value referenced from the cell (xl/richData/*).
 *
 * The workbook must already have passed CustomerWorkbookGuard (no DTDs or
 * entities, bounded sizes). Anything unreadable is skipped, never fatal.
 */
final class WorkbookPictures
{
    private const REL = 'http://schemas.openxmlformats.org/officeDocument/2006/relationships';

    private ZipArchive $zip;

    /** @return array<int, string> */
    public function byRow(string $path): array
    {
        $this->zip = new ZipArchive;
        if ($this->zip->open($path, ZipArchive::RDONLY) !== true) {
            return [];
        }
        try {
            $sheet = $this->firstSheet();
            if (! $sheet) {
                return [];
            }

            // A floating picture wins over an in-cell one on the same row.
            return $this->floating($sheet) + $this->inCell($sheet);
        } catch (\Throwable) {
            return [];
        } finally {
            $this->zip->close();
        }
    }

    private function firstSheet(): ?string
    {
        $workbook = $this->xpath('xl/workbook.xml');
        $id = $workbook?->evaluate('string(//*[local-name()="sheet"][1]/@*[local-name()="id"])');

        return $id ? $this->rels('xl/workbook.xml')[$id] ?? null : null;
    }

    /** @return array<int, string> */
    private function floating(string $sheet): array
    {
        $pictures = [];
        foreach ($this->relsOfType($sheet, '/drawing') as $drawing) {
            $xml = $this->xpath($drawing);
            if (! $xml) {
                continue;
            }
            $targets = $this->rels($drawing);
            foreach ($xml->query('//*[local-name()="twoCellAnchor" or local-name()="oneCellAnchor"]') as $anchor) {
                $row = $xml->evaluate('string(./*[local-name()="from"]/*[local-name()="row"])', $anchor);
                $embed = $xml->evaluate('string(.//*[local-name()="blip"]/@*[local-name()="embed"])', $anchor);
                $bytes = $embed && isset($targets[$embed]) ? $this->zip->getFromName($targets[$embed]) : false;
                if (is_numeric($row) && $bytes !== false) {
                    $pictures[(int) $row + 1] ??= $bytes;
                }
            }
        }

        return $pictures;
    }

    /** @return array<int, string> */
    private function inCell(string $sheet): array
    {
        $xml = $this->zip->getFromName($sheet);
        if ($xml === false || ! str_contains($xml, ' vm="')) {
            return [];
        }
        $images = $this->richImages();
        if (! $images) {
            return [];
        }
        $pictures = [];
        preg_match_all('/<(?:\w+:)?c\b([^>]*)>/', $xml, $cells);
        foreach ($cells[1] as $attributes) {
            if (preg_match('/\br="[A-Z]+(\d+)"/', $attributes, $ref) && preg_match('/\bvm="(\d+)"/', $attributes, $vm)) {
                $bytes = $images[(int) $vm[1]] ?? null;
                if ($bytes !== null) {
                    $pictures[(int) $ref[1]] ??= $bytes;
                }
            }
        }

        return $pictures;
    }

    /**
     * Maps each 1-based cell value-metadata index (the cell's vm attribute) to picture bytes.
     *
     * @return array<int, string>
     */
    private function richImages(): array
    {
        $metadata = $this->xpath('xl/metadata.xml');
        $values = $this->xpath('xl/richData/rdrichvalue.xml');
        $structures = $this->xpath('xl/richData/rdrichvaluestructure.xml');
        $relations = $this->xpath('xl/richData/richValueRel.xml');
        if (! $metadata || ! $values || ! $structures || ! $relations) {
            return [];
        }
        // Rich value index for each future-metadata block.
        $richIndex = [];
        foreach ($metadata->query('//*[local-name()="futureMetadata"][@name="XLRICHVALUE"]/*[local-name()="bk"]') as $block) {
            $richIndex[] = $metadata->evaluate('string(.//*[local-name()="rvb"]/@i)', $block);
        }
        // Position of the picture key in each rich value structure.
        $keyAt = [];
        foreach ($structures->query('//*[local-name()="s"]') as $s => $structure) {
            foreach ($structures->query('./*[local-name()="k"]', $structure) as $k => $key) {
                if ($key->getAttribute('n') === '_rvRel:LocalImageIdentifier') {
                    $keyAt[$s] = $k;
                }
            }
        }
        $relTargets = $this->rels('xl/richData/richValueRel.xml');
        $relIds = [];
        foreach ($relations->query('//*[local-name()="rel"]') as $rel) {
            $relIds[] = $rel->getAttributeNS(self::REL, 'id');
        }
        $images = [];
        foreach ($metadata->query('//*[local-name()="valueMetadata"]/*[local-name()="bk"]') as $vm => $block) {
            $future = $metadata->evaluate('string(./*[local-name()="rc"]/@v)', $block);
            $rv = is_numeric($future) ? ($richIndex[(int) $future] ?? '') : '';
            $value = is_numeric($rv) ? $values->query('//*[local-name()="rv"]')->item((int) $rv) : null;
            if (! $value) {
                continue;
            }
            $position = $keyAt[(int) $value->getAttribute('s')] ?? null;
            $relIndex = $position === null ? null : $values->query('./*[local-name()="v"]', $value)->item($position)?->textContent;
            $target = is_numeric($relIndex) ? ($relTargets[$relIds[(int) $relIndex] ?? ''] ?? null) : null;
            $bytes = $target ? $this->zip->getFromName($target) : false;
            if ($bytes !== false) {
                $images[$vm + 1] = $bytes;
            }
        }

        return $images;
    }

    /** @return list<string> */
    private function relsOfType(string $part, string $typeSuffix): array
    {
        $xml = $this->xpath($this->relsPath($part));
        $targets = [];
        foreach ($xml?->query('//*[local-name()="Relationship"]') ?? [] as $rel) {
            if (str_ends_with($rel->getAttribute('Type'), $typeSuffix)) {
                $targets[] = $this->resolve($part, $rel->getAttribute('Target'));
            }
        }

        return $targets;
    }

    /** @return array<string, string> relationship id => archive path */
    private function rels(string $part): array
    {
        $xml = $this->xpath($this->relsPath($part));
        $targets = [];
        foreach ($xml?->query('//*[local-name()="Relationship"]') ?? [] as $rel) {
            $targets[$rel->getAttribute('Id')] = $this->resolve($part, $rel->getAttribute('Target'));
        }

        return $targets;
    }

    private function relsPath(string $part): string
    {
        return dirname($part).'/_rels/'.basename($part).'.rels';
    }

    private function resolve(string $part, string $target): string
    {
        if (str_starts_with($target, '/')) {
            return ltrim($target, '/');
        }
        $segments = [];
        foreach (explode('/', dirname($part).'/'.$target) as $segment) {
            if ($segment === '..') {
                array_pop($segments);
            } elseif ($segment !== '.' && $segment !== '') {
                $segments[] = $segment;
            }
        }

        return implode('/', $segments);
    }

    private function xpath(string $name): ?DOMXPath
    {
        $xml = $this->zip->getFromName($name);
        if ($xml === false || $xml === '') {
            return null;
        }
        $document = new DOMDocument;
        if (! @$document->loadXML($xml, LIBXML_NONET | LIBXML_COMPACT)) {
            return null;
        }

        return new DOMXPath($document);
    }
}
