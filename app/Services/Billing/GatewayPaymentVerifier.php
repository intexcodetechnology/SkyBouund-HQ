<?php

namespace App\Services\Billing;

use Illuminate\Http\Request;

interface GatewayPaymentVerifier
{
    public function verify(Request $request): VerifiedGatewayPayment;
}
