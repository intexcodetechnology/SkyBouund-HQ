# SkyBound HQ system enhancement — implementation record

## Implemented

- Three database-backed public monthly packages: 5 users (1 Admin + 4 Agents), 10 users (1 + 9), and 15 users (1 + 14). Approved unit price: RM120 per user/month; totals RM600, RM1,200 and RM1,800. Selection is validated and carried through checkout. Unselected public calls to action open Plans when several packages exist.
- Existing orders, account records, payment history, historical offers and saved entitlement/price snapshots are retained. Renewal checkout for the same historical package uses its saved agreed price, plus paid extra-agent capacity. Public-price edits do not silently reprice those subscriptions.
- Existing Super Admin authentication is retained. Workspace Admin and Agent capabilities use persisted organization memberships and team permissions. Manager roles remain restricted pending confirmation of their exact scope. Portal role labels and billing navigation reflect account authority.
- Agent creation with generated stable IDs, initial temporary passwords, mandatory first-login password replacement, email verification, branch/group/supervisor assignment, activation/suspension, profile editing and queued password reset notifications. Agents cannot create other agents or access subscriber billing.
- Backend slot enforcement includes the Admin. Existing agent IDs are backfilled without replacing accounts. Suspended/inactive memberships remain reserved seats rather than silently freeing paid capacity.
- Extra-agent purchases show a server-calculated quote, use the existing dummy Card/FPX checkout and issue existing test documents. Capacity is increased only after verified payment and only once. Proration uses the remaining fraction of the current paid period, rounded up to a cent; the monthly renewal increment is stored separately. The approved rate and billing rule live in billing configuration.
- Customer ownership is enforced in customer queries, policies, lists, dialer lookup and reports. Creation/import assigns ownership to the acting user. Existing ownership is recovered only where creation audit history identifies one creator. Ambiguous historical records stay admin-only until assigned. Admins have an agent customer filter and an authenticated assignment endpoint.
- Platform organization/group creation and scoped member-group assignment endpoints. Creating an organization does not grant paid access. Admins can create branch groups and assign supervised agents.
- Product XLSX template download, workbook validation, duplicate skipping, preview/error counts, confirmation and persistence. Uploaded image references are not fetched from remote addresses; use the separate private JPG/PNG/WebP image upload (5 MB, bounded pixels, server re-encoding). Product images appear in catalogue tiles and the dialer.
- Agents with the relevant product permission can manage catalogue products. Branch-authorized agents can edit template wording without changing editor/admin permissions.
- WhatsApp handoff respects Do Not Call. Admins must also tick a contact-permission confirmation; agents are not asked for it. It prepares a message for the agent to review. Product images stay authenticated and must be attached manually in WhatsApp.
- Organization/agent reporting with date and authorized-agent filters, existing PDF/CSV exports and a new real XLSX work-report export.
- Shared KPI cards for additional dashboard metrics. Call metrics are explicitly unconfigured when no real telephony integration exists. Platform monthly/yearly verified and simulated receipts are separate. Profit is unavailable when no expense data exists.
- Billing shows capacity usage and paid additional-capacity transactions/documents. Platform configuration exposes extra-agent pricing and retains previously configured settings when saved. Password-reset notifications are queued through the existing mail outbox; no delivery is claimed before configured transport processing.
- Successful and failed login attempts are audited without passwords or submitted credentials. Existing audit filtering, pagination and redaction remain in place.

## Still requiring configuration or follow-up

- Confirm Intexcode/Niksys manager identities, organization/group scope and permitted actions. No manager has been given Super Admin authority.
- Telephony and automated WhatsApp/media delivery require an actually configured authorized provider. No successful calls or automatic image delivery are simulated.
- SMTP/provider credentials and the existing outbox dispatcher/queue worker must be configured for real email delivery. Pending notifications remain queued otherwise.
- Profit analytics require an expense source and an approved accounting policy. Receipt totals are not treated as profit.
- Additional-capacity purchases are blocked when a future renewal is already prepaid, pending capacity/price reconciliation. Unpaid renewal quotes are invalidated after a successful capacity change so they cannot grant underpriced future access.
- Additional-capacity refunds are blocked until a capacity reconciliation/refund policy is implemented. Existing base-subscription refund behavior is retained.
- Platform organization/branch/group/member selectors are implemented. New manager identities and their permitted scope still require confirmation.
- Comprehensive concurrent-load/race testing and a complete regression of every historical CRM module remain separate from the targeted tests below.

## Additive migrations

1. `2026_12_19_000001_workspace_roles_packages_and_capacity.php`: temporary-password flag, agent ID, customer assignee, groups, membership group/supervisor, capacity purchase metadata. Forward-only outside isolated tests.
2. `2026_12_19_000002_product_images_and_agent_capabilities.php`: private product image field and specific agent product/import/export capabilities.
3. `2026_12_19_000003_preserve_legacy_agent_identifiers.php`: fills missing stable agent IDs for existing agent-role accounts.

No production/development reset, truncation or fresh migration is used. Test migrations run only against isolated `*_testing` databases.

## Routes added/updated

- Public `/plans`, `/checkout/start`, `/plans/select`, `/checkout`: database package selection and preserved renewal offers.
- `/agents` GET/POST; `/agents/{agent}` PATCH; `/agents/{agent}/status`, `/password-reset`, `/reminder` POST; `/agents/groups` and `/agents/extra-capacity` POST.
- `/settings/temporary-password` GET/POST.
- `/customers/{customer}/assignment` PATCH; authorized `/customers?agent=...` filter.
- `/products/import-template` GET; `/products/import/preview` and `/products/import/confirm` POST; `/products/{product}/image` GET/POST.
- `/reports/work.xlsx` GET and authorized agent filters on report routes.
- `/platform/organizations` POST; `/platform/organizations/{organisation}/groups` and `/members` POST.
- `/platform/users/{user}/password-reset` POST; existing plan/configuration management accepts the new packages and extra-agent rate.

## Configuration and running

Use the existing `.env` Laravel/MySQL, billing database connection, storage, mail and queue configuration. No credentials are committed or hardcoded. Dummy payments remain gated by `DUMMY_GATEWAY_ENABLED` and a permitted local/test environment (defined in `config/billing.php`).

Apply additive migrations through the existing privileged deployment process. Then configure the approved rate explicitly:

```text
php artisan skybound:configure-packages --unit-price=12000
npm run build
php artisan serve --host=127.0.0.1 --port=8000 --no-reload
```

Prices are integer MYR cents. The command creates/updates the three public packages and stores the unit rate for future extras; it never rewrites saved order snapshots. Local MySQL uses port 3307 in this workspace. Backend URL: http://127.0.0.1:8000.

## Verification

- `npm run types:check` and production builds passed during implementation; final checks are recorded below.
- First targeted backend run: 7 tests, 110 assertions passed (packages, Admin slot counting, temporary-password enforcement, successful/failed extra payments, idempotency, customer isolation, workbook import and renewal-price preservation).
- Browser checks passed for all three package amounts reaching checkout, mobile overflow, Admin agent creation, extra-capacity checkout review and first-login password enforcement.
- Expanded suite: 25 cases ran, with 24 passing initially. The legacy yearly-selection failure was fixed and its targeted rerun passed (1 case, 52 assertions). The additional prepaid-renewal reconciliation test passed (1 case, 2 assertions). All 10 password-reset tests passed (61 assertions). Private-image normalization and report download tests passed as part of the expanded suite. Final TypeScript checks and production builds passed.

## Main code areas

Billing services/controllers/configuration; `AgentManagementController`; `WorkspaceAuthority`; customer/lead/list scopes and customer policy; temporary-password middleware/controller/page; product import/image controllers; workbook writer; report controller; platform organization/controller/presentation; shared navigation, pricing, agents, products, dialer, reports, billing and dashboard pages. New verification tests are in `tests/Feature/Billing/WorkspaceEnhancementTest.php`. Use `git diff --name-only` plus `git ls-files --others --exclude-standard` for the full current file inventory.




## Full file inventory

- app/Actions/Fortify/ResetUserPassword.php
- app/Console/Commands/ConfigureWorkspacePackages.php
- app/Http/Controllers/AgentManagementController.php
- app/Http/Controllers/Billing/BillingController.php
- app/Http/Controllers/Billing/PayFirstController.php
- app/Http/Controllers/Billing/PlatformController.php
- app/Http/Controllers/Billing/PublicController.php
- app/Http/Controllers/CustomerController.php
- app/Http/Controllers/PlatformOrganisationController.php
- app/Http/Controllers/PlatformPortalController.php
- app/Http/Controllers/ProductImageController.php
- app/Http/Controllers/ProductImportController.php
- app/Http/Controllers/ReportController.php
- app/Http/Controllers/Settings/TemporaryPasswordController.php
- app/Http/Controllers/WhatsAppTemplateController.php
- app/Http/Controllers/WorkspaceController.php
- app/Http/Middleware/HandleInertiaRequests.php
- app/Http/Middleware/RequireBillingOwner.php
- app/Http/Middleware/RequireTemporaryPasswordChange.php
- app/Models/Concerns/AssignedCustomerAccess.php
- app/Models/Customer.php
- app/Models/CustomerList.php
- app/Models/Lead.php
- app/Models/ProductModel.php
- app/Models/User.php
- app/Models/WhatsAppTemplate.php
- app/Policies/CustomerPolicy.php
- app/Providers/AppServiceProvider.php
- app/Services/Billing/AgentCapacity.php
- app/Services/Billing/BillingConfiguration.php
- app/Services/Billing/PayFirstService.php
- app/Services/Billing/PlatformPresentation.php
- app/Services/Billing/SubscriptionAccess.php
- app/Services/CustomerService.php
- app/Services/WorkReport.php
- app/Services/WorkspaceAuthority.php
- app/Support/WorkbookTemplate.php
- bootstrap/app.php
- database/migrations/2026_12_19_000001_workspace_roles_packages_and_capacity.php
- database/migrations/2026_12_19_000002_product_images_and_agent_capabilities.php
- database/migrations/2026_12_19_000003_preserve_legacy_agent_identifiers.php
- database/seeders/WorkspacePermissionSeeder.php
- design/previews/three-package-plans.png
- docs/SYSTEM_ENHANCEMENT.md
- resources/css/pricing.css
- resources/css/workspace-enhancements.css
- resources/js/app.tsx
- resources/js/components/agent-customer-filter.tsx
- resources/js/components/agent-editor.tsx
- resources/js/components/agent-reminder.tsx
- resources/js/components/checkout-link.tsx
- resources/js/components/platform-organisation-tools.tsx
- resources/js/components/product-import.tsx
- resources/js/layouts/app-layout.tsx
- resources/js/layouts/settings/layout.tsx
- resources/js/pages/agents/index.tsx
- resources/js/pages/auth/temporary-password.tsx
- resources/js/pages/auto-dialing/index.tsx
- resources/js/pages/billing/index.tsx
- resources/js/pages/customers/index.tsx
- resources/js/pages/dashboard.tsx
- resources/js/pages/platform/configuration-fields.ts
- resources/js/pages/platform/configuration-view.tsx
- resources/js/pages/platform/directory-view.tsx
- resources/js/pages/platform/management.tsx
- resources/js/pages/platform/overview-dashboard.tsx
- resources/js/pages/products/index.tsx
- resources/js/pages/public/dummy-bank.tsx
- resources/js/pages/public/pricing.tsx
- resources/js/pages/reports/index.tsx
- routes/billing.php
- routes/settings.php
- routes/web.php
- tests/Feature/Billing/WorkspaceEnhancementTest.php

Final browser verification passed for Admin and Super Admin protected pages, Light/Dark switching and 390px mobile layouts. The main backend remains on port 8000; the temporary isolated browser server is stopped after verification.

