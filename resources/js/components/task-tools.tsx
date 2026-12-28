import { Link, useForm } from '@inertiajs/react';
import {
    Check,
    ImageIcon,
    ImagePlus,
    MessageCircle,
    Package,
    Save,
    X,
} from 'lucide-react';
import { useEffect, useState, type FormEvent } from 'react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { ProductCategoryPicker } from '@/components/product-category-picker';
import ProductImport from '@/components/product-import';
import { Panel, Field } from '@/components/workspace';

export type WhatsAppTemplate = {
    templates?: { id: string; title: string; body: string }[];
    body: string;
    version: number | null;
    updated_at: string | null;
    can_edit: boolean;
};

const BODY_LIMIT = 1000;
const PRODUCT_LINES =
    '📌 *{{ product_name }}*\n💰 Price: {{ product_price }}\n✨ {{ product_details }}';

/** A local preview URL for a chosen file, released when the file changes. */
export function useObjectUrl(file: File | null) {
    const [url, setUrl] = useState<string | null>(null);
    useEffect(() => {
        if (!file) {
            setUrl(null);
            return;
        }
        const next = URL.createObjectURL(file);
        setUrl(next);
        return () => URL.revokeObjectURL(next);
    }, [file]);
    return url;
}

export function ProductPicturePicker({
    id,
    file,
    currentUrl,
    onChange,
    error,
}: {
    id: string;
    file: File | null;
    currentUrl?: string | null;
    onChange: (file: File | null) => void;
    error?: string;
}) {
    const preview = useObjectUrl(file) ?? currentUrl ?? null;
    return (
        <div className="hq-picture-picker" data-has-image={Boolean(preview)}>
            <label htmlFor={id} className="hq-picture-drop">
                {preview ? (
                    <img src={preview} alt="Selected product picture" />
                ) : (
                    <span>
                        <ImagePlus size={22} aria-hidden="true" />
                        <strong>Add product picture</strong>
                        <small>JPG, PNG or WebP, up to 5 MB</small>
                    </span>
                )}
            </label>
            <input
                id={id}
                className="sr-only"
                type="file"
                accept="image/jpeg,image/png,image/webp"
                onChange={(e) => {
                    onChange(e.target.files?.[0] ?? null);
                    e.target.value = '';
                }}
            />
            {file && (
                <button
                    type="button"
                    className="hq-picture-clear"
                    onClick={() => onChange(null)}
                >
                    <X size={12} /> Remove picture
                </button>
            )}
            {error && (
                <p role="alert" className="hq-error mt-1">
                    {error}
                </p>
            )}
        </div>
    );
}

export function ProductQuickAdd({ categories }: { categories: string[] }) {
    const form = useForm<{
        category: string;
        name: string;
        model_code: string;
        monthly_price: string;
        description: string;
        is_active: boolean;
        image: File | null;
    }>({
        category: '',
        name: '',
        model_code: '',
        monthly_price: '',
        description: '',
        is_active: true,
        image: null,
    });
    const [resets, setResets] = useState(0);
    // The system popup reports the result, with a link to the catalog.
    function submit(e: FormEvent) {
        e.preventDefault();
        form.post('/products', {
            forceFormData: true,
            preserveScroll: true,
            onSuccess: () => {
                form.reset();
                setResets((n) => n + 1);
            },
        });
    }
    return (
        <Panel
            title="Product Catalogue"
            action={<Package size={17} className="hq-brand-text" />}
            className="hq-tool-card"
        >
            <p className="hq-subtitle -mt-2 mb-4">
                Fill in the product details and picture. Saved products appear
                in the Product Catalog and on Auto Dialing, where the picture is
                attached and the details fill the WhatsApp template.
            </p>
            <div className="hq-bulk-import">
                <div>
                    <strong>Many products?</strong>
                    <span>
                        Download the template, fill one row per product and
                        paste each picture on its row, then import it.
                    </span>
                </div>
                <div className="flex flex-wrap gap-2">
                    <ProductImport />
                </div>
            </div>
            <form onSubmit={submit} className="hq-tool-body">
                <div className="hq-grid-form">
                    <div className="hq-span-2">
                        <Field name="qa_image" label="Product picture">
                            <ProductPicturePicker
                                key={resets}
                                id="qa_image"
                                file={form.data.image}
                                onChange={(file) => form.setData('image', file)}
                                error={form.errors.image}
                            />
                        </Field>
                    </div>
                    <Field
                        name="qa_category"
                        label="Product category"
                        error={form.errors.category}
                        required
                    >
                        <ProductCategoryPicker
                            key={resets}
                            id="qa_category"
                            categories={categories}
                            value={form.data.category}
                            onChange={(value) =>
                                form.setData('category', value)
                            }
                        />
                    </Field>
                    <Field
                        name="qa_name"
                        label="Model name"
                        error={form.errors.name}
                        required
                    >
                        <Input
                            id="qa_name"
                            required
                            placeholder="e.g. Model X"
                            value={form.data.name}
                            onChange={(e) =>
                                form.setData('name', e.target.value)
                            }
                        />
                    </Field>
                    <Field
                        name="qa_model_code"
                        label="Model code"
                        error={form.errors.model_code}
                        required
                    >
                        <Input
                            id="qa_model_code"
                            required
                            placeholder="e.g. WF-200"
                            value={form.data.model_code}
                            onChange={(e) =>
                                form.setData('model_code', e.target.value)
                            }
                        />
                    </Field>
                    <Field
                        name="qa_monthly_price"
                        label="Price / month (MYR)"
                        error={form.errors.monthly_price}
                        required
                    >
                        <Input
                            id="qa_monthly_price"
                            type="number"
                            min={0}
                            step="0.01"
                            required
                            placeholder="99.00"
                            value={form.data.monthly_price}
                            onChange={(e) =>
                                form.setData('monthly_price', e.target.value)
                            }
                        />
                    </Field>
                    <div className="hq-span-2">
                        <Field
                            name="qa_description"
                            label="Details sent to the customer"
                            error={form.errors.description}
                        >
                            <Textarea
                                id="qa_description"
                                placeholder="Key features, warranty, installation notes…"
                                value={form.data.description}
                                onChange={(e) =>
                                    form.setData('description', e.target.value)
                                }
                            />
                        </Field>
                    </div>
                </div>
                <div className="hq-tool-footer">
                    <Button asChild variant="outline" size="sm">
                        <Link href="/products">Open Catalog</Link>
                    </Button>
                    <Button
                        className="hq-gold-button"
                        disabled={form.processing}
                    >
                        <Save size={14} />
                        {form.processing ? 'Saving…' : 'Save Product'}
                    </Button>
                </div>
            </form>
        </Panel>
    );
}

export function WhatsAppTemplateCard({
    template,
}: {
    template: WhatsAppTemplate;
}) {
    const form = useForm({ body: template.body, version: template.version });
    // Pick up the saved state (and new version) after each successful save.
    useEffect(() => {
        const next = { body: template.body, version: template.version };
        form.setDefaults(next);
        form.setData(next);
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [template.version]);

    const withProductLines =
        `${form.data.body.trimEnd()}\n\n${PRODUCT_LINES}`.trimStart();

    function submit(e: FormEvent) {
        e.preventDefault();
        form.put('/tasks/whatsapp-template', { preserveScroll: true });
    }

    return (
        <Panel
            title="WhatsApp Follow-up Template"
            action={<MessageCircle size={17} className="hq-brand-text" />}
            className="hq-tool-card"
        >
            <p className="hq-subtitle -mt-2 mb-5">
                The message agents send after a call. Every agent can edit it.
                Customers receive exactly what you write here, together with the
                picture of the chosen product.
            </p>
            <form onSubmit={submit} className="hq-tool-body">
                <div className="hq-wa-layout">
                    <Field
                        name="wa_body"
                        label="Message template"
                        error={form.errors.body}
                        required
                    >
                        <Textarea
                            id="wa_body"
                            rows={8}
                            required
                            maxLength={BODY_LIMIT}
                            readOnly={!template.can_edit}
                            value={form.data.body}
                            onChange={(e) =>
                                form.setData('body', e.target.value)
                            }
                        />
                        <p className="hq-muted mt-2 text-xs">
                            You can use {'{{ customer_name }}'},{' '}
                            {'{{ product_name }}'}, {'{{ product_price }}'},{' '}
                            {'{{ product_details }}'} and {'{{ agent_name }}'}.
                            They are filled in on Auto Dialing.
                        </p>
                        {template.can_edit &&
                            !form.data.body.includes('product_price') && (
                                <Button
                                    type="button"
                                    variant="outline"
                                    size="sm"
                                    className="mt-3"
                                    disabled={
                                        withProductLines.length > BODY_LIMIT
                                    }
                                    onClick={() =>
                                        form.setData('body', withProductLines)
                                    }
                                >
                                    <Package size={14} aria-hidden="true" />
                                    Insert product name, price and details
                                </Button>
                            )}
                    </Field>
                    <div className="hq-wa-preview" aria-label="Message preview">
                        <span className="hq-wa-preview-label">Preview</span>
                        {form.data.body.trim() ? (
                            <div className="hq-wa-bubble hq-wa-bubble-media">
                                <span className="hq-wa-media" aria-hidden="true">
                                    <ImageIcon size={22} />
                                    Product picture
                                </span>
                                {form.data.body}
                                <small>
                                    <Check size={11} />
                                    <Check size={11} className="-ml-1.5" />
                                </small>
                            </div>
                        ) : (
                            <p className="hq-wa-empty">
                                Write a message template to see the preview.
                            </p>
                        )}
                        <span className="hq-wa-count">
                            {form.data.body.length} / {BODY_LIMIT}
                        </span>
                    </div>
                </div>

                {form.errors.version && (
                    <p role="alert" className="hq-error mt-3">
                        {form.errors.version}
                    </p>
                )}
                <div className="hq-tool-footer">
                    <span className="hq-muted text-xs">
                        {template.updated_at
                            ? `Last saved ${new Date(template.updated_at).toLocaleString()}`
                            : 'Not saved yet. Default wording shown.'}
                    </span>
                    {template.can_edit ? (
                        <Button
                            className="hq-gold-button"
                            disabled={form.processing || !form.isDirty}
                        >
                            <Save size={14} />
                            {form.processing ? 'Saving…' : 'Save Template'}
                        </Button>
                    ) : (
                        <span className="hq-badge">View only</span>
                    )}
                </div>
            </form>
        </Panel>
    );
}
