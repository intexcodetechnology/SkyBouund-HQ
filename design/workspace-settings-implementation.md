# Workspace Settings

Subscriber navigation now labels the existing `/system-settings` feature as Workspace Settings. The feature key and existing subscription entitlements remain unchanged. Dedicated section routes use the main app layout, without the personal Account Settings panel.

Workspace preferences are stored under `workspace_settings.settings.workspace`, preserving existing billing data. Writes require both `settings.view` and active organization-admin ownership, validate the active branch, and record field names in billing audit logs. A revision protects against stale edits.

Branch creation uses the existing privileged provisioning connection and subscription branch limit. Editable branch display names, address, contact and active state are stored in workspace preferences; original branch identifiers and provisioning records are preserved. Inactive branches count toward capacity and are excluded from authorized navigation. Foreign or revoked branch selectors remain denied. Configuration membership locks run on the same connection as configuration writes to avoid cross-connection locking during branch creation. Existing CRM writes retain their membership locks.

Product management reuses the existing catalog, permissions, version checks and customer product text fields. The additive `2026_12_15_000001_add_product_contract_duration.php` migration adds one nullable product contract-duration field. Active products are offered in the customer form and the selected default duration can be edited by the user.

Branch WhatsApp templates accept only customer_name, product_name, product_price, product_details and agent_name variables. The calling workspace resolves them for manual review and handoff; there is no automated sending. Existing branch follow-up templates remain available.

Regional preferences are shared with authenticated workspace pages. The shared workspace clock formats timestamps in the selected timezone, while date-only values retain their calendar date and database timestamps remain UTC. Billing dates, customer upload dates and Account Settings last-login use this formatter.

Calling preferences are stored for manual workflows; telephony remains pending integration. Reminder-type preferences are persisted, while email/in-app reminder channels and automation workers remain explicitly KIV. Essential account and billing notifications are unaffected.

Super Admin System Configuration retains its existing configuration forms and adds eight read-only infrastructure/status cards. Only non-secret configuration identifiers and actual outbox counts are exposed. Provider configuration is distinguished from confirmed delivery or worker health. Database credentials and runtime grants are unchanged.
