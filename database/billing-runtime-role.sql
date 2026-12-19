-- Run with a migration/database administrator after the additive billing migration.
-- Create a dedicated skybound_billing user with a unique secret first.
-- Replace skybound and the host below with deployment-specific names.
-- Never put migration/root credentials in either web connection.
GRANT SELECT ON skybound.users TO 'skybound_billing'@'%';
GRANT INSERT, UPDATE ON skybound.users TO 'skybound_billing'@'%';
GRANT SELECT, INSERT, UPDATE ON skybound.organisations TO 'skybound_billing'@'%';
GRANT SELECT, INSERT ON skybound.branches TO 'skybound_billing'@'%';
GRANT SELECT, INSERT ON skybound.branch_memberships TO 'skybound_billing'@'%';
-- Super Admin account deletion deactivates memberships and removes role assignments.
-- Agent status, group and supervisor assignments use the restricted billing connection.
GRANT UPDATE ON skybound.branch_memberships TO 'skybound_billing'@'%';
-- Run after the workspace roles/packages/capacity migration.
GRANT SELECT, INSERT, UPDATE ON skybound.workspace_groups TO 'skybound_billing'@'%';
GRANT SELECT, INSERT, UPDATE ON skybound.organisation_members TO 'skybound_billing'@'%';
GRANT SELECT ON skybound.permissions TO 'skybound_billing'@'%';
GRANT SELECT, INSERT ON skybound.roles TO 'skybound_billing'@'%';
GRANT SELECT, INSERT, DELETE ON skybound.model_has_roles TO 'skybound_billing'@'%';
GRANT SELECT ON skybound.model_has_permissions TO 'skybound_billing'@'%';
GRANT SELECT, INSERT ON skybound.role_has_permissions TO 'skybound_billing'@'%';
GRANT SELECT, INSERT, UPDATE ON skybound.billing_settings TO 'skybound_billing'@'%';
GRANT SELECT, INSERT, UPDATE ON skybound.subscription_plans TO 'skybound_billing'@'%';
GRANT SELECT, INSERT, UPDATE ON skybound.pending_organisation_registrations TO 'skybound_billing'@'%';
GRANT SELECT, INSERT, UPDATE ON skybound.subscriptions TO 'skybound_billing'@'%';
GRANT SELECT, INSERT, UPDATE ON skybound.payment_transactions TO 'skybound_billing'@'%';
GRANT SELECT, INSERT, UPDATE ON skybound.invoices TO 'skybound_billing'@'%';
GRANT SELECT, INSERT ON skybound.billing_audit_logs TO 'skybound_billing'@'%';
GRANT SELECT, INSERT, UPDATE ON skybound.billing_email_outbox TO 'skybound_billing'@'%';
GRANT SELECT, INSERT, UPDATE ON skybound.workspace_settings TO 'skybound_billing'@'%';

-- Formatted User ID running numbers: run only after the 20 December 2026 migration.
GRANT SELECT, INSERT, UPDATE ON skybound.user_code_sequences TO 'skybound_billing'@'%';
