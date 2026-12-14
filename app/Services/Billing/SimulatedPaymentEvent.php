<?php

namespace App\Services\Billing;

/** Only the environment-gated provider constructs these; never a live callback credential. */
final readonly class SimulatedPaymentEvent
{
    public function __construct(public string $status, public string $scenario, public ?string $reference) {}
}
