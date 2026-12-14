<?php

namespace App\Services\Billing;

use App\Models\Billing\Payment;
use App\Models\Billing\Subscription;
use Illuminate\Support\Str;

final class DummyPaymentProvider implements PaymentProvider
{
    public const BANKS = ['Demo Bank A', 'Demo Bank B', 'Demo Bank C', 'Demo Bank D'];

    private function enabled(): void
    {
        abort_unless(app(BillingConfiguration::class)->dummyEnabled(), 404);
    }

    public function createCheckout(Subscription $order, string $method, ?string $bank): Payment
    {
        $this->enabled();
        abort_unless(in_array($method, ['dummy_card', 'dummy_fpx'], true), 422);
        abort_unless($order->payment_mode === 'dummy' && $order->status === 'pending_payment' && $order->checkout_expires_at?->isFuture(), 409);
        abort_unless($method !== 'dummy_fpx' || in_array($bank, self::BANKS, true), 422);

        return Payment::create(['subscription_id' => $order->id, 'provider' => 'dummy', 'payment_method' => $method,
            'bank_name' => $method === 'dummy_fpx' ? $bank : null, 'status' => 'pending', 'currency' => 'MYR',
            'amount' => $order->snapshot['total'], 'submitted_reference' => 'DUMMY-'.Str::uuid()]);
    }

    public function getPaymentStatus(Payment $payment): string
    {
        $this->enabled();
        abort_unless($payment->provider === 'dummy', 404);

        return $payment->fresh()->status;
    }

    public function verifyPaymentEvent(Subscription $order, Payment $payment, string $scenario): SimulatedPaymentEvent
    {
        $this->enabled();
        abort_unless($order->payment_mode === 'dummy' && $payment->provider === 'dummy' && $payment->subscription_id === $order->id, 404);
        abort_unless($payment->amount === (int) $order->snapshot['total'] && $payment->currency === 'MYR', 409);
        $scenarios = $payment->payment_method === 'dummy_card' ? ['paid', 'declined', 'failed', 'cancelled', 'pending'] : ['paid', 'failed', 'cancelled', 'pending'];
        abort_unless(in_array($scenario, $scenarios, true), 422);

        return new SimulatedPaymentEvent($scenario === 'declined' ? 'failed' : $scenario, $scenario,
            $scenario === 'paid' ? 'DUMMY-SETTLED-'.Str::uuid() : null);
    }
}
