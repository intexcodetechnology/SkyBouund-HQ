# Super Admin portal presentation

All ten platform pages use the existing app shell, approved branding, theme tokens, typography and 290px/80px sidebar. Only account settings use the secondary Settings sidebar. No database migration, new account role, permission change or payment workflow change is required for this redesign.

## Shared interface

`platform-ui.tsx` supplies page headers, KPI cards, filters, pagination, status badges, detail dialogs and confirmation dialogs. `platform-management.css` adds restrained cyan borders, L-shaped corner accents, stationary row highlights and once-only section entrance animations. Tables scroll within their own containers on narrow screens. Motion respects reduced-motion preferences and keyboard focus reveals content immediately.

The overview charts use actual monthly registration and verified payment aggregates. Real and simulated receipts remain separate, and refunded payments are excluded. There are no synthetic trends, AI recommendations or invented financial figures.

## Read models and audit privacy

`PlatformPresentation` performs bounded, section-specific read queries. Subscriber and user directories support server-side search, role/status filters and allowlisted sorting. Organizations, subscriptions, payments and invoices have server-side filters and 30-row pagination; summary cards describe overall recorded counts while the pagination reports filtered matches.

Audit Logs merge genuine billing and CRM audit records through their existing restricted database connections. Each source fetches at most 31 records for a 30-record timeline page. A composite timestamp/source/ID cursor preserves chronology, including events with identical timestamps, without increasingly large offsets. Filters use recorded event types, actors and organizations. Date filters and displayed timestamps use Malaysia time.

Sensitive metadata is redacted before it enters Inertia props, including nested passwords, credentials, tokens, IC identifiers and customer contact fields. The optional JSON view uses the same sanitized metadata. “Recorded” means that an event exists; it does not imply a separately verified successful outcome. Failed, pending and suspended classifications reflect the recorded event name. Viewing remains read-only apart from the existing genuine audit of administrative page access.

## Existing actions

Management tables open focused detail dialogs. Account, workspace, subscription, payment-review and refund changes retain their existing backend routes, validation, authorization and audit behavior, with an explicit confirmation before submission. The single plan editor retains optimistic version validation and existing price/entitlement snapshots. System Configuration groups the existing editable billing, tax and policy fields, while gateway, email and security cards report available status without exposing deployment secrets or presenting unsupported controls.

Invoice viewing uses the existing authorized PDF endpoint with `?view=1`; downloads retain attachment behavior. Test documents and dummy payments remain clearly labeled.

## Verification

`PlatformPresentationTest` covers merged audit redaction, tied-timestamp cursor pagination, directory filtering/sorting, management queries, real versus simulated metrics, invoice viewing, invalid filters, configuration secrecy and subscriber denial. Existing portal separation tests retain protection of the designated owner.

Browser verification used `skybound_browser_testing`, never live application data, to review all ten pages in Light and Dark themes, sidebar widths, absence of an extra settings sidebar, responsive overflow, keyboard audit expansion, optional JSON details, search/reset/refresh, sorting, confirmation cancellation, account suspension/restoration, plan/configuration saving/restoration and authenticated invoice viewing. Main-database read-model checks also passed using the existing restricted runtime accounts, without changing grants.
