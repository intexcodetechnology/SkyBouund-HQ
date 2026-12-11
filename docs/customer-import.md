# Customer creation and Excel import

Manual creation requires Customer Name, international Phone Number, Customer Lifecycle and Lead Outcome. Pending and New are preselected. CustomerValidation provides the same backend field rules for manual entry and imports. All other fields remain optional, including independent installation/expiry dates and contract length without a product name.

The Customer Database displays HP Code → Customer → Phone Number → IC Number → Existing Product → Address → Lifecycle → Installation → Lead Outcome → Actions. Phones remain strings and the table scrolls horizontally on small screens. Name/phone search accepts common separators and an international 00 prefix without rewriting stored numbers. Search remains inside the existing authorized tenant/branch scope.

## Import workflow

1. Open Customer Database → Import Customers → Download Excel Template.
2. Fill the real .xlsx template or upload an existing .xlsx / .xls workbook. UTF-8 comma-separated CSV remains supported. Maximum 2 MB, 500 customer rows and 40 source columns; the first worksheet is read.
3. Select Preview import. No customer records are written at this stage.
4. Review valid, invalid and potential-duplicate rows, the detected column mapping, masked IC and customer details. Download the row-numbered error report where needed.
5. Valid rows create new customers. Invalid rows are not imported. Duplicates default to Skip; authorized, unambiguous matches offer an explicit Update existing action.
6. Confirm import. The server rechecks current permissions, identities and record versions before writing. Completion reports actual imported, updated, skipped and failed counts. Customer Database refreshes automatically without reloading the browser.

The template contains Customer Name, Phone Number, Customer Lifecycle, Lead Outcome, IC Number, HP Code / Source Reference, Customer Address, Existing Product / Model, Installation Date, Expiry Date, Contract Length (Months), Do Not Call and Latest Lead Remark. Template columns use Excel Text formatting to preserve identifiers. Exact template headings, internal field names and common aliases such as Name, Mobile Number and HP Code map automatically. Extra unrecognized columns are shown as Ignored; duplicate mappings and organization/branch/record-ID override columns are rejected.

Only Name and Phone are mandatory import columns. Blank/omitted Lifecycle and Lead Outcome default to Pending and New. Supplied statuses must match configured keys or labels. Blank Do Not Call defaults to false; Yes/No, True/False and 1/0 are accepted.

Use Text cells for phones, IC and HP codes; the reader keeps their string values. Explicit XLSX zero-padding formats are honored. Digits already discarded by Excel cannot be recovered: do not enter long identifiers as numeric/scientific cells. Phones require + followed by 8–15 digits, starting with a nonzero country code. IC is blank or exactly 12 digits. Dates support ISO YYYY-MM-DD strings and Excel date cells. Contract length is 1–240 months; expiry cannot precede installation when both are supplied. Use values, not formulas.

## Duplicate and update behavior

The customer schema has no universal unique business identifier. Potential duplicates therefore use exact canonical phone or exact decrypted IC within the current authorized branch. IC matching first narrows by its last four digits, then compares the complete value securely in memory. HP references are preserved but are not assumed unique.

Repeated spreadsheet identities are skipped after the first valid occurrence. Multiple database matches, or a phone match carrying a conflicting IC, cannot be updated automatically. Existing matches are updated only when the uploader explicitly selects that row and still holds customers.update permission at confirmation.

Updates replace supplied **nonblank** fields and preserve omitted/blank optional fields, existing installation data, lifecycle/outcome and Do Not Call flags. A blank default does not reset an existing value. Explicit No/false may change Do Not Call, but grants no calling consent. Record-version conflicts fail the affected row for a new preview; newly appearing duplicates are skipped. Repeated confirmation of the same completed batch returns its original counts without repeating writes. Import confirmations serialize within each branch and lock fresh identity matches.

Imported customers are saved by CustomerService, with the same tenant context, policies, encrypted IC, leads, optional installations and per-customer audit events as manual creation. Predictable row failures are reported individually; unexpected database failures roll back the confirmation transaction.

## Security and retention

Previews/reports are bound to the uploader and current organization/branch. Every preview, confirmation, report and cancellation endpoint enforces authentication, verified active account, subscription, membership and customer permissions. API responses are private/no-store and state changes use CSRF protection. Request-provided IDs never select a destination tenant.

Raw uploaded files are read from PHP's temporary upload and are not copied into public or persistent application storage. Staged row data is encrypted in customer_import_batches; IC is masked in preview responses. It is purged from a batch immediately on completion or cancellation. Previews expire after 30 minutes; completed sanitized error reports expire after 24 hours. The hourly customers:prune-imports command deletes expired batches, including any remaining encrypted preview payload. Deleting an uploader also removes their ephemeral batches.

Reports include row numbers, status and validation/review messages, with no customer values. Audit events record batch IDs, field names and counts, never raw IC, phone, addresses, remarks or spreadsheet contents. Preview/completion/cancellation are audited in addition to existing per-customer events.

XLSX parsing uses bounded archive decompression and rejects formulas/entity declarations. Legacy XLS uses a read-only parser in a separate PHP CLI worker with a 10-second timeout and 128 MB memory cap. No macros, spreadsheet formulas, external links or uploaded code are executed. Do Not Call = false never creates a consent or permission-to-call record; the calling engine is unchanged.

## Deployment and verification

Run composer install (SimpleXLSX and SimpleXLS), then apply 2026_12_11_000001_allow_customer_installation_without_product_name and 2026_12_11_000002_create_customer_import_batches using the authorized migration account. The web runtime needs SELECT/INSERT/UPDATE/DELETE on customer_import_batches, retaining its existing restricted grants elsewhere. The existing scheduler runs customers:prune-imports hourly. Legacy XLS requires PHP CLI and proc_open available to Symfony Process; no optional PHP zip extension is needed. Rebuild frontend assets normally.

Frontend: CustomerImportDialog, reused by Customer Database. Backend: CustomerImportController, CustomerImport, CustomerSpreadsheetReader, CustomerImportTemplate and encrypted CustomerImportBatch. Tests: CustomerWorkspaceTest, CustomerWorkbookGuardTest, customer-excel-import.spec.ts and customer-required-fields.spec.ts. Browser fixtures use an isolated *_browser_testing database and genuine XLSX/BIFF8 files. Previews are in design/previews/customer-excel-*.png.
