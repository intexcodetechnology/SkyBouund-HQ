# Reference themes and subscriber fixtures

Public and pre-login layouts always use Dark, including for authenticated visitors. Landing, login, pricing, registration, recovery, legal and email verification pages do not render appearance controls. Checkout and billing require authentication in this application; once authenticated they use the account's preference. No guest checkout or payment-status route was added.

Authenticated layouts support Soft Light / Dark / System using the shared palette in resources/css/themes.css. The user's appearance column is the authoritative preference and defaults to dark. The authenticated PATCH /settings/appearance endpoint validates the selected mode and account identity. The legacy browser-wide appearance cookie/localStorage value is ignored. A cache uses skybound.appearance.user.<id>, but never overrides the database on a full load. Different accounts cannot inherit each other's preference. Settings are restored across browsers and sessions.

The Blade bootstrap receives the server-selected public/authenticated context before styles load. The outer AppearanceLayout reapplies this context with a layout effect before Inertia navigation can paint. System changes apply only within authenticated layouts. Public visits and logout return to Dark without altering the saved account preference. Preference writes are serialized, failures revert with a message, and pending writes finish before logout. A stale write from a different signed-in account is rejected with HTTP 409. Public pages cannot change preferences through UI controls.

Apply the additive migration 2026_12_10_000005_add_user_appearance.php before deploying the new application code. Existing accounts begin with Dark because the old browser-wide value cannot safely be attributed to an account. Users can choose their preference once in the authenticated interface.

Use `interactive-card` only on feature cards, selectable subscription cards, linked dashboard panels and shortcut links. Corner accents are decorative and ignore pointer events. Keyboard focus highlights cards; reduced-motion removes transforms and transitions. Ordinary forms, tables and static metric panels remain still.

## Development/staging subscriber accounts

Run `php artisan skybound:subscriber-tests` using an authorized provisioning connection after migrations. The command creates exactly two isolated accounts and organizations, without altering Super Admin accounts, published prices or policies:

- `subscriber.active@skybound.test`: verified organization administrator, ready workspace, 30-day `internal_test` subscription entitlement.
- `subscriber.pending@skybound.test`: verified organization administrator, pending setup workspace, no subscription.

The internal plan is inactive, has no monthly/yearly prices and is never a public offer. No payment transaction or invoice is created. Entitlements are ignored in production, even if test records are copied there. The command also refuses production provisioning. Re-running it preserves passwords, existing subscription dates and account states; it does not renew expired entitlements silently.

Initial passwords are generated randomly and never printed. Private, expiring password setup links are saved in ignored `.local/subscriber-password-links.json`. Open the appropriate link and choose a password through the existing Laravel reset flow. Keep this file private; on Windows restrict it to your account using file permissions. Links expire according to the configured password broker (normally 60 minutes). Run `php artisan skybound:subscriber-tests --reset-links` to replace expired links. Use `--no-setup-links` for automated isolated fixtures.

The two accounts have separate organisation and branch memberships. Existing tenant policies, feature and capacity checks still apply. The active account can inspect its entitlement in `/billing`; the unsubscribed account is sent there before entering any paid module. Plan selection, checkout and manual payment continue through existing configured offers. No production prices, payment instructions or legal approvals are fabricated to make checkout appear available.

## Login destinations

Backend checks select `/super-admin` for verified Super Admins, `/dashboard` for verified subscribers with active memberships, a valid entitlement and a ready workspace, `/billing` for unsubscribed users, `/email/verify` for unverified users, and `/access-restricted` for suspended users. `/platform` remains available for existing Super Admin navigation. Subscriber accounts cannot use either owner dashboard route. Two-step verification remains disabled; password confirmation for sensitive actions is retained.

The local migration is additive: `2026_12_10_000004_add_internal_test_entitlements.php`. Existing subscription rows default to `paid` and still require a verified payment. Internal tests must never replace that requirement for normal subscriptions.

## Browser verification

Use the existing isolated .env.e2e database configuration, then run php scripts/prepare-theme-browser-tests.php to prepare private browser-only credentials. This helper refuses databases without the _browser_testing suffix and uses --no-setup-links, so it cannot replace the local accounts' password setup file. Start the browser server in staging mode with --env=e2e --no-reload to preserve the isolated database variables; run npx playwright test tests/Browser/theme-reference.spec.ts. The fixtures are separate from the local development accounts.
