<?php

namespace App\Services;

use Illuminate\Http\UploadedFile;
use Illuminate\Validation\ValidationException;
use Shuchkin\SimpleXLSX;
use Symfony\Component\Process\PhpExecutableFinder;
use Symfony\Component\Process\Process;

final class CustomerSpreadsheetReader
{
    /** @return list<list<string>> */
    public function read(UploadedFile $file, bool $allowPictures = false): array
    {
        $extension = strtolower($file->getClientOriginalExtension());
        if ($extension === 'csv') {
            return $this->csv($file->getRealPath());
        }
        if ($extension === 'xls') {
            // Legacy OLE/BIFF parsing is isolated from the web worker and bounded.
            $php = (new PhpExecutableFinder)->find(false);
            if (! $php) {
                $this->fail('The Excel reader is unavailable. Contact your administrator.');
            }
            $process = new Process([$php, '-d', 'memory_limit=128M', '-d', 'display_errors=0', base_path('scripts/read-customer-xls.php'), $file->getRealPath()]);
            $process->setTimeout(10);
            try {
                $process->run();
                $result = json_decode($process->getOutput(), true, flags: JSON_THROW_ON_ERROR);
                if (! $process->isSuccessful() || ! isset($result['rows'])) {
                    $this->fail('The .xls file could not be read within the import limits. Use a valid unencrypted Excel workbook with values only.');
                }

                return $result['rows'];
            } catch (\Throwable $exception) {
                if ($exception instanceof ValidationException) {
                    throw $exception;
                }
                $this->fail('The .xls file could not be read within the import limits. Save it as .xlsx and try again.');
            }
        }
        $contents = file_get_contents($file->getRealPath());
        if ($contents === false) {
            $this->fail('The uploaded workbook could not be read. Upload it again.');
        }
        app(CustomerWorkbookGuard::class)->validate($contents, $allowPictures);
        $workbook = SimpleXLSX::parseFile($file->getRealPath());
        if (! $workbook instanceof SimpleXLSX) {
            $this->fail('The workbook could not be read. Use an unencrypted .xlsx or .xls file.');
        }
        $workbook->setDateTimeFormat('Y-m-d');
        [$columns, $rowCount] = $workbook->dimension();
        if ($columns > 40 || $rowCount > 501) {
            $this->fail('Use at most 40 columns and 500 customer rows on the first worksheet.');
        }
        // Style-free workbooks are valid XLSX too; the extended reader assumes styles.
        if (empty($workbook->cellFormats)) {
            return array_values(array_map(fn ($row) => array_values(array_map(fn ($value) => (string) $value, $row)), $workbook->rows(0, 502)));
        }
        $rows = [];
        foreach ($workbook->readRowsEx(0, 502) as $cells) {
            $rows[] = array_values(array_map(function ($cell) {
                $value = $cell['value'];
                // Honor explicit zero-padding formats without guessing lost digits.
                if (is_numeric($value) && preg_match('/^0{1,30}$/D', $cell['format'] ?? '')) {
                    return str_pad(sprintf('%.0f', (float) $value), strlen($cell['format']), '0', STR_PAD_LEFT);
                }

                return is_float($value) && floor($value) === $value ? sprintf('%.0f', $value) : (string) $value;
            }, $cells));
        }

        return $rows;
    }

    /** @return list<list<string>> */
    private function csv(string $path): array
    {
        $handle = fopen($path, 'rb');
        if ($handle === false) {
            $this->fail('The uploaded file could not be read. Upload it again.');
        }
        $rows = [];
        try {
            while (($row = fgetcsv($handle, 65536, ',', '"', '')) !== false) {
                $rows[] = array_map(fn ($value) => $value ?? '', $row);
                if (count($rows) > 501 || count($row) > 40) {
                    $this->fail('Use at most 40 columns and 500 customer rows.');
                }
            }
        } finally {
            fclose($handle);
        }

        return $rows;
    }

    private function fail(string $message): never
    {
        throw ValidationException::withMessages(['file' => $message]);
    }
}
