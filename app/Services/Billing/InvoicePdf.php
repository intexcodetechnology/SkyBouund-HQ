<?php

namespace App\Services\Billing;

use App\Models\Billing\Invoice;
use Dompdf\Dompdf;
use Dompdf\Options;

final class InvoicePdf
{
    public function render(Invoice $invoice, string $type = 'invoice'): string
    {
        abort_unless(in_array($type, ['invoice', 'receipt'], true), 422);
        $options = new Options;
        $options->set('isRemoteEnabled', false);
        $options->set('isPhpEnabled', false);
        $options->set('defaultFont', 'DejaVu Sans');
        $options->set('chroot', storage_path('app'));
        $options->set('tempDir', storage_path('app/private'));
        $pdf = new Dompdf($options);
        $pdf->loadHtml(view('billing.invoice', ['invoice' => $invoice, 'd' => $invoice->document, 'documentType' => $type])->render());
        $pdf->setPaper('A4');
        $pdf->render();

        return $pdf->output();
    }
}
