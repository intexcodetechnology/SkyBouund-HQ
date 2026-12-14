# Dummy Card and FPX payments

This is a development simulator. No bank, FPX operator or card network is connected. No real charges, recurring billing jobs, bank credentials or card credentials are involved.

## Setup

Run the additive migration `2026_12_14_000005_add_dummy_payment_methods.php` using your migration account. It adds nullable method, fictional bank and scenario columns to `payment_transactions`, without rewriting historical payments. Runtime accounts retain their existing table permissions.

`DUMMY_GATEWAY_ENABLED=true` is effective only in `APP_ENV=local`, or in `testing` while automated tests run. Changing this flag in production cannot enable test payments. Existing production live-gateway verification remains separate; no public live success callback is added.

## Checkout

After selecting the billing interval and entering subscription details, choose Card or FPX:

- Card shows fixed read-only `SB-TEST-CARD-ONLY`, `TEST-EXPIRY` and `TEST-CVV` tokens. These displayed values are not included in the request. The request carries only `dummy_card`, the `skybound_synthetic_card_v1` profile and a selected scenario.
- FPX requires Demo Bank A, B, C or D, then explicit authorization on the fictional bank screen. No passwords or OTPs are requested.

Both methods support paid, failed, cancelled and pending outcomes. Card additionally supports declined, persisted as `status=failed` with `simulation_scenario=declined`. Pending never automatically becomes paid. Cancel a pending attempt before changing method. Terminal failed/cancelled attempts can be retried, producing a separate saved attempt.

Unexpected request fields are rejected before validation can flash them. Never add editable PAN/CVV fields or use real credentials for tests. Keep request-body logging disabled for payment endpoints in any surrounding infrastructure.

## Architecture and integrity

`PaymentProvider` defines checkout creation, status lookup and event verification. `DummyPaymentProvider` is the environment-gated implementation. Provider resolution can be replaced later; live adapters must use authenticated authoritative provider events and must not inherit browser scenario controls. `GatewayPaymentVerifier` remains the separate live verification contract.

`PayFirstService` owns locked subscription/payment transitions. Amount and currency come from the server checkout snapshot. The payment belongs to the authorized checkout session or workspace. Paid replay is idempotent, and the unique invoice relationship prevents duplicate documents. The existing registration token, email verification and workspace activation checks remain in force.

New payments retain `provider=dummy` for compatibility and store `payment_method=dummy_card` or `dummy_fpx`. The billing interval is linked through the subscription. Historical dummy bank rows with a null method remain readable and are not relabeled as live payments.

## Documents and renewals

The confirmation screen downloads separate invoice and receipt PDFs using `?type=invoice` or `?type=receipt`. Both are generated from the persisted invoice/payment snapshot. The invoice uses its real invoice number; the receipt identifies the actual verified test transaction and related invoice. Both are marked TEST DOCUMENT — NOT VALID FOR PAYMENT OR TAX PURPOSES. Historical combined document snapshots retain their historical description.

Billing provides renewal through Plans → billing interval → checkout → payment method. Card renewals are tester-initiated simulations of a recurring cycle; nothing schedules a charge or saves a mandate. FPX always requires a new customer-authorized payment. Only paid verified renewals extend the period, starting after an existing active paid-through period or now when expired. Workspace identity and records are preserved.

Super Admin Payments shows persisted method, bank, scenario, plan, interval, amount, references, date, status, environment and invoice. Method filters work alongside status, dates and subscriber/organization search. Test refunds are environment-gated, audited state changes; they do not move money.

## Verification

Run the dual payment, pay-first journey and platform presentation feature suites with a dedicated test database (`phpunit.mysql.xml`). They cover outcomes, synthetic-only payloads, ownership, amount tampering, production restrictions, separate documents, admin filters, activation/recovery and failed/successful renewals.
