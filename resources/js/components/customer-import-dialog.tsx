import { useEffect, useState } from 'react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import {
    Dialog,
    DialogContent,
    DialogDescription,
    DialogHeader,
    DialogTitle,
} from '@/components/ui/dialog';
import { Field } from '@/components/workspace';
import '../../css/customer-import.css';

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
}: {
    open: boolean;
    onOpenChange: (value: boolean) => void;
    onImported: () => void;
}) {
    const [file, setFile] = useState<File | null>(null);
    const [batch, setBatch] = useState<ImportBatch | null>(null);
    const [updates, setUpdates] = useState<number[]>([]);
    const [busy, setBusy] = useState(false);
    const [error, setError] = useState('');
    useEffect(() => {
        if (open) {
            setFile(null);
            setBatch(null);
            setUpdates([]);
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
            setBatch(await send('/customers/import', 'POST', data));
        } catch (exception) {
            setError(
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
            setBatch(
                await send(`/customers/import/${batch.id}/confirm`, 'POST', {
                    updates,
                }),
            );
            onImported();
        } catch (exception) {
            setError(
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
                className="hq-dialog hq-import-dialog"
                aria-busy={busy}
            >
                <DialogHeader>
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
                </DialogHeader>
                {!batch && (
                    <>
                        <a
                            href="/customers/import-template"
                            className="underline"
                        >
                            Download Excel Template
                        </a>
                        <p className="hq-subtitle">
                            Customer Name and Phone Number are required. Blank
                            Lifecycle and Lead Outcome default to Pending and
                            New. Other fields are optional. Format phone, IC and
                            HP codes as Text to preserve + signs and leading
                            zeros. Use YYYY-MM-DD dates or Excel date cells, and
                            Yes/No for Do Not Call.
                        </p>
                        <form
                            onSubmit={(event) => {
                                event.preventDefault();
                                void preview();
                            }}
                        >
                            <Field
                                name="customer_import_file"
                                label="Excel file (.xlsx or .xls; CSV also supported)"
                                required
                            >
                                <Input
                                    id="customer_import_file"
                                    type="file"
                                    required
                                    accept=".xlsx,.xls,.csv"
                                    disabled={busy}
                                    onChange={(event) =>
                                        setFile(event.target.files?.[0] ?? null)
                                    }
                                />
                            </Field>
                            <p className="hq-subtitle mt-3">
                                Maximum 2 MB and 500 customer rows, first
                                worksheet only. Use values, not formulas. No
                                customers are saved before confirmation.
                            </p>
                            <div className="hq-form-footer">
                                <Button
                                    type="button"
                                    variant="outline"
                                    disabled={busy}
                                    onClick={() => void close()}
                                >
                                    Cancel
                                </Button>
                                <Button disabled={busy}>
                                    {busy ? 'Reading file…' : 'Preview import'}
                                </Button>
                            </div>
                        </form>
                    </>
                )}
                {batch && (
                    <>
                        <div className="customer-import-counts" role="status">
                            {Object.entries(batch.summary).map(
                                ([label, count]) => (
                                    <div key={label}>
                                        <span>{label}</span>
                                        <strong>{count}</strong>
                                    </div>
                                ),
                            )}
                        </div>
                        <a href={batch.report_url} className="underline">
                            Download error report
                        </a>
                        {batch.status === 'preview' ? (
                            <>
                                <details className="customer-import-mapping">
                                    <summary>Detected column mapping</summary>
                                    <ul>
                                        {batch.mapping.map((mapping, index) => (
                                            <li key={index}>
                                                {mapping.column ||
                                                    '(empty column)'}{' '}
                                                → {mapping.field}
                                            </li>
                                        ))}
                                    </ul>
                                </details>
                                <p className="hq-subtitle">
                                    Valid rows create new customers. Invalid
                                    rows are not imported. Duplicates are
                                    skipped unless you explicitly choose Update
                                    existing. Updates replace supplied nonblank
                                    fields; blank optional cells preserve
                                    existing data. Conflicting or ambiguous
                                    matches require manual review.
                                </p>
                                <div
                                    className="hq-table-wrap customer-import-preview"
                                    role="region"
                                    aria-label="Customer import preview"
                                    tabIndex={0}
                                >
                                    <table className="hq-table">
                                        <thead>
                                            <tr>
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
                                            </tr>
                                        </thead>
                                        <tbody>
                                            {batch.rows.map((row) => (
                                                <tr key={row.row}>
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
                                                            className={`hq-badge${row.status === 'invalid' ? ' hq-badge-danger' : ''}`}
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
                                                          'valid' ? (
                                                            'Create customer'
                                                        ) : (
                                                            'Skip row'
                                                        )}
                                                    </td>
                                                </tr>
                                            ))}
                                        </tbody>
                                    </table>
                                </div>
                                {updates.length > 0 && (
                                    <p className="hq-error" role="status">
                                        You selected {updates.length} existing
                                        customer(s) for update. Supplied
                                        nonblank values will replace their
                                        current values.
                                    </p>
                                )}
                                <div className="hq-form-footer">
                                    <Button
                                        type="button"
                                        variant="outline"
                                        disabled={busy}
                                        onClick={() => void close()}
                                    >
                                        Cancel import
                                    </Button>
                                    <Button
                                        disabled={busy}
                                        onClick={() => void confirm()}
                                    >
                                        {busy ? 'Importing…' : 'Confirm import'}
                                    </Button>
                                </div>
                            </>
                        ) : (
                            <>
                                <p>
                                    Your Customer Database has refreshed
                                    automatically. Imported and updated records
                                    can now be searched, viewed and edited.
                                </p>
                                <Button
                                    className="justify-self-end"
                                    onClick={() => void close()}
                                >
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
                <p className="hq-subtitle">
                    Do Not Call = false does not establish consent or permission
                    to call. IC remains encrypted and masked. Previews expire
                    after 30 minutes.
                </p>
            </DialogContent>
        </Dialog>
    );
}
