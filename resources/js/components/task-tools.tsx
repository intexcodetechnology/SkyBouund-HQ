import { Link, useForm } from '@inertiajs/react';
import { MessageCircle, Package, Save, ShieldCheck, Check } from 'lucide-react';
import { useEffect, useState, type FormEvent } from 'react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { ProductCategoryPicker } from '@/components/product-category-picker';
import { Panel, Field } from '@/components/workspace';

export type WhatsAppTemplate = {
    templates?: { id: string; title: string; body: string }[];
    body: string;
    editor_limit: number;
    editor_ids: number[];
    version: number | null;
    updated_at: string | null;
    can_edit: boolean;
    can_manage: boolean;
};

const BODY_LIMIT = 1000;

export function ProductQuickAdd({ categories }: { categories: string[] }) {
    const form = useForm({
        category: '',
        name: '',
        model_code: '',
        monthly_price: '',
        description: '',
        is_active: true,
    });
    const [resets, setResets] = useState(0);
    // The system popup reports the result, with a link to the catalog.
    function submit(e: FormEvent) {
        e.preventDefault();
        form.post('/products', {
            preserveScroll: true,
            onSuccess: () => {
                form.reset();
                setResets((n) => n + 1);
            },
        });
    }
    return (
        <Panel
            title="Add Product"
            action={<Package size={17} className="hq-brand-text" />}
            className="hq-tool-card"
        >
            <p className="hq-subtitle -mt-2 mb-5">
                Add the models agents recommend during calls. Saved to the
                organisation catalog and shown on Auto Dialing.
            </p>
            <form onSubmit={submit} className="hq-tool-body">
                <div className="hq-grid-form">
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
                            label="Description agents can read out"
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
    members,
}: {
    template: WhatsAppTemplate;
    members: { id: number; name: string }[];
}) {
    const form = useForm({
        body: template.body,
        editor_limit: template.editor_limit,
        editor_ids: template.editor_ids,
        version: template.version,
    });
    // Pick up the saved state (and new version) after each successful save.
    useEffect(() => {
        const next = {
            body: template.body,
            editor_limit: template.editor_limit,
            editor_ids: template.editor_ids,
            version: template.version,
        };
        form.setDefaults(next);
        form.setData(next);
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [template.version]);

    const limit = Number(form.data.editor_limit) || 0;
    const selected = form.data.editor_ids;
    function toggle(id: number) {
        form.setData(
            'editor_ids',
            selected.includes(id)
                ? selected.filter((x) => x !== id)
                : [...selected, id],
        );
    }
    function submit(e: FormEvent) {
        e.preventDefault();
        form.transform((data) =>
            template.can_manage
                ? data
                : { body: data.body, version: data.version },
        );
        form.put('/tasks/whatsapp-template', { preserveScroll: true });
    }
    const approved = members.filter((m) => template.editor_ids.includes(m.id));

    return (
        <Panel
            title="WhatsApp Follow-up Template"
            action={<MessageCircle size={17} className="hq-brand-text" />}
            className="hq-tool-card"
        >
            <p className="hq-subtitle -mt-2 mb-5">
                The official message agents send after a call. Managers decide
                which agents may edit it.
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
                            rows={6}
                            required
                            maxLength={BODY_LIMIT}
                            readOnly={!template.can_edit}
                            value={form.data.body}
                            onChange={(e) =>
                                form.setData('body', e.target.value)
                            }
                        />
                    </Field>
                    <div className="hq-wa-preview" aria-label="Message preview">
                        <span className="hq-wa-preview-label">Preview</span>
                        <div className="hq-wa-bubble">
                            {form.data.body || 'Your message appears here.'}
                            <small>
                                <Check size={11} />
                                <Check size={11} className="-ml-1.5" />
                            </small>
                        </div>
                        <span className="hq-wa-count">
                            {form.data.body.length} / {BODY_LIMIT}
                        </span>
                    </div>
                </div>

                <div className="hq-wa-access">
                    <div className="hq-wa-access-head">
                        <div>
                            <strong>
                                <ShieldCheck size={14} /> Editor access
                            </strong>
                            <p>
                                Managers can always edit. Approved agents can
                                change the wording only.
                            </p>
                        </div>
                        {template.can_manage ? (
                            <label className="hq-wa-limit">
                                Max editors
                                <Input
                                    type="number"
                                    min={0}
                                    max={20}
                                    value={form.data.editor_limit}
                                    onChange={(e) =>
                                        form.setData(
                                            'editor_limit',
                                            Number(e.target.value),
                                        )
                                    }
                                />
                            </label>
                        ) : (
                            <span className="hq-badge">
                                {template.editor_ids.length} /{' '}
                                {template.editor_limit} approved
                            </span>
                        )}
                    </div>
                    {template.can_manage ? (
                        <>
                            <div
                                className="hq-chip-list"
                                role="group"
                                aria-label="Approved editors"
                            >
                                {members.map((member) => {
                                    const active = selected.includes(member.id);
                                    return (
                                        <button
                                            type="button"
                                            key={member.id}
                                            className="hq-chip"
                                            aria-pressed={active}
                                            disabled={
                                                !active &&
                                                selected.length >= limit
                                            }
                                            onClick={() => toggle(member.id)}
                                        >
                                            {active && <Check size={12} />}
                                            {member.name}
                                        </button>
                                    );
                                })}
                                {members.length === 0 && (
                                    <span className="hq-muted text-xs">
                                        No active branch members.
                                    </span>
                                )}
                            </div>
                            <p
                                className={`mt-2 text-xs ${selected.length > limit ? 'hq-error' : 'hq-muted'}`}
                            >
                                {selected.length} of {limit} editor slots used
                            </p>
                            {form.errors.editor_ids && (
                                <p role="alert" className="hq-error mt-1">
                                    {form.errors.editor_ids}
                                </p>
                            )}
                            {form.errors.editor_limit && (
                                <p role="alert" className="hq-error mt-1">
                                    {form.errors.editor_limit}
                                </p>
                            )}
                        </>
                    ) : (
                        <div className="hq-chip-list">
                            {approved.map((member) => (
                                <span
                                    key={member.id}
                                    className="hq-chip"
                                    aria-pressed
                                >
                                    {member.name}
                                </span>
                            ))}
                            {approved.length === 0 && (
                                <span className="hq-muted text-xs">
                                    No agents approved yet.
                                </span>
                            )}
                        </div>
                    )}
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
                            disabled={
                                form.processing ||
                                (template.can_manage && selected.length > limit)
                            }
                        >
                            <ShieldCheck size={14} />
                            {form.processing
                                ? 'Saving…'
                                : template.can_manage
                                  ? 'Save Template & Access'
                                  : 'Save Template'}
                        </Button>
                    ) : (
                        <span className="hq-badge">View only</span>
                    )}
                </div>
            </form>
        </Panel>
    );
}
