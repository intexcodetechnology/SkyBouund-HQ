<?php

namespace App\Mail;

use App\Models\Billing\Invoice;
use App\Services\Billing\InvoicePdf;
use Illuminate\Mail\Mailable;

final class BillingMessage extends Mailable
{
    /** @param array<string, mixed> $details */
    public function __construct(public string $heading, public array $details, public string $eventKey) {}

    public function build(): static
    {
        $this->subject($this->heading)->view('billing.email', ['heading' => $this->heading, 'details' => $this->details]);
        $this->withSymfonyMessage(fn ($m) => $m->getHeaders()->addIdHeader('Message-ID', hash('sha256', $this->eventKey).'@'.(parse_url(config('app.url'), PHP_URL_HOST) ?: 'skybound.local')));
        if (! empty($this->details['invoice_id'])) {
            $invoice = Invoice::whereKey($this->details['invoice_id'])->firstOrFail();
            $type = ($this->details['document_type'] ?? 'invoice') === 'receipt' ? 'receipt' : 'invoice';
            $this->attachData(app(InvoicePdf::class)->render($invoice, $type), $invoice->number.($type === 'receipt' ? '-receipt' : '').'.pdf', ['mime' => 'application/pdf']);
        }

        return $this;
    }
}
