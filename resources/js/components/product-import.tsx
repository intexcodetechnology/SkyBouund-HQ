import { router } from "@inertiajs/react";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import {
    Dialog,
    DialogContent,
    DialogHeader,
    DialogTitle,
    DialogDescription,
} from "@/components/ui/dialog";
export default function ProductImport() {
    const [open, setOpen] = useState(false);
    const [busy, setBusy] = useState(false);
    const [error, setError] = useState("");
    const [preview, setPreview] = useState<{
        id: string;
        valid: number;
        invalid: number;
        duplicates: number;
        errors: { row: number; errors: string[] }[];
    } | null>(null);
    async function upload(file?: File) {
        if (!file) return;
        setBusy(true);
        setError("");
        try {
            const data = new FormData();
            data.append("file", file);
            const token = decodeURIComponent(
                document.cookie
                    .split("; ")
                    .find((c) => c.startsWith("XSRF-TOKEN="))
                    ?.slice(11) ?? "",
            );
            const response = await fetch("/products/import/preview", {
                method: "POST",
                credentials: "same-origin",
                headers: { Accept: "application/json", "X-XSRF-TOKEN": token },
                body: data,
            });
            const body = await response.json();
            if (!response.ok) throw Error(body.message ?? "Import preview failed.");
            setPreview(body);
        } catch (e) {
            setError(e instanceof Error ? e.message : "Import preview failed.");
        } finally {
            setBusy(false);
        }
    }
    return (
        <>
            <Button asChild variant="outline">
                <a href="/products/import-template">Download Template</a>
            </Button>
            <Button
                variant="outline"
                onClick={() => {
                    setPreview(null);
                    setError("");
                    setOpen(true);
                }}
            >
                Import Template
            </Button>
            <Dialog open={open} onOpenChange={setOpen}>
                <DialogContent className="max-h-[85dvh] overflow-y-auto">
                    <DialogHeader>
                        <DialogTitle>Import Product Catalogue</DialogTitle>
                        <DialogDescription>
                            Upload .xlsx or .xls, up to 2 MB and 500 rows. Duplicates are skipped.
                            Upload images separately after importing.
                        </DialogDescription>
                    </DialogHeader>
                    <input
                        type="file"
                        accept=".xlsx,.xls"
                        disabled={busy}
                        aria-label="Product workbook"
                        onChange={(e) => upload(e.target.files?.[0])}
                    />
                    {error && <p role="alert">{error}</p>}
                    {preview && (
                        <>
                            <p>
                                Valid: {preview.valid} · Invalid: {preview.invalid} · Duplicates:{" "}
                                {preview.duplicates}
                            </p>
                            {preview.errors.map((row) => (
                                <p key={row.row}>
                                    Row {row.row}: {row.errors.join(" ")}
                                </p>
                            ))}
                            <Button
                                disabled={busy || !preview.valid}
                                onClick={() => {
                                    setBusy(true);
                                    router.post(
                                        "/products/import/confirm",
                                        { id: preview.id },
                                        {
                                            onSuccess: () => setOpen(false),
                                            onError: (errors) =>
                                                setError(
                                                    Object.values(errors)[0] ?? "Import failed.",
                                                ),
                                            onFinish: () => setBusy(false),
                                        },
                                    );
                                }}
                            >
                                Confirm Import
                            </Button>
                        </>
                    )}
                </DialogContent>
            </Dialog>
        </>
    );
}
