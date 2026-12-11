<?php

use App\Services\CustomerWorkbookGuard;
use Illuminate\Validation\ValidationException;
use Shuchkin\SimpleXLSX;
use Tests\Support\CustomerWorkbook;
use Tests\TestCase;

uses(TestCase::class);

it('accepts compressed Excel workbooks and preserves phone text for validation', function () {
    $archive = CustomerWorkbook::make([['Customer Name', 'Phone Number'], ['Example', '+60123456789']], true);
    app(CustomerWorkbookGuard::class)->validate($archive);
    $workbook = SimpleXLSX::parseData($archive);
    expect($workbook)->not->toBeFalse();
    expect($workbook->rows()[1][1])->toBe('+60123456789');
});

it('rejects workbook formulas external entity declarations and oversized archive entries before parsing', function () {
    foreach (['<worksheet><f>1+1</f></worksheet>', '<!DOCTYPE worksheet [<!ENTITY customer SYSTEM "file:///private">]><worksheet/>'] as $xml) {
        $archive = CustomerWorkbook::make([], true, $xml);
        expect(fn () => app(CustomerWorkbookGuard::class)->validate($archive))->toThrow(ValidationException::class);
    }
    $archive = CustomerWorkbook::make([['Customer Name', 'Phone Number']], true);
    $directory = strpos($archive, "PK\x01\x02");
    $oversized = substr_replace($archive, pack('V', 8 * 1024 * 1024 + 1), $directory + 24, 4);
    expect(fn () => app(CustomerWorkbookGuard::class)->validate($oversized))->toThrow(ValidationException::class);
});
