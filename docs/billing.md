# Pay-first subscriptions

**Current authentication policy (10 December 2026):** Two-step verification is
disabled for all accounts. Fortify challenge/enrollment routes and mandatory
setup gates are removed. Existing enrolled users sign in without an authenticator
code. Email verification, normal password confirmation for sensitive operations,
roles and subscription checks remain in place. This supersedes older TOTP
requirements described below.


Platform authority and owner/subscriber routing are now defined in
[platform-portals.md](platform-portals.md). The existing owner uses the
subscription-exempt `/platform` portal; activated subscribers use canonical
`organization_admin` roles in their own paid workspaces.

The existing Laravel/Inertia application now provides a public landing page and
pricing, company registration, Fortify email verification, manual-payment
checkout, payment review, invoice PDFs, paid workspace provisioning, and billing
history. There is no automated payment gateway or browser-success activation.

## Local entry points

- `/` — public landing page.
- `/pricing` — only active, configured plans; purchasing also requires complete billing and approved legal configuration.
- `/register` — requires a selected available offer.
- `/billing` — authenticated, verified customer billing and workspace administration.
- `/platform/billing` — explicit platform administrators only, with verified email, TOTP and password confirmation.

The existing local `admin@skybound.test` account was explicitly granted platform
billing authority. Its password and authentication settings were not changed.
Tenant `System Admin` or `HQ Admin` roles alone never grant platform authority.
Other grants/revocations use `php artisan billing:platform-admin email@example.com`
or the same command with `--revoke`, using the restricted billing connection.

No commercial plans, prices, approved policies, tax rates, bank destinations or
paid subscriptions were invented or seeded in the local application database.
The browser/feature test databases use clearly labelled test-only fixtures.

## Open paid signup through the administrator interface

1. In Configuration, enter the legal invoice issuer name, address and registration
   number; choose an invoice prefix and approved manual payment instructions.
2. Explicitly choose no tax, or configure the tax label, basis points and issuer
   tax identifier. No tax rate is assumed. One basis point is 0.01 percent.
3. Enter the approved Terms and Privacy text and a published policy version.
   Optional external policy URLs must use HTTPS. Approve publication explicitly.
   Changes to published text/URLs require a new version.
4. Create a plan with a real name, one or both billing-cycle prices, enabled
   features and positive user/agent/branch limits. Prices are entered as MYR
   minor units (cents). Headquarters consumes one branch; the owner consumes one
   user. Agent capacity cannot exceed user capacity. Enable dashboard access and
   activate the plan when it is ready to offer.
5. Configure an actual mail transport before accepting public registrations.

An unavailable plan cannot be purchased by modifying the request. Registration
stores the selected offer and policy acceptance, creates no tenant workspace,
and leaves the account pending verification. Verification uses Fortify's signed,
expiring links and resend throttling. Successful verification marks the account
active; it does not create paid access.

## Manual approval and activation

Checkout snapshots issuer/buyer details, price, explicitly configured tax,
features and capacity. Price changes do not rewrite pending or paid orders.
Customers submit a transfer reference; they cannot set transaction amounts or
payment status. The platform administrator independently checks the transfer and
records its exact MYR amount, unique settlement reference and evidence note.
Rejection creates a failed attempt; the customer may submit a new reference.

Approval locks the order and payment and runs in one billing transaction. It
records the verified payment, provisions the organization/Headquarters/membership
and organization-specific HQ Admin role, validates capacity, allocates the invoice
number, validates PDF generation, activates the paid period and inserts deduplicated
notification events. Retrying the same approval creates no additional workspace,
invoice or paid period. Reused settlement references are rejected. Existing
authenticated sessions continue into onboarding without a second login; the
existing mandatory administrator TOTP setup still applies.

Organization administrators can update workspace details and billing profiles,
create branches within capacity, view orders/payments/invoices, choose renewal or
plan changes, and request cancellation. Billing history and invoice access are
organization-authorized independently of CRM access. Agent/user capacities are
checked during provisioning, plan changes and paid workspace access. Existing
agent management remains a directory; this change does not add agent invitations
or an unrelated identity provisioning workflow.

Renewals and upgrades/downgrades take effect after all existing prepaid periods.
There is no mid-period proration or automatic debit. A downgrade below current
usage is rejected. Cancelling an active subscription schedules cancellation at
its period end; cancelling an unpaid order is allowed before a payment submission
is under review. Previously selected registration plans remain resumable.

An externally completed refund can be recorded by a platform administrator with
evidence; it revokes that payment's associated subscription. This records history
and does not move money. Any required regulatory credit-note process is separate.

## Access and existing tenants

Every CRM module and mutation uses persisted branch membership, active account,
ready organization, an unexpired active subscription backed by a paid payment,
the purchased feature, and existing role permissions. The browser URL and platform
administrator flag cannot bypass those checks. Suspended organizations and expired,
unpaid or refunded periods cannot access paid features. Sidebar feature links
reflect the purchased entitlements.

Existing tenant records and users are retained. No legacy tenant is silently
treated as paid: existing organization administrators must select a configured
plan and have a real manual payment approved before paid CRM access resumes.
Financial history is retained; account deletion with billing records requires
administrator-assisted closure rather than deleting invoice/audit relationships.

## Database deployment

Apply the additive `2026_12_10_000001_create_saas_billing` and
`2026_12_10_000002_add_gateway_event_deduplication` migrations using a
migration account. Existing organization/branch/member tables and the existing
CRM `audit_events` remain in use; billing has its own append-only
`billing_audit_logs` because it also records pre-tenant/platform actions.

The web CRM connection retains its previous restricted privileges. Configure a
separate same-database `billing` connection with `BILLING_DB_USERNAME` and
`BILLING_DB_PASSWORD`; review `database/billing-runtime-role.sql` for grants.
Do not use a root/migration account as either web account. Run the existing
`WorkspacePermissionSeeder` to establish the CRM permission catalogue before
accepting new tenants. No blanket platform role bypass was added.

`php scripts/install-local-billing.php` is restricted to the existing local
`skybound` database and installs the additive schema/separate local grants without
resetting data. It stores its generated runtime secret only in ignored `.env`.
Browser database preparation scripts are explicitly guarded to
`*_browser_testing`; they must not be used for application data.

## Notifications and lifecycle operations

Production must run `php artisan schedule:run` every minute (normal Laravel cron
setup). For local operation, run `php artisan schedule:work` alongside the backend.
The schedule runs `billing:process`, which sends the outbox, creates one renewal
reminder per period within seven days of expiry, expires periods, and records
expiry/cancellation notices. Paid-route access checks dates directly and do not
wait for the scheduler to revoke expired access.

Configure `MAIL_MAILER`, SMTP/provider settings and a verified `MAIL_FROM_ADDRESS`.
The existing local log transport is a development sink, not real email delivery.
Verification and password reset use branded Fortify notifications. Payment
pending, verified email, failed payment, invoice/payment received, activation,
renewal, cancellation and expiry use durable billing events. Invoice emails attach
the generated PDF; invoice download remains available in billing history.

Outbox keys and stable Message-IDs prevent ordinary retry duplicates. Sending is
claimed before transport delivery. A crash or transport error can leave delivery
ambiguous; `sending`/`uncertain` rows are never blindly resent. An operator must
check provider delivery records, then explicitly run
`php artisan billing:retry-email ID --confirm-not-delivered` if appropriate.
That requeue is audited. SMTP cannot guarantee atomic exactly-once delivery with
a database transaction.

## Integration boundaries

- Automated gateway: KIV. A future adapter must implement `GatewayPaymentVerifier`,
  verify server-side signatures and authoritative payment data, deduplicate its
  event IDs (the provider/event uniqueness constraint is already present) and use
  the transactional activation boundary. No callback/success
  endpoint currently accepts unverified payment notifications.
- Malaysian e-Invoice: the stored issuer/buyer/tax/period/payment data and immutable
  invoice document support later integration. PDFs are commercial invoices, not
  validated MyInvois documents. Regulatory classification, submission, validation,
  cancellations and credit notes require the business's approved configuration
  and a separate integration before claiming e-Invoice compliance.
- No payment-card data, gateway secrets or invented production credentials are
  exposed or stored in the frontend.

## Verification

- Complete MySQL backend suite: 68 passed, 2 skipped before the additional
  administrator/tax tests. The expanded billing suite passed all 9 tests with 82
  assertions; the final registration/configuration rerun passed 3 tests with 45
  assertions.
- PHPStan level 7, Pint, React/TypeScript and production build checked.
- Browser journey in isolated data: registration, signed verification, pending
  checkout, administrator approval, PDF download, TOTP setup and dashboard access
  in the same customer session; billing pages checked at desktop/mobile widths
  in Dark and Light appearances.
- The original CRM runtime account still denies membership mutation, role
  mutation and audit deletion.
- Compatible Composer security updates were applied; the completed dependency
  update reported no security advisories.
