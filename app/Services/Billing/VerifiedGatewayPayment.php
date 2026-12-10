<?php

namespace App\Services\Billing;

// Future adapters must construct this only after server-side signature verification
// and authoritative amount/currency/event validation. There is intentionally no
// public gateway callback route or browser-success activation path yet.
final readonly class VerifiedGatewayPayment
{
    public function __construct(public string $provider, public string $eventId, public string $orderId, public int $amount, public string $currency, public string $settlementReference) {}
}
