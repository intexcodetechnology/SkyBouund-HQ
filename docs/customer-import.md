# Customer creation and Excel import

Manual creation requires Customer Name, international Phone Number, Customer Lifecycle and Lead Outcome. Pending and New are preselected. CustomerValidation provides the same backend field rules for manual entry and imports. All other fields remain optional, including independent installation/expiry dates and contract length without a product name.

The Customer Database displays HP Code → Customer → Phone Number → IC Number → Existing Product → Address → Lifecycle → Installation → Lead Outcome → Actions. Phones remain strings and the table scrolls horizontally on small screens. Name/phone search accepts common separators and an international 00 prefix without rewriting stored numbers. Search remains inside the existing authorized tenant/branch scope.

**Filters (synced to the URL):** search (name, phone or HP code) applies 350 ms after typing stops or on Enter. Lifecycle, Action status, Calling (Callable / Do Not Call), Installation (has / no installation date) and Sort (newest, oldest, name A–Z / Z–A) apply instantly. Query parameters: `search`, `status`, `outcome`, `dnc=yes|no`, `installed=yes|no`, `sort`; defaults are omitted. The URL updates in place, so refresh, shared links, Back/Forward and the dashboard "View Customer" link keep the filters. Active filters show as removable chips with Clear all, and a "Showing X–Y of N customers" line.

**Delete:** each row has a red Delete button, and Edit Customer has "Delete customer" (customers.archive permission). Both open a confirmation dialog. After confirmation, `DELETE /customers/{id}` **permanently deletes** the customer in one transaction: its tasks, then leads and installations (customer_products), then the customers row. Foreign keys restrict deletes, so children are removed explicitly. It cannot be undone. Only an audit event `customer.deleted` remains, holding the actor, time, customer UUID and deleted counts, with no customer details. Stale versions are rejected. Customers archived before 14 December 2026 (soft-deleted, `deleted_at` set) stay hidden; the Customer model keeps SoftDeletes for them.

## Import workflow

The dialog shows three steps: **Upload file → Review rows → Done**.

### Customer lists (one per upload)

Since 14 December 2026 every upload goes into a **customer list**, chosen from the **List** dropdown at the start of the Customer Database filter bar, so uploads are never mixed in one table. The upload step has an **Import into** choice:

- **New list** (default): named after the file (without extension). The list is created only when the first customer is saved, so an upload that imports nothing leaves no empty list.
- **Add to existing list**: appends to a list from an earlier upload.

List dropdown options: one per upload (newest first, with upload date and customer count), **Added manually** (customers with no list: added by hand while viewing Added manually or All customers, or created before lists existed) and **All customers**. The page opens on the list holding the most recently added customer (an upload list or Added manually), sorted newest first; customers saved in the same second (one import) are ordered by their time-ordered UUIDv7 id. A `search` link from another page with no `list` opens All customers. Add Customer saves into the list being viewed (otherwise Added manually). Editing never moves a customer between lists. After an import, the page opens that list. Lists cannot yet be renamed or deleted from the UI.

1. Open Customer Database → Import Customers → Download Excel Template (button on the template card).
2. Fill the real .xlsx template or upload an existing .xlsx / .xls workbook by clicking the drop area or dragging the file onto it. UTF-8 comma-separated CSV remains supported. Maximum 2 MB, 500 customer rows and 40 source columns; the first worksheet is read. The chosen file's name and size are shown with a remove (✕) button. Formatting rules are under "Formatting tips".
3. Select Preview import (disabled until a file is chosen). No customer records are written at this stage.
4. **Review rows.** The review step shows no summary cards and no report link; it shows:
   - **Detected column mapping**: a collapsible panel with "N matched" / "N ignored" badges. Each spreadsheet column shows its letter (A, B, …), the source heading and the field it maps to; ignored columns are greyed and dashed. If Customer Name or Phone Number is not found, the panel opens automatically with a red warning.
   - **Row selection**: every importable row (valid or duplicate) is ticked by default. "Select all" in the toolbar ticks/unticks all, with a "selected of importable" count. Invalid rows cannot be ticked. Unticked rows are dimmed and are not imported.
   - **Remove row**: the red bin button takes a row out of the preview. "Restore N removed rows" brings them back.
   - Row status badges: green Valid, amber Duplicate, red Invalid. Masked IC and a "Customer details" expander per row.
5. Valid, ticked rows create new customers. Invalid rows are not imported. Duplicates default to Skip; authorized, unambiguous matches offer an explicit Update existing action, which applies only while the row is still ticked.
6. Confirm import (disabled when no row is ticked). The server rechecks current permissions, identities and record versions before writing. Unticked and removed rows are sent as `excluded` and recorded as **Removed**. Customer Database refreshes automatically without reloading the browser.
7. **Done.** A banner ("X of Y customers saved", amber if any row failed), a breakdown bar and six animated cards: Rows in file, Imported, Updated, Skipped, Removed, Failed. Numbers count up, cards lift on hover, and animation is off when the system prefers reduced motion. The **Error report** panel offers PDF, Excel (.xlsx) and CSV downloads.

### Popups

Customer Database uses the system popup for every save:

| Action | Success | Failure |
|---|---|---|
| Add / Edit Customer | "Customer created" / "Customer saved" | "Changes not saved" with the validation messages |
| Action Status (table dropdown) | "Saved successfully" | "Changes not saved" (no extra toast) |
| Delete | "Customer deleted" | Error popup |
| Import (preview) | none, the review step opens | "File could not be read" |
| Import (confirm) | "Customers imported" with counts, auto-closes after 4 s; "No customers were saved" (info) when every row was skipped, removed or failed | "Import failed" with the reasons |

The import calls JSON endpoints with fetch, not Inertia visits, so it raises the popup through `showSystemPopup()` exported by `resources/js/components/system-popup.tsx`. Import errors also remain as red text inside the dialog.

### Row statuses

| Stage | Status | Meaning |
|---|---|---|
| Preview | valid | Ready to create a new customer |
| Preview | invalid | Fails validation; never imported |
| Preview | duplicate | Matches an existing customer or an earlier row; skipped unless Update existing is chosen |
| Completed | imported | New customer created |
| Completed | updated | Existing customer updated |
| Completed | skipped | Duplicate left unchanged, or a duplicate appeared after preview |
| Completed | removed | Unticked or removed by the user during review |
| Completed | failed | Invalid, or the matched customer changed after preview |

### Error report

`GET /customers/import/{batch}/errors?format=pdf|xlsx|csv` (default csv) downloads `customer-import-errors.<format>`. All formats list only rows that have messages (skipped, removed, failed, or invalid/duplicate before confirmation), using readable status labels. CustomerImportReport builds all three:

- **PDF** (dompdf, A4): SkyBound header band, branch, generated time (with timezone), import status, coloured summary tiles and a striped table with status pills.
- **Excel (.xlsx)**: title, branch/generated/status details, summary counts, then a table with a frozen dark header, filters, coloured status cells and wrapped details. Built without ext-zip using `App\Support\StoredZip`, shared with the template.
- **CSV**: UTF-8 with BOM; columns Spreadsheet Row, Status, Details. Formula prefixes are neutralised.

No format contains customer names, phone, IC, addresses or other spreadsheet values.

The template contains Customer Name, Phone Number, Customer Lifecycle, Lead Outcome, IC Number, HP Code / Source Reference, Customer Address, Existing Product / Model, Installation Date, Expiry Date, Contract Length (Months), Do Not Call and Latest Lead Remark. Template columns use Excel Text formatting to preserve identifiers. Exact template headings, internal field names and common aliases such as Name, Mobile Number and HP Code map automatically. Extra unrecognized columns are shown as Ignored; duplicate mappings and organization/branch/record-ID override columns are rejected.

Only Name and Phone are mandatory import columns. Blank/omitted Lifecycle and Lead Outcome default to Pending and New. Supplied statuses must match configured keys or labels. Blank Do Not Call defaults to false; Yes/No, True/False and 1/0 are accepted.

Use Text cells for phones, IC and HP codes; the reader keeps their string values. Explicit XLSX zero-padding formats are honored. Digits already discarded by Excel cannot be recovered: do not enter long identifiers as numeric/scientific cells. Phones require + followed by 8–15 digits, starting with a nonzero country code. IC is blank or exactly 12 digits. Dates support ISO YYYY-MM-DD strings and Excel date cells. Contract length is 1–240 months; expiry cannot precede installation when both are supplied. Use values, not formulas.

## Duplicate and update behavior

The customer schema has no universal unique business identifier. Potential duplicates therefore use exact canonical phone or exact decrypted IC **within the target customer list** of the current authorized branch. A new list starts empty, so only repeated rows inside the file are duplicates; the same phone number may exist in several lists. IC matching first narrows by its last four digits, then compares the complete value securely in memory. HP references are preserved but are not assumed unique.

Repeated spreadsheet identities are skipped after the first valid occurrence. Multiple database matches, or a phone match carrying a conflicting IC, cannot be updated automatically. Existing matches are updated only when the uploader explicitly selects that row and still holds customers.update permission at confirmation.

Updates replace supplied **nonblank** fields and preserve omitted/blank optional fields, existing installation data, lifecycle/outcome and Do Not Call flags. A blank default does not reset an existing value. Explicit No/false may change Do Not Call, but grants no calling consent. Record-version conflicts fail the affected row for a new preview; newly appearing duplicates are skipped. Repeated confirmation of the same completed batch returns its original counts without repeating writes. Import confirmations serialize within each branch and lock fresh identity matches.

Imported customers are saved by CustomerService, with the same tenant context, policies, encrypted IC, leads, optional installations and per-customer audit events as manual creation. Predictable row failures are reported individually; unexpected database failures roll back the confirmation transaction.

## Security and retention

Previews/reports are bound to the uploader and current organization/branch. Every preview, confirmation, report and cancellation endpoint enforces authentication, verified active account, subscription, membership and customer permissions. API responses are private/no-store and state changes use CSRF protection. Request-provided IDs never select a destination tenant.

Raw uploaded files are read from PHP's temporary upload and are not copied into public or persistent application storage. Staged row data is encrypted in customer_import_batches; IC is masked in preview responses. It is purged from a batch immediately on completion or cancellation. Previews expire after 30 minutes; completed sanitized error reports expire after 24 hours. The hourly customers:prune-imports command deletes expired batches, including any remaining encrypted preview payload. Deleting an uploader also removes their ephemeral batches.

Reports (PDF, XLSX and CSV) include row numbers, status and validation/review messages, with no customer values. Audit events record batch IDs, field names and counts, never raw IC, phone, addresses, remarks or spreadsheet contents. Preview/completion/cancellation are audited in addition to existing per-customer events.

XLSX parsing uses bounded archive decompression and rejects formulas/entity declarations. Legacy XLS uses a read-only parser in a separate PHP CLI worker with a 10-second timeout and 128 MB memory cap. No macros, spreadsheet formulas, external links or uploaded code are executed. Do Not Call = false never creates a consent or permission-to-call record; the calling engine is unchanged.

## Deployment and verification

Run composer install (SimpleXLSX and SimpleXLS), then apply 2026_12_11_000001_allow_customer_installation_without_product_name, 2026_12_11_000002_create_customer_import_batches and 2026_12_14_000002_create_customer_lists (grant customer_lists as in database/runtime-role.sql) using the authorized migration account. The web runtime needs SELECT/INSERT/UPDATE/DELETE on customer_import_batches (now listed in database/runtime-role.sql), retaining its existing restricted grants elsewhere. PDF reports use the existing dompdf dependency and need a writable storage/app/private temp directory. The existing scheduler runs customers:prune-imports hourly. Legacy XLS requires PHP CLI and proc_open available to Symfony Process; no optional PHP zip extension is needed. Rebuild frontend assets normally.

Frontend: CustomerImportDialog (upload, review and column mapping), CustomerImportResults (done step), showSystemPopup in system-popup.tsx, styles in resources/css/customer-dialogs.css and customer-import.css; reused by Customer Database. Backend: CustomerImportController, CustomerImport, CustomerSpreadsheetReader, CustomerImportTemplate, CustomerImportReport (resources/views/imports/customer-report.blade.php for PDF), App\Support\StoredZip and encrypted CustomerImportBatch.

API: `POST /customers/import` takes `file` and optional `customer_list_id` (existing list in the current branch; omit for a new list). Preview and confirm responses include `list: {id, name, is_new}` (`id` is null for a new list until confirmation, and `list` is null when nothing was imported into a new list). `POST /customers/import/{batch}/confirm` takes `updates` (required, duplicate row numbers to update) and optional `excluded` (row numbers to leave out). A row in both lists is rejected.

Tests: CustomerWorkspaceTest, CustomerWorkbookGuardTest, customer-excel-import.spec.ts and customer-required-fields.spec.ts. Browser fixtures use an isolated *_browser_testing database and genuine XLSX/BIFF8 files. Previews are in design/previews/customer-excel-*.png.
