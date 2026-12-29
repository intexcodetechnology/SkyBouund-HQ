import {
    ArrowRight,
    ChevronDown,
    Columns3,
    TriangleAlert,
    CloudUpload,
    Download,
    FileSpreadsheet,
    RotateCcw,
    ShieldCheck,
    Trash2,
    X,
    Eye,
    Upload,
    Check,
} from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import ImportResults from '@/components/customer-import-results';
import { showSystemPopup } from '@/components/system-popup';
import {
    Dialog,
    DialogContent,
    DialogDescription,
    DialogHeader,
    DialogTitle,
} from '@/components/ui/dialog';
import '../../css/customer-import.css';
import '../../css/customer-dialogs.css';
import type { CustomerList } from '@/pages/shared/customers';

function fileSize(bytes: number): string {
    return bytes < 1024 * 1024
        ? `${Math.max(1, Math.round(bytes / 1024))} KB`
        : `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

const steps = ['Upload file', 'Review rows', 'Done'];

const REQUIRED_COLUMNS = ['Customer Name', 'Phone Number'];

/** Spreadsheet column letter for a zero-based index: 0 → A, 26 → AA. */
function columnLetter(index: number): string {
    let letter = '';
    for (let n = index + 1; n > 0; n = Math.floor((n - 1) / 26)) {
        letter = String.fromCharCode(65 + ((n - 1) % 26)) + letter;
    }
    return letter;
}

function ColumnMapping({
    mapping,
}: {
    mapping: { column: string; field: string }[];
}) {
    const matched = mapping.filter((item) => item.field !== 'Ignored');
    const missing = REQUIRED_COLUMNS.filter(
        (field) => !matched.some((item) => item.field === field),
    );
    return (
        <details className="hq-mapping" open={missing.length > 0}>
            <summary>
                <Columns3 size={16} aria-hidden="true" />
                <span className="hq-mapping-title">
                    Detected column mapping
                </span>
                <span className="hq-mapping-badge" data-tone="ok">
                    {matched.length} matched
                </span>
                {mapping.length > matched.length && (
                    <span className="hq-mapping-badge" data-tone="muted">
                        {mapping.length - matched.length} ignored
                    </span>
                )}
                <ChevronDown
                    size={16}
                    className="hq-mapping-chevron"
                    aria-hidden="true"
                />
            </summary>
            {missing.length > 0 && (
                <p className="hq-mapping-warning" role="alert">
                    <TriangleAlert size={14} aria-hidden="true" />
                    Required column{missing.length > 1 ? 's' : ''} not found:{' '}
                    {missing.join(', ')}. Rename the heading to match the
                    template.
                </p>
            )}
            <ul>
                {mapping.map((item, index) => (
                    <li key={index} data-ignored={item.field === 'Ignored'}>
                        <span className="hq-mapping-letter">
                            {columnLetter(index)}
                        </span>
                        <span className="hq-mapping-source" title={item.column}>
                            {item.column || '(empty column)'}
                        </span>
                        <ArrowRight
                            size={13}
                            className="hq-mapping-arrow"
                            aria-label="maps to"
                        />
                        <span className="hq-mapping-field">{item.field}</span>
                    </li>
                ))}
            </ul>
        </details>
    );
}

type PreviewRow = {
    row: number;
    fields: Record<string, string | number | boolean | null>;
    status: 'valid' | 'invalid' | 'duplicate';
    errors: string[];
    corrections?: string[];
    can_update: boolean;
    existing_name: string | null;
};
type ImportBatch = {
    id: string;
    status: 'preview' | 'completed';
    summary: Record<string, number>;
    rows: PreviewRow[];
    mapping: { column: string; field: string }[];
    report_url: string;
    /** The list (tab) these customers go into; is_new until confirmation creates it. */
    list: { id: string | null; name: string; is_new: boolean } | null;
};

const fieldLabels: Record<string, string> = {
    legacy_hp_code: 'HP code / source reference',
    lifecycle_status: 'Customer lifecycle',
    action_status: 'Lead outcome',
    address: 'Customer address',
    existing_product: 'Existing product / model',
    installed_on: 'Installation date',
    expires_on: 'Expiry date',
    contract_months: 'Contract length (months)',
    do_not_call: 'Do Not Call',
    remark: 'Latest lead remark',
};

async function send(path: string, method: string, body?: FormData | object) {
    const token = document.cookie
        .split('; ')
        .find((cookie) => cookie.startsWith('XSRF-TOKEN='))
        ?.slice('XSRF-TOKEN='.length);
    const multipart = body instanceof FormData;
    const response = await fetch(path, {
        method,
        credentials: 'same-origin',
        cache: 'no-store',
        headers: {
            Accept: 'application/json',
            'X-Requested-With': 'XMLHttpRequest',
            ...(token ? { 'X-XSRF-TOKEN': decodeURIComponent(token) } : {}),
            ...(!multipart && body
                ? { 'Content-Type': 'application/json' }
                : {}),
        },
        body: multipart ? body : body ? JSON.stringify(body) : undefined,
    });
    if (response.status === 204) return null;
    const data = await response.json().catch(() => null);
    if (!response.ok) {
        const errors = data?.errors as Record<string, string[]> | undefined;
        throw new Error(
            errors
                ? Object.values(errors).flat().join('\n')
                : response.status === 419
                  ? 'Your session expired. Refresh the page and sign in again.'
                  : response.status === 403
                    ? 'You do not have permission to perform this import action.'
                    : 'The import could not be completed. Try again or upload the file again.',
        );
    }
    return data as ImportBatch;
}

export default function CustomerImportDialog({
    open,
    onOpenChange,
    onImported,
    lists,
}: {
    open: boolean;
    onOpenChange: (value: boolean) => void;
    onImported: (listId: string | null) => void;
    lists: CustomerList[];
}) {
    const [file, setFile] = useState<File | null>(null);
    // '' = new list named after the file; otherwise add to an existing list.
    const [target, setTarget] = useState('');
    const [batch, setBatch] = useState<ImportBatch | null>(null);
    const [updates, setUpdates] = useState<number[]>([]);
    // Review step: rows ticked for import (all importable rows by default) and rows deleted from the preview.
    const [selected, setSelected] = useState<number[]>([]);
    const [removed, setRemoved] = useState<number[]>([]);
    const [busy, setBusy] = useState(false);
    const [error, setError] = useState('');
    const [dragging, setDragging] = useState(false);
    const input = useRef<HTMLInputElement>(null);
    const step = !batch ? 0 : batch.status === 'preview' ? 1 : 2;
    const visibleRows = (batch?.rows ?? []).filter(
        (row) => !removed.includes(row.row),
    );
    const selectable = visibleRows.filter((row) => row.status !== 'invalid');
    const selectedCount = selectable.filter((row) =>
        selected.includes(row.row),
    ).length;
    const allSelected =
        selectable.length > 0 && selectedCount === selectable.length;
    const chosenUpdates = updates.filter(
        (number) => selected.includes(number) && !removed.includes(number),
    );
    function toggleRow(number: number, checked: boolean) {
        setSelected((previous) =>
            checked
                ? [...previous.filter((value) => value !== number), number]
                : previous.filter((value) => value !== number),
        );
    }
    function toggleAll(checked: boolean) {
        setSelected(checked ? selectable.map((row) => row.row) : []);
    }
    function removeRow(number: number) {
        setRemoved((previous) => [...previous, number]);
        toggleRow(number, false);
    }
    /** Inline message stays in the dialog; the system popup makes sure it is noticed. */
    function fail(title: string, message: string) {
        setError(message);
        const errors = message.split('\n').filter(Boolean);
        showSystemPopup({
            kind: 'error',
            title,
            message:
                errors.length > 1
                    ? 'Nothing was saved. Please fix the following and try again.'
                    : `Nothing was saved. ${errors[0] ?? ''}`.trim(),
            errors: errors.length > 1 ? errors : undefined,
        });
    }
    function announce(summary: Record<string, number>) {
        const imported = summary.imported ?? 0;
        const updated = summary.updated ?? 0;
        const notSaved =
            (summary.skipped ?? 0) +
            (summary.removed ?? 0) +
            (summary.failed ?? 0);
        const parts = [
            `${imported} new customer${imported === 1 ? '' : 's'} imported`,
            updated > 0 ? `${updated} updated` : '',
            notSaved > 0 ? `${notSaved} not saved` : '',
        ].filter(Boolean);
        showSystemPopup(
            imported + updated > 0
                ? {
                      kind: 'success',
                      title: 'Customers imported',
                      message: `${parts.join(', ')}.`,
                  }
                : {
                      kind: 'info',
                      title: 'No customers were saved',
                      message: `All ${notSaved} row${notSaved === 1 ? ' was' : 's were'} skipped, removed or failed. Download the error report to see why.`,
                  },
        );
    }
    function choose(chosen: File | null) {
        setFile(chosen);
        setError('');
        if (!chosen && input.current) input.current.value = '';
    }
    useEffect(() => {
        if (open) {
            // Each upload is a separate list by default, even while viewing one.
            setTarget('');
            setFile(null);
            setBatch(null);
            setUpdates([]);
            setSelected([]);
            setRemoved([]);
            setError('');
        }
    }, [open]);

    async function close() {
        if (busy) return;
        if (batch?.status === 'preview') {
            await send(`/customers/import/${batch.id}`, 'DELETE').catch(
                () => null,
            );
        }
        onOpenChange(false);
    }
    async function preview() {
        if (!file) {
            setError('Choose an Excel file first.');
            return;
        }
        setBusy(true);
        setError('');
        try {
            const data = new FormData();
            data.append('file', file);
            if (target) data.append('customer_list_id', target);
            const result = await send('/customers/import', 'POST', data);
            setBatch(result);
            setRemoved([]);
            setSelected(
                (result?.rows ?? [])
                    .filter((row) => row.status !== 'invalid')
                    .map((row) => row.row),
            );
        } catch (exception) {
            fail(
                'File could not be read',
                exception instanceof Error
                    ? exception.message
                    : 'The file could not be read.',
            );
        } finally {
            setBusy(false);
        }
    }
    async function confirm() {
        if (!batch) return;
        setBusy(true);
        setError('');
        try {
            const result = await send(
                `/customers/import/${batch.id}/confirm`,
                'POST',
                {
                    updates: chosenUpdates,
                    // Removed rows, plus importable rows the user unticked.
                    excluded: batch.rows
                        .filter(
                            (row) =>
                                removed.includes(row.row) ||
                                (row.status !== 'invalid' &&
                                    !selected.includes(row.row)),
                        )
                        .map((row) => row.row),
                },
            );
            setBatch(result);
            onImported(result?.list?.id ?? null);
            announce(result?.summary ?? {});
        } catch (exception) {
            fail(
                'Import failed',
                exception instanceof Error
                    ? exception.message
                    : 'The import could not be saved.',
            );
        } finally {
            setBusy(false);
        }
    }

    return (
        <Dialog
            open={open}
            onOpenChange={(value) => {
                if (!value) void close();
            }}
        >
            <DialogContent
                className={`hq-dialog ${batch?.status === 'preview' ? 'hq-import-dialog' : 'hq-import-dialog-narrow'}`}
                aria-busy={busy}
            >
                <DialogHeader className="hq-dialog-head">
                    <span className="hq-dialog-icon" aria-hidden="true">
                        <FileSpreadsheet size={18} />
                    </span>
                    <div>
                        <DialogTitle>
                            {batch?.status === 'completed'
                                ? 'Import complete'
                                : 'Import Customers'}
                        </DialogTitle>
                        <DialogDescription>
                            {batch
                                ? 'Review customer rows and import results for your current branch.'
                                : 'Upload an Excel workbook, review the validation preview, then confirm the import.'}
                        </DialogDescription>
                    </div>
                </DialogHeader>
                <ol className="hq-steps" aria-label="Import progress">
                    {steps.map((label, index) => (
                        <li
                            key={label}
                            data-state={
                                index < step
                                    ? 'done'
                                    : index === step
                                      ? 'current'
                                      : 'next'
                            }
                            aria-current={index === step ? 'step' : undefined}
                        >
                            <span>{index < step ? '✓' : index + 1}</span>
                            {label}
                        </li>
                    ))}
                </ol>
                {!batch && (
                    <form
                        className="hq-import-upload"
                        onSubmit={(event) => {
                            event.preventDefault();
                            void preview();
                        }}
                    >
                        <div
                            className="hq-template-card"
                        >
                            <FileSpreadsheet size={22} aria-hidden="true" />
                            <div>
                                <strong>Start from the Excel template</strong>
                                <p>
                                    Column headings already match. Only Customer
                                    Name and Phone Number are required.
                                </p>
                            </div>
                            <Button asChild variant="outline" size="sm">
                                <a href="/customers/import-template">
                                    <Download size={14} />
                                    Download Excel Template
                                </a>
                            </Button>
                        </div>
                        <label
                            htmlFor="customer_import_file"
                            className="hq-dropzone"
                            data-dragging={dragging}
                            data-disabled={busy}
                            onDragOver={(event) => {
                                event.preventDefault();
                                setDragging(true);
                            }}
                            onDragLeave={() => setDragging(false)}
                            onDrop={(event) => {
                                event.preventDefault();
                                setDragging(false);
                                if (!busy)
                                    choose(
                                        event.dataTransfer.files?.[0] ?? null,
                                    );
                            }}
                        >
                            <CloudUpload size={28} aria-hidden="true" />
                            <strong>
                                Click to choose a file, or drag it here
                            </strong>
                            <small>
                                .xlsx or .xls (CSV also supported) · max 2 MB ·
                                up to 500 rows
                            </small>
                            <input
                                ref={input}
                                id="customer_import_file"
                                type="file"
                                className="sr-only"
                                aria-label="Excel file (.xlsx or .xls; CSV also supported)"
                                accept=".xlsx,.xls,.csv"
                                disabled={busy}
                                onChange={(event) =>
                                    choose(event.target.files?.[0] ?? null)
                                }
                            />
                        </label>
                        {file && (
                            <div className="hq-file-chip">
                                <FileSpreadsheet size={16} aria-hidden="true" />
                                <span>
                                    <strong>{file.name}</strong>
                                    <small>{fileSize(file.size)}</small>
                                </span>
                                <button
                                    type="button"
                                    aria-label="Remove selected file"
                                    disabled={busy}
                                    onClick={() => choose(null)}
                                >
                                    <X size={14} />
                                </button>
                            </div>
                        )}
                        <label
                            className="hq-import-target"
                            htmlFor="customer_import_target"
                        >
                            <span>Import into</span>
                            <select
                                id="customer_import_target"
                                value={target}
                                disabled={busy}
                                onChange={(event) =>
                                    setTarget(event.target.value)
                                }
                            >
                                <option value="">
                                    New list
                                    {file
                                        ? `: ${file.name.replace(/\.[^.]+$/, '')}`
                                        : ' (named after the file)'}
                                </option>
                                {lists.map((list) => (
                                    <option key={list.id} value={list.id}>
                                        Add to existing list: {list.name}
                                    </option>
                                ))}
                            </select>
                            <small>
                                {target
                                    ? 'Duplicate phone or IC numbers are checked against this list only.'
                                    : 'This upload becomes its own list in the Customer Database List dropdown. Duplicates are checked within the file only.'}
                            </small>
                        </label>
                        <details className="hq-import-tips">
                            <summary>Formatting tips</summary>
                            <ul>
                                <li>
                                    Blank Lifecycle and Lead Outcome default to
                                    Pending and New.
                                </li>
                                <li>
                                    Format phone, IC and HP code columns as Text
                                    to keep + signs and leading zeros.
                                </li>
                                <li>
                                    Use YYYY-MM-DD dates or Excel date cells,
                                    and Yes/No for Do Not Call.
                                </li>
                                <li>
                                    Only the first worksheet is read. Use
                                    values, not formulas.
                                </li>
                            </ul>
                        </details>
                        <div className="hq-form-footer">
                            <Button
                                type="button"
                                variant="outline"
                                disabled={busy}
                                onClick={() => void close()}
                            >
                                <X aria-hidden="true" />
                                Cancel
                            </Button>
                            <Button
                                disabled={busy || !file}
                            >
                                <Eye aria-hidden="true" />
                                {busy ? 'Reading file…' : 'Preview Import'}
                            </Button>
                        </div>
                    </form>
                )}
                {batch && (
                    <>
                        {batch.status === 'preview' ? (
                            <>
                                {batch.list && (
                                    <p className="hq-import-list-note">
                                        <FileSpreadsheet
                                            size={14}
                                            aria-hidden="true"
                                        />
                                        {batch.list.is_new
                                            ? 'Creates a new customer list: '
                                            : 'Adds to the customer list: '}
                                        <strong>{batch.list.name}</strong>
                                    </p>
                                )}
                                <ColumnMapping mapping={batch.mapping} />
                                <p className="hq-subtitle">
                                    Valid rows create new customers. Invalid
                                    rows are not imported. Duplicates are
                                    skipped unless you explicitly choose Update
                                    existing. Updates replace supplied nonblank
                                    fields; blank optional cells preserve
                                    existing data. Conflicting or ambiguous
                                    matches require manual review.
                                </p>
                                <div className="hq-import-toolbar">
                                    <label className="hq-import-select-all">
                                        <Checkbox
                                            checked={
                                                allSelected
                                                    ? true
                                                    : selectedCount > 0
                                                      ? 'indeterminate'
                                                      : false
                                            }
                                            disabled={
                                                busy || selectable.length === 0
                                            }
                                            onCheckedChange={(value) =>
                                                toggleAll(value === true)
                                            }
                                        />
                                        Select all
                                    </label>
                                    <span role="status">
                                        <strong>{selectedCount}</strong> of{' '}
                                        {selectable.length} importable rows
                                        selected
                                    </span>
                                    {removed.length > 0 && (
                                        <button
                                            type="button"
                                            className="hq-import-restore"
                                            disabled={busy}
                                            onClick={() => setRemoved([])}
                                        >
                                            <RotateCcw size={13} />
                                            Restore {removed.length} removed row
                                            {removed.length === 1 ? '' : 's'}
                                        </button>
                                    )}
                                </div>
                                <div
                                    className="hq-table-wrap customer-import-preview"
                                    role="region"
                                    aria-label="Customer import preview"
                                    tabIndex={0}
                                >
                                    <table className="hq-table">
                                        <thead>
                                            <tr>
                                                <th
                                                    scope="col"
                                                    className="hq-import-check"
                                                >
                                                    <span className="sr-only">
                                                        Import
                                                    </span>
                                                </th>
                                                {[
                                                    'Row',
                                                    'Customer / phone',
                                                    'Status',
                                                    'Details / errors',
                                                    'Action',
                                                ].map((label) => (
                                                    <th key={label} scope="col">
                                                        {label}
                                                    </th>
                                                ))}
                                                <th scope="col">
                                                    <span className="sr-only">
                                                        Remove
                                                    </span>
                                                </th>
                                            </tr>
                                        </thead>
                                        <tbody>
                                            {visibleRows.length === 0 && (
                                                <tr>
                                                    <td
                                                        colSpan={7}
                                                        className="hq-import-empty"
                                                    >
                                                        All rows were removed.
                                                        Restore them or cancel
                                                        the import.
                                                    </td>
                                                </tr>
                                            )}
                                            {visibleRows.map((row) => (
                                                <tr
                                                    key={row.row}
                                                    data-excluded={
                                                        row.status ===
                                                            'invalid' ||
                                                        !selected.includes(
                                                            row.row,
                                                        )
                                                    }
                                                >
                                                    <td className="hq-import-check">
                                                        <Checkbox
                                                            aria-label={`Import row ${row.row}`}
                                                            checked={selected.includes(
                                                                row.row,
                                                            )}
                                                            disabled={
                                                                busy ||
                                                                row.status ===
                                                                    'invalid'
                                                            }
                                                            title={
                                                                row.status ===
                                                                'invalid'
                                                                    ? 'Invalid rows cannot be imported'
                                                                    : undefined
                                                            }
                                                            onCheckedChange={(
                                                                value,
                                                            ) =>
                                                                toggleRow(
                                                                    row.row,
                                                                    value ===
                                                                        true,
                                                                )
                                                            }
                                                        />
                                                    </td>
                                                    <td>{row.row}</td>
                                                    <td>
                                                        <strong>
                                                            {String(
                                                                row.fields
                                                                    .display_name ??
                                                                    '',
                                                            )}
                                                        </strong>
                                                        <div className="whitespace-nowrap">
                                                            {String(
                                                                row.fields
                                                                    .phone ??
                                                                    '',
                                                            )}
                                                        </div>
                                                        <small>
                                                            IC:{' '}
                                                            {String(
                                                                row.fields.ic ??
                                                                    '—',
                                                            )}
                                                        </small>
                                                    </td>
                                                    <td>
                                                        <span
                                                            className={`hq-badge hq-import-status-${row.status}`}
                                                        >
                                                            {row.status}
                                                        </span>
                                                    </td>
                                                    <td>
                                                        {row.existing_name && (
                                                            <p>
                                                                Existing
                                                                customer:{' '}
                                                                {
                                                                    row.existing_name
                                                                }
                                                            </p>
                                                        )}
                                                        {row.errors.map(
                                                            (
                                                                message,
                                                                index,
                                                            ) => (
                                                                <p key={index}>
                                                                    {message}
                                                                </p>
                                                            ),
                                                        )}
                                                        {row.corrections?.map(
                                                            (
                                                                message,
                                                                index,
                                                            ) => (
                                                                <p
                                                                    key={`c${index}`}
                                                                    className="customer-import-correction"
                                                                >
                                                                    Auto-corrected:{' '}
                                                                    {message}
                                                                </p>
                                                            ),
                                                        )}
                                                        <details>
                                                            <summary>
                                                                Customer details
                                                            </summary>
                                                            <dl>
                                                                {Object.entries(
                                                                    row.fields,
                                                                )
                                                                    .filter(
                                                                        ([
                                                                            key,
                                                                        ]) =>
                                                                            ![
                                                                                'display_name',
                                                                                'phone',
                                                                                'ic',
                                                                            ].includes(
                                                                                key,
                                                                            ),
                                                                    )
                                                                    .map(
                                                                        ([
                                                                            key,
                                                                            value,
                                                                        ]) => (
                                                                            <div
                                                                                key={
                                                                                    key
                                                                                }
                                                                            >
                                                                                <dt>
                                                                                    {fieldLabels[
                                                                                        key
                                                                                    ] ??
                                                                                        key.replaceAll(
                                                                                            '_',
                                                                                            ' ',
                                                                                        )}
                                                                                </dt>
                                                                                <dd>
                                                                                    {value ===
                                                                                        null ||
                                                                                    value ===
                                                                                        ''
                                                                                        ? '—'
                                                                                        : String(
                                                                                              value,
                                                                                          )}
                                                                                </dd>
                                                                            </div>
                                                                        ),
                                                                    )}
                                                            </dl>
                                                        </details>
                                                    </td>
                                                    <td>
                                                        {row.can_update ? (
                                                            <select
                                                                aria-label={`Duplicate action for row ${row.row}`}
                                                                value={
                                                                    updates.includes(
                                                                        row.row,
                                                                    )
                                                                        ? 'update'
                                                                        : 'skip'
                                                                }
                                                                disabled={busy}
                                                                onChange={(
                                                                    event,
                                                                ) =>
                                                                    setUpdates(
                                                                        (
                                                                            previous,
                                                                        ) =>
                                                                            event
                                                                                .target
                                                                                .value ===
                                                                            'update'
                                                                                ? [
                                                                                      ...previous.filter(
                                                                                          (
                                                                                              number,
                                                                                          ) =>
                                                                                              number !==
                                                                                              row.row,
                                                                                      ),
                                                                                      row.row,
                                                                                  ]
                                                                                : previous.filter(
                                                                                      (
                                                                                          number,
                                                                                      ) =>
                                                                                          number !==
                                                                                          row.row,
                                                                                  ),
                                                                    )
                                                                }
                                                            >
                                                                <option value="skip">
                                                                    Skip
                                                                    duplicate
                                                                </option>
                                                                <option value="update">
                                                                    Update
                                                                    existing
                                                                </option>
                                                            </select>
                                                        ) : row.status ===
                                                              'valid' &&
                                                          selected.includes(
                                                              row.row,
                                                          ) ? (
                                                            'Create customer'
                                                        ) : (
                                                            'Skip row'
                                                        )}
                                                    </td>
                                                    <td>
                                                        <button
                                                            type="button"
                                                            className="hq-import-remove"
                                                            aria-label={`Remove row ${row.row}`}
                                                            title="Remove row from this import"
                                                            disabled={busy}
                                                            onClick={() =>
                                                                removeRow(
                                                                    row.row,
                                                                )
                                                            }
                                                        >
                                                            <Trash2 size={15} />
                                                        </button>
                                                    </td>
                                                </tr>
                                            ))}
                                        </tbody>
                                    </table>
                                </div>
                                {chosenUpdates.length > 0 && (
                                    <p className="hq-error" role="status">
                                        You selected {chosenUpdates.length}{' '}
                                        existing customer(s) for update.
                                        Supplied nonblank values will replace
                                        their current values.
                                    </p>
                                )}
                                <div className="hq-form-footer">
                                    <Button
                                        type="button"
                                        variant="outline"
                                        disabled={busy}
                                        onClick={() => void close()}
                                    >
                                        <X aria-hidden="true" />
                                        Cancel
                                    </Button>
                                    <Button
                                        disabled={busy || selectedCount === 0}
                                        onClick={() => void confirm()}
                                    >
                                        <Upload aria-hidden="true" />
                                        {busy ? 'Importing…' : 'Confirm Import'}
                                    </Button>
                                </div>
                            </>
                        ) : (
                            <>
                                <ImportResults
                                    summary={batch.summary}
                                    reportUrl={batch.report_url}
                                />
                                <Button
                                    className="justify-self-end"
                                    onClick={() => void close()}
                                >
                                    <Check aria-hidden="true" />
                                    Done
                                </Button>
                            </>
                        )}
                    </>
                )}
                {error && (
                    <p className="hq-error whitespace-pre-line" role="alert">
                        {error}
                    </p>
                )}
                <p className="hq-dialog-note">
                    <ShieldCheck size={14} aria-hidden="true" />
                    No customers are saved until you confirm. IC numbers stay
                    encrypted and masked. Do Not Call = No does not mean consent
                    to call. Previews expire after 30 minutes.
                </p>
            </DialogContent>
        </Dialog>
    );
}
