# SKYBOUND HQ

Laravel 13 / Inertia 3 / React 19 / TypeScript / Tailwind / shadcn/ui / MySQL 8.4.

The running Laravel application preserves the original black-and-gold prototype layout. The HTML file remains a design reference.

## Implemented workflows

- Fortify login, account settings, password recovery endpoints and TOTP. Administrative roles must enroll before CRM access. Registration is disabled; email delivery needs a configured transport (local default logs mail).
- Four organisation-aware Spatie roles, explicit branch membership, policies, tenant scopes and composite foreign keys.
- MySQL dashboard counts and status summary.
- Customer create/search/edit/delete, encrypted/masked optional Malaysian IC, primary installation, do-not-call flag and latest lead outcome/remark. Delete is permanent after confirmation and removes the customer's leads, installations and tasks.
- Customer Excel/CSV import with preview, column mapping, per-row select/remove, duplicate update choice, results summary and error report download (PDF, Excel or CSV). See docs/customer-import.md.
- Follow-up tasks stored with due dates and progress. Due tasks appear on the dashboard. The Catalogue & Template page (formerly Task Management) no longer lists tasks or offers task assignment (removed 14 December 2026).
- Catalogue & Template tools (`/catalogue-template`): Add Product (quick catalog entry, saved to the product catalog) and a per-branch WhatsApp follow-up template with manager-approved editors, saved in MySQL and reused by Auto Dialing.
- Organisation-wide product categories/models, monthly prices, edits and deactivation.
- Branch member directory.
- Reports & Analytics: personal work report (by date) with results, work records, CSV and PDF downloads. Every account, managers included, sees only its own work. Exports are audited and protected against spreadsheet formulas.
- Three-column profile/catalog workspace and actual configuration display, with pending integrations clearly identified.

Agent invitations/profile editing, telephony/media, WhatsApp sending/delivery tracking, automatic reminders, historical notes/assignments, stored exports, retention, monitoring and deployment remain pending. See DEVELOPMENT.md.

## Existing Windows development setup

Run from the project root:

```powershell
powershell -ExecutionPolicy Bypass -File scripts/start-local.ps1
```

This restarts the existing project-local MySQL data directory on 127.0.0.1:3307 and serves Laravel at [localhost:8000](http://127.0.0.1:8000/login). It does not initialise or erase data. The executable path is specific to this workstation's Laragon installation.

The separately provisioned local account is recorded in ignored .local/login.json unless its password was subsequently changed. It is now an organisation-scoped System Admin. Before CRM access, Security Settings requires password confirmation and TOTP enrollment: enable two-factor authentication, scan the QR code, confirm an authenticator code and store recovery codes securely. No QA authenticator secret is installed on that real account.

Laravel uses restricted skybound_app credentials. Keep migration/provisioning credentials separate. No prototype customers or fabricated dashboard metrics were imported into the application database.

## New environment / Sail

1. Install Composer and Node dependencies from lockfiles. Copy .env.example to ignored .env, generate an app key and privately supply database credentials.
2. Start Sail Compose application/MySQL/Redis/MinIO. Docker startup is unverified here. Reverb/Asterisk/coturn services are not configured yet.
3. Use a migration administrator to run `php artisan migrate --force`. Create a runtime account with a unique password, then review/apply database/runtime-role.sql, adjusting the MySQL account host.
4. Provision organisation, branch, user and active membership through a trusted administrative process. With administrator DB credentials, run `php artisan skybound:grant-role user@example.com ORGANISATION_UUID "HQ Admin"`. The command refuses nonmembers. Seeders create permission metadata and local/testing subscription packages, never sample customers or default-password users. (The shared local logins below come only from the separate, local-only DemoAccountSeeder.)
5. Configure mail, HTTPS/session security, storage and remaining services before external deployment. No production deployment is claimed.

## Shared local subscription packages

After pulling the latest code and configuring the existing migration and billing
database connections, run `php artisan migrate --seed`. The default seeder creates
the 5-, 10- and 15-user monthly MYR test packages without duplicate plans or changes
to existing subscriptions, payments, invoices or accounts. To seed only plans,
run `php artisan db:seed --class=SubscriptionPlanSeeder`.

See [subscription package seeding](docs/SUBSCRIPTION_PLAN_SEEDING.md) for prices,
limits, production safeguards and checkout setup requirements.

## Shared local login accounts

Run `php artisan db:seed --class=DemoAccountSeeder` so every team member has the same
logins (local/testing only; it is not part of the default seeder). All use the password
`Skybound@2026`.

| Role | Email | Login page |
|---|---|---|
| Super Admin | super.admin@skybound.test | /super-admin/login |
| Admin | admin@skybound.test | /login |
| Agent | agent@skybound.test | /login |

The seeder is safe to re-run. An existing Super Admin is renamed to the shared email
rather than duplicated. If the Admin has no workspace, a "SkyBound Demo Workspace" with
an internal test subscription (5-user package, no payment) is created, and the Agent
joins it.

## Verification

PHP tests require a separate MySQL database ending in `_testing`. Configure ignored .env.testing with a unique test account, host, port and app key. Never use application data. Local test credentials have privileges only on testing databases.

```powershell
php vendor/bin/pest --configuration phpunit.mysql.xml
php vendor/bin/pint --test
php vendor/bin/phpstan analyse
npm run build
npm run types:check
```

CI uses MySQL 8.4, Pint, Larastan, Pest and frontend build/types. The service's test-only password is an ephemeral CI fixture. Remote GitHub execution and branch-protection configuration remain pending.

Browser tests use another database ending in `_browser_testing`. Privately configure .env.e2e with that connection, a distinct key, file sessions and a different session cookie name, then:

```powershell
php scripts/prepare-browser-tests.php
php artisan serve --env=e2e --host=127.0.0.1 --port=8001
# In a second terminal:
npm run test:e2e
```

The guarded preparation script resets only the browser-testing database, applies migrations and creates temporary QA credentials in ignored .local/e2e-login.json. Playwright uses installed Edge by default; PLAYWRIGHT_CHANNEL may select another installed compatible channel. Tests cover TOTP, customer edits/IC masking, products, tasks, CSV and mobile navigation. Screenshots go to ignored test-results/.

## Architecture

Read database.md, flow.md and module.md for implementation status and the original prototype analysis. Mutation actions own explicit transactions inside the request tenant boundary: Laravel can render validation failures as redirects before an outer request transaction sees the exception. Request-only transactions are insufficient for atomic business writes. Preserve this invariant in new services and jobs.
