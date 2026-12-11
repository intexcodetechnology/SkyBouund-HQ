<?php

// Isolated parser. Never execute macros/formulas or echo uploaded cell values on failure.
require __DIR__.'/../vendor/autoload.php';

use Shuchkin\SimpleXLS;

try {
    $path = $argv[1] ?? '';
    if (! is_file($path) || filesize($path) > 2 * 1024 * 1024) {
        exit(1);
    }
    $workbook = SimpleXLS::parseFile($path);
    if (! $workbook || empty($workbook->sheets[0]) || $workbook->sheets[0]['numRows'] > 501 || $workbook->sheets[0]['numCols'] > 40) {
        exit(1);
    }
    $workbook->setDateTimeFormat('Y-m-d');
    $rows = [];
    foreach ($workbook->rowsEx(0, 502) as $cells) {
        $row = [];
        foreach ($cells as $cell) {
            if (in_array($cell['type'] ?? 0, [SimpleXLS::TYPE_FORMULA, SimpleXLS::TYPE_FORMULA2], true)) {
                exit(1);
            }
            $value = $cell['value'] ?? '';
            if (($cell['t'] ?? '') === 'd' && isset($cell['raw'])) {
                $value = gmdate('Y-m-d', (int) $cell['raw']);
            }
            $row[] = (string) $value;
        }
        $rows[] = $row;
    }
    echo json_encode(['rows' => $rows], JSON_THROW_ON_ERROR | JSON_INVALID_UTF8_SUBSTITUTE);
} catch (Throwable) {
    exit(1);
}
