<?php

namespace App\Services\Billing;

use App\Models\Billing\Payment;
use App\Models\Billing\Subscription;

interface PaymentProvider
{
    public function createCheckout(Subscription $order, string $method, ?string $bank): Payment;

    public function getPaymentStatus(Payment $payment): string;

    public function verifyPaymentEvent(Subscription $order, Payment $payment, string $scenario): SimulatedPaymentEvent;
}
