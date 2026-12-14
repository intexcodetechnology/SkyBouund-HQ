<?php

return [
    // A production environment can never enable simulated settlements.
    'dummy_enabled' => env('DUMMY_GATEWAY_ENABLED', true),
];
