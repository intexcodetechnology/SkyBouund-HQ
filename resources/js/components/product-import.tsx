import { router } from '@inertiajs/react';
import {
    Download,
    FileSpreadsheet,
    ImageIcon,
    Upload,
    FileCheck,
    RefreshCw,
} from 'lucide-react';
import { useState } from 'react';
import { Button } from '@/components/ui/button';
import {
    Dialog,
    DialogContent,
    DialogHeader,
    DialogTitle,
    DialogDescription,
} from '@/components/ui/dialog';

/** PHP accepts 20 files per request by default: the workbook plus 19 pictures. */
const MAX_PICTURES = 19;

type Preview = {
    id: string;
    valid: number;
    invalid: number;
    duplicates: number;
    with_images: number;
    rows: {
        model_code: string;
        name: string;
        category: string;
        price: string;
        has_image: boolean;
    }[];
    errors: { row: number; errors: string[] }[];
};

function xsrf() {
    return decodeURIComponent(
        document.cookie
            .split('; ')
            .find((c) => c.startsWith('XSRF-TOKEN='))
            ?.slice(11) ?? '',
    );
}

export default function ProductImport() {
    const [open, setOpen] = useState(false);
    const [busy, setBusy] = useState(false);
    const [error, setError] = useState('');
    const [workbook, setWorkbook] = useState<File | null>(null);
    const [pictures, setPictures] = useState<File[]>([]);
    const [preview, setPreview] = useState<Preview | null>(null);

    function reset() {
        setWorkbook(null);
        setPictures([]);
        setPreview(null);
        setError('');
    }

    async function check() {
        if (!workbook) return;
        setBusy(true);
        setError('');
        setPreview(null);
        try {
            const data = new FormData();
            data.append('file', workbook);
            pictures.forEach((p) => data.append('images[]', p));
            const response = await fetch('/products/import/preview', {
                method: 'POST',
                credentials: 'same-origin',
                headers: { Accept: 'application/json', 'X-XSRF-TOKEN': xsrf() },
                body: data,
            });
            const body = await response.json().catch(() => ({}));
            if (!response.ok) {
                const first = body.errors
                    ? (Object.values(body.errors)[0] as string[])[0]
                    : null;
                throw Error(first ?? body.message ?? 'Import preview failed.');
            }
            setPreview(body);
        } catch (e) {
            setError(e instanceof Error ? e.message : 'Import preview failed.');
        } finally {
            setBusy(false);
        }
    }

    function confirm() {
        if (!preview) return;
        setBusy(true);
        router.post(
            '/products/import/confirm',
            { id: preview.id },
            {
                preserveScroll: true,
                onSuccess: () => {
                    setOpen(false);
                    reset();
                },
                onError: (errors) =>
                    setError(Object.values(errors)[0] ?? 'Import failed.'),
                onFinish: () => setBusy(false),
            },
        );
    }

    return (
        <>
            <Button asChild size="sm" className="hq-template-download">
                <a href="/products/import-template">
                    <Download size={14} /> Download Template
                </a>
            </Button>
            <Button
                size="sm"
                className="hq-template-import"
                onClick={() => {
                    reset();
                    setOpen(true);
                }}
            >
                <Upload size={14} /> Import Template
            </Button>
            <Dialog open={open} onOpenChange={(next) => !busy && setOpen(next)}>
                <DialogContent className="max-h-[85dvh] overflow-y-auto sm:max-w-2xl">
                    <DialogHeader>
                        <DialogTitle>Import Product Catalogue</DialogTitle>
                        <DialogDescription>
                            One row per product, up to 500 rows. Products whose
                            code already exists are skipped.
                        </DialogDescription>
                    </DialogHeader>

                    <ol className="hq-import-steps">
                        <li>
                            Fill in the downloaded template: code, name,
                            category, details and price.
                        </li>
                        <li>
                            Add each product's picture in one of two ways:
                            <ul>
                                <li>
                                    <strong>In Excel:</strong> Insert →
                                    Pictures, and place the picture on that
                                    product's row (over or in a cell).
                                </li>
                                <li>
                                    <strong>As files:</strong> select the
                                    picture files below, named after the product
                                    code (e.g. <code>WF-200.jpg</code>) or the
                                    name in "Product image reference".
                                </li>
                            </ul>
                        </li>
                    </ol>

                    <label className="hq-import-file">
                        <FileSpreadsheet size={18} aria-hidden="true" />
                        <span>
                            <strong>
                                {workbook?.name ?? 'Choose the filled template'}
                            </strong>
                            <small>.xlsx or .xls, up to 20 MB</small>
                        </span>
                        <input
                            type="file"
                            className="sr-only"
                            accept=".xlsx,.xls"
                            disabled={busy}
                            aria-label="Product workbook"
                            onChange={(e) => {
                                setWorkbook(e.target.files?.[0] ?? null);
                                setPreview(null);
                                e.target.value = '';
                            }}
                        />
                    </label>
                    <label className="hq-import-file">
                        <ImageIcon size={18} aria-hidden="true" />
                        <span>
                            <strong>
                                {pictures.length
                                    ? `${pictures.length} picture file${pictures.length === 1 ? '' : 's'} selected`
                                    : 'Product pictures (optional)'}
                            </strong>
                            <small>
                                JPG, PNG or WebP, up to {MAX_PICTURES} files of
                                5 MB. Not needed if pictures are in the Excel.
                            </small>
                        </span>
                        <input
                            type="file"
                            className="sr-only"
                            multiple
                            accept="image/jpeg,image/png,image/webp"
                            disabled={busy}
                            aria-label="Product pictures"
                            onChange={(e) => {
                                const files = [...(e.target.files ?? [])];
                                setError(
                                    files.length > MAX_PICTURES
                                        ? `Select at most ${MAX_PICTURES} picture files, or put the pictures inside the Excel file.`
                                        : '',
                                );
                                setPictures(files.slice(0, MAX_PICTURES));
                                setPreview(null);
                                e.target.value = '';
                            }}
                        />
                    </label>

                    {error && (
                        <p role="alert" className="hq-error">
                            {error}
                        </p>
                    )}

                    {!preview && (
                        <Button disabled={busy || !workbook} onClick={check}>
                            <FileCheck aria-hidden="true" />
                            {busy ? 'Checking…' : 'Check File'}
                        </Button>
                    )}

                    {preview && (
                        <>
                            <p className="text-sm">
                                <strong>{preview.valid}</strong> ready (
                                {preview.with_images} with pictures) ·{' '}
                                {preview.invalid} invalid · {preview.duplicates}{' '}
                                duplicates skipped
                            </p>
                            {preview.rows.length > 0 && (
                                <div className="hq-table-wrap hq-import-table">
                                    <table className="hq-table">
                                        <thead>
                                            <tr>
                                                <th>Code</th>
                                                <th>Product</th>
                                                <th>Category</th>
                                                <th>Price</th>
                                                <th>Picture</th>
                                            </tr>
                                        </thead>
                                        <tbody>
                                            {preview.rows.map((row) => (
                                                <tr key={row.model_code}>
                                                    <td>{row.model_code}</td>
                                                    <td>{row.name}</td>
                                                    <td>{row.category}</td>
                                                    <td>RM {row.price}</td>
                                                    <td>
                                                        {row.has_image
                                                            ? '✓ Attached'
                                                            : '— None'}
                                                    </td>
                                                </tr>
                                            ))}
                                        </tbody>
                                    </table>
                                </div>
                            )}
                            {preview.errors.map((row) => (
                                <p key={row.row} className="hq-error text-xs">
                                    Row {row.row}: {row.errors.join(' ')}
                                </p>
                            ))}
                            <div className="flex flex-wrap justify-end gap-2">
                                <Button
                                    variant="outline"
                                    disabled={busy}
                                    onClick={() => setPreview(null)}
                                >
                                    <RefreshCw aria-hidden="true" />
                                    Change Files
                                </Button>
                                <Button
                                    disabled={busy || !preview.valid}
                                    onClick={confirm}
                                >
                                    <Upload aria-hidden="true" />
                                    {busy
                                        ? 'Importing…'
                                        : `Import ${preview.valid} Product${preview.valid === 1 ? '' : 's'}`}
                                </Button>
                            </div>
                        </>
                    )}
                </DialogContent>
            </Dialog>
        </>
    );
}
