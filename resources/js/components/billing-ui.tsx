import { Head, Link, useForm, usePage } from '@inertiajs/react';
import type { FormDataConvertible } from '@inertiajs/core';
import type { ReactNode } from 'react';
import { useId } from 'react';
import PublicNavbar from '@/components/public-navbar';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import '../../css/billing.css';

export type Flat = Record<string, string | number | boolean | null>;
export type Field = {
    name: string;
    label: string;
    type?:
        | 'text'
        | 'email'
        | 'password'
        | 'number'
        | 'textarea'
        | 'checkbox'
        | 'select';
    required?: boolean;
    options?: { value: string; label: string }[];
    min?: number;
    max?: number;
};
export const money = (amount: number) =>
    new Intl.NumberFormat('en-MY', {
        style: 'currency',
        currency: 'MYR',
    }).format(amount / 100);
export const date = (value?: string | null) =>
    value ? new Date(value).toLocaleDateString('en-MY') : '—';
export function BillingLayout({
    title,
    children,
}: {
    title: string;
    children: ReactNode;
}) {
    const { flash, theme } = usePage<{
        flash: { success?: string; notice?: string };
        theme: { scope: 'public' | 'authenticated' };
    }>().props;
    if (theme.scope === 'authenticated') {
        return (
            <>
                <Head title={title} />
                <div className="account-billing">
                    <h2 className="account-billing-title">{title}</h2>
                    {children}
                </div>
            </>
        );
    }
    return (
        <>
            {theme.scope === 'public' && <PublicNavbar />}
            <div
                className={`billing-shell${theme.scope === 'public' ? ' public-billing-shell' : ''}`}
            >
                <Head title={title} />
                <main className="billing-main page-container">
                    {flash?.success && (
                        <p role="status" className="billing-notice">
                            {flash.success}
                        </p>
                    )}
                    {flash?.notice && (
                        <p role="status" className="billing-notice">
                            {flash.notice}
                        </p>
                    )}
                    <h1>{title}</h1>
                    {children}
                </main>
                <footer className="billing-footer page-container">
                    <span>SkyBound HQ · Smart Calling & CRM</span>
                    <div>
                        <Link href="/legal/terms">Terms & Conditions</Link>
                        <Link href="/legal/privacy">Privacy Policy</Link>
                    </div>
                </footer>
            </div>
        </>
    );
}
export function Panel({
    title,
    children,
    interactive = false,
    animated,
}: {
    title?: string;
    children: ReactNode;
    interactive?: boolean;
    animated?: boolean;
}) {
    const { theme } = usePage<{
        theme: { scope: 'public' | 'authenticated' };
    }>().props;
    const animate =
        animated ?? (interactive || theme.scope === 'authenticated');
    return (
        <section
            className={`billing-panel${animate ? ' animated-card' : ''}${interactive ? ' interactive-card' : ''}`}
            data-card-animation={animated === false ? 'none' : undefined}
        >
            {title && <h2>{title}</h2>}
            {children}
        </section>
    );
}
export function Editor({
    action,
    initial,
    fields,
    submit = 'Save',
    prepare,
    disabled = false,
}: {
    action: string;
    initial: Flat;
    fields: Field[];
    submit?: string;
    prepare?: (data: Flat) => Record<string, FormDataConvertible>;
    disabled?: boolean;
}) {
    const form = useForm(initial);
    const id = useId();
    return (
        <form
            className="billing-form"
            onSubmit={(event) => {
                event.preventDefault();
                form.transform((data) => (prepare ? prepare(data) : data));
                form.post(action, { preserveScroll: true });
            }}
        >
            {fields.map((field) => (
                <div
                    key={field.name}
                    className={
                        field.type === 'checkbox'
                            ? 'billing-checkbox'
                            : 'billing-field'
                    }
                >
                    {field.type === 'checkbox' ? (
                        <>
                            <input
                                id={id + field.name}
                                type="checkbox"
                                checked={Boolean(form.data[field.name])}
                                onChange={(e) =>
                                    form.setData(field.name, e.target.checked)
                                }
                            />
                            <label htmlFor={id + field.name}>
                                {field.label}
                            </label>
                        </>
                    ) : (
                        <>
                            <label htmlFor={id + field.name}>
                                {field.label}
                            </label>
                            {field.type === 'textarea' ? (
                                <textarea
                                    id={id + field.name}
                                    required={field.required}
                                    value={String(form.data[field.name] ?? '')}
                                    onChange={(e) =>
                                        form.setData(field.name, e.target.value)
                                    }
                                />
                            ) : field.type === 'select' ? (
                                <select
                                    id={id + field.name}
                                    required={field.required}
                                    value={String(form.data[field.name] ?? '')}
                                    onChange={(e) =>
                                        form.setData(field.name, e.target.value)
                                    }
                                >
                                    {field.options?.map((option) => (
                                        <option
                                            key={option.value}
                                            value={option.value}
                                        >
                                            {option.label}
                                        </option>
                                    ))}
                                </select>
                            ) : (
                                <Input
                                    id={id + field.name}
                                    required={field.required}
                                    type={field.type || 'text'}
                                    min={field.min}
                                    max={field.max}
                                    value={String(form.data[field.name] ?? '')}
                                    onChange={(e) =>
                                        form.setData(
                                            field.name,
                                            field.type === 'number'
                                                ? e.target.value === ''
                                                    ? null
                                                    : Number(e.target.value)
                                                : e.target.value,
                                        )
                                    }
                                    autoComplete={
                                        field.type === 'password'
                                            ? 'new-password'
                                            : undefined
                                    }
                                />
                            )}
                        </>
                    )}
                    {form.errors[field.name] && (
                        <p className="text-destructive" role="alert">
                            {form.errors[field.name]}
                        </p>
                    )}
                </div>
            ))}
            {Object.entries(form.errors)
                .filter(([key]) => !fields.some((f) => f.name === key))
                .map(([key, error]) => (
                    <p key={key} role="alert" className="text-destructive">
                        {error}
                    </p>
                ))}
            <Button disabled={form.processing || disabled}>
                {form.processing ? 'Saving…' : submit}
            </Button>
        </form>
    );
}
