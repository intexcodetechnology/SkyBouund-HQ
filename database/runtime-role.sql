-- MySQL 8.4. Run as an administrator AFTER migrations.
-- Create skybound_app separately using a unique password from your secret store.
-- Do not use root or the migration account in the application.
GRANT SELECT ON skybound.organisations TO 'skybound_app'@'%';
GRANT SELECT ON skybound.branches TO 'skybound_app'@'%';
GRANT SELECT ON skybound.branch_memberships TO 'skybound_app'@'%';
GRANT SELECT, INSERT, UPDATE, DELETE ON skybound.users TO 'skybound_app'@'%';
GRANT SELECT, INSERT, UPDATE, DELETE ON skybound.password_reset_tokens TO 'skybound_app'@'%';
GRANT SELECT, INSERT, UPDATE, DELETE ON skybound.sessions TO 'skybound_app'@'%';
-- No tenant-table write grants. MySQL does not provide PostgreSQL-style RLS.
-- Raw SQL and withoutGlobalScopes bypass application scopes: restrict their use.

-- CRM increment: run only after the 15 November migrations.
GRANT SELECT ON skybound.permissions TO 'skybound_app'@'%';
GRANT SELECT ON skybound.roles TO 'skybound_app'@'%';
GRANT SELECT ON skybound.model_has_roles TO 'skybound_app'@'%';
GRANT SELECT ON skybound.model_has_permissions TO 'skybound_app'@'%';
GRANT SELECT ON skybound.role_has_permissions TO 'skybound_app'@'%';
GRANT SELECT, INSERT, UPDATE, DELETE ON skybound.customers TO 'skybound_app'@'%';
GRANT SELECT, INSERT, UPDATE, DELETE ON skybound.customer_products TO 'skybound_app'@'%';
GRANT SELECT, INSERT, UPDATE, DELETE ON skybound.leads TO 'skybound_app'@'%';
GRANT SELECT, INSERT, UPDATE, DELETE ON skybound.tasks TO 'skybound_app'@'%';
GRANT SELECT, INSERT, UPDATE, DELETE ON skybound.product_categories TO 'skybound_app'@'%';
GRANT SELECT, INSERT, UPDATE, DELETE ON skybound.product_models TO 'skybound_app'@'%';
GRANT SELECT, INSERT ON skybound.audit_events TO 'skybound_app'@'%';
GRANT SELECT, INSERT, UPDATE, DELETE ON skybound.passkeys TO 'skybound_app'@'%';

-- Customer Excel import staging/report batches: run after the 11 December 2026 migrations.
GRANT SELECT, INSERT, UPDATE, DELETE ON skybound.customer_import_batches TO 'skybound_app'@'%';

-- Task Management WhatsApp template: run only after the 14 December 2026 migration.
GRANT SELECT, INSERT, UPDATE ON skybound.whatsapp_templates TO 'skybound_app'@'%';
GRANT SELECT, INSERT, DELETE ON skybound.whatsapp_template_editors TO 'skybound_app'@'%';

-- Customer lists (one per spreadsheet upload): run only after the 2026_12_14_000002 migration.
GRANT SELECT, INSERT, UPDATE, DELETE ON skybound.customer_lists TO 'skybound_app'@'%';

-- Formatted User ID running numbers: run only after the 20 December 2026 migration.
GRANT SELECT, INSERT, UPDATE ON skybound.user_code_sequences TO 'skybound_app'@'%';

-- Admin-to-agent reminders (2026_12_23_000001_create_agent_reminders). Never deleted by the app.
GRANT SELECT, INSERT, UPDATE ON skybound.agent_reminders TO 'skybound_app'@'%';
