# Platform owner and subscriber portals

**Current authentication policy (10 December 2026):** Two-step verification is
disabled for all accounts. Fortify challenge/enrollment routes and mandatory
setup gates are removed. Existing enrolled users sign in without an authenticator
code. Email verification, normal password confirmation for sensitive operations,
roles and subscription checks remain in place. This supersedes older TOTP
requirements described below.


## Existing owner

The confirmed existing account is user ID **1**, `admin@skybound.test`, named
SkyBound Administrator. It was upgraded in place to `platform_role=super_admin`.
Its credentials, email verification, two-factor setup, memberships and business
records were retained. No duplicate account was created and no other local user
was granted Super Admin authority.

Open `/platform` after signing in. Super Admin access requires an active account,
verified email, confirmed TOTP and the normal password-confirmation boundary,
but never a customer subscription. `/dashboard` redirects the owner to
`/platform`, and subscriber billing/checkout URLs redirect there as well.

The portal has its own navigation and pages for overview, subscribers,
organizations, plans, subscriptions, payments, invoices, users, configuration and
audit logs. It reuses the existing fixed/collapsible teal sidebar, logo, profile,
theme control and Logout. Light/Dark/System behavior remains shared.

Overview statistics are queried from actual registration, organization,
subscription, user and payment records. Verified MYR receipts exclude refunded
transactions and are labelled separately from accounting profit/revenue.

## Authority boundaries

`users.platform_role === 'super_admin'` is the sole platform-role authority.
The older `platform_admin` boolean is retained for compatibility, but setting
that flag alone never grants access. The shared frontend `auth.platformAdmin`
capability is calculated from `isSuperAdmin()` and does not authorize requests.

Only the explicit backend command may grant/revoke platform authority:

```powershell
php artisan billing:platform-admin owner@example.com
php artisan billing:platform-admin owner@example.com --revoke
```

It updates an existing user and writes an audit event in a transaction. There
is no web registration/profile/user-management field or role assignment API that
can grant this authority. The command is run with the dedicated server-side
billing credentials, not through customer input.

Super Admin does not bypass tenant CRM authorization. Direct subscriber CRM
requests are denied and audited; no impersonation or support-access shortcut was
introduced. Platform billing and identity metadata are available for legitimate
platform administration, with view/download and sensitive-write audit events.
Any future customer-record support access needs its own explicit approval,
scope, expiry and audit procedure.

## Canonical tenant roles

- `organization_admin`: subscribing organization administrator.
- `branch_admin`: assigned branch administrator.
- `agent`: operational workspace user.

The additive `2026_12_10_000003_separate_platform_and_tenant_roles` migration
copies existing tenant permissions/assignments into these canonical roles:
System Admin/HQ Admin → organization_admin, Branch Manager → branch_admin,
Agent → agent. Legacy roles and assignments remain as compatibility/history
records; none becomes a platform role. UI role labels are normalized, and all new
provisioning uses canonical role keys. `WorkspacePermissionSeeder` and
`skybound:grant-role` now use canonical tenant roles; the latter accepts old names
as explicit compatibility aliases and never accepts super_admin.

The migration deliberately does not promote existing boolean flags. The owner
upgrade was a separate, explicitly authorized command targeting the confirmed
account only. All other deployments must explicitly select their owner account.

## Subscriber flow and management

Public registration creates an ordinary user with no platform role and a pending
organization registration. Email verification, verified manual payment and
transactional workspace provisioning are unchanged. Activation assigns only the
new organization's `organization_admin` role. Login routes ordinary users to
`/dashboard`; unverified or unpaid registrations follow the existing verification
and checkout gates. Branch administrators and agents still need actual active
branch membership and the purchased feature and role permissions.

Owner login always goes to `/platform`, even if a stale intended URL points at
checkout. Subscriber login cannot inherit a platform intended URL. Signed email
verification intended links for that same user are preserved and still undergo
Fortify signature/expiry verification.

Platform user management can suspend/reactivate ordinary accounts with a required
reason. Reactivating an unverified account preserves pending verification. The
web endpoint cannot alter owner accounts or assign roles. All account changes are
audited. Organization suspension/reactivation and payment verification continue
through the established billing controls.

Subscription administration can suspend a verified paid period as `past_due`,
reactivate its still-unexpired paid period, or schedule cancellation at its paid
period end. It cannot manufacture a paid subscription, extend its dates without
payment, or erase prepaid time during ordinary cancellation. Expiry processing
also handles suspended/past-due periods. Manual payment gateways remain KIV.

## Verification

The browser checks use separate, explicitly guarded browser-test accounts:
an unsubscribed platform owner and a paid organization administrator. They verify
role-based login, different navigation, owner checkout redirection, subscriber
403 responses on platform routes, denied owner CRM access, theme/collapse/mobile
behavior and the complete registration-to-paid-dashboard customer journey.

Backend tests cover paid-exempt platform access, legacy flag rejection,
credential-preserving targeted grants, subscriber status authorization and
registration privilege-injection attempts. Existing CRM isolation and billing
tests remain in the suite. Test-only prices/payments/accounts are confined to the
isolated test databases.

Validation: the full suite ran 76 tests (73 passed, 2 skipped, one direct-response
test had no authenticated request attached). After fixing that test setup, all
four focused portal tests passed with 43 assertions. Both browser journeys passed;
PHPStan level 7, Pint, TypeScript and the production build passed. The live local
database was checked: the owner remains ID 1, its existing TOTP is confirmed, and
there are zero other Super Admin accounts.
