import { Head, Link, router, useForm, usePage } from '@inertiajs/react';
import type { FormDataConvertible } from '@inertiajs/core';
import type { ReactNode } from 'react';
import { useId } from 'react';
import AppLogo from '@/components/app-logo';
import PublicNavbar from '@/components/public-navbar';
import AppearanceTabs from '@/components/appearance-tabs';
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
    const { auth, flash, theme } = usePage<{
        auth: { user: { name: string } | null; platformAdmin?: boolean };
        flash: { success?: string; notice?: string };
        theme: { scope: 'public' | 'authenticated' };
    }>().props;
    return (
        <>
            {theme.scope === 'public' && <PublicNavbar />}
            <div
                className={`billing-shell${theme.scope === 'public' ? ' public-billing-shell' : ''}`}
            >
                <Head title={title} />
                {theme.scope === 'authenticated' && (
                    <header className="billing-header">
                        <Link href="/" aria-label="SkyBound HQ home">
                            <AppLogo />
                        </Link>
                        <nav aria-label="Public and billing navigation">
                            <Link href="/pricing">Pricing</Link>
                            {auth.user ? (
                                <>
                                    <Link href="/billing">Billing</Link>
                                    <Link href="/settings/profile">
                                        My profile
                                    </Link>
                                    <Link href="/dashboard">Workspace</Link>
                                    {auth.platformAdmin && (
                                        <Link href="/platform">
                                            Administration
                                        </Link>
                                    )}
                                    <button
                                        onClick={() => router.post('/logout')}
                                    >
                                        Logout
                                    </button>
                                </>
                            ) : (
                                <Link href="/login">Login</Link>
                            )}
                        </nav>
                    </header>
                )}
                <main className="billing-main">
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
                <footer className="billing-footer">
                    <span>SkyBound HQ · Smart Calling & CRM</span>
                    <div>
                        <Link href="/legal/terms">Terms & Conditions</Link>
                        <Link href="/legal/privacy">Privacy Policy</Link>
                    </div>
                    {theme.scope === 'authenticated' && (
                        <AppearanceTabs aria-label="Billing appearance" />
                    )}
                </footer>
            </div>
        </>
    );
}
export function Panel({
    title,
    children,
    interactive = false,
}: {
    title?: string;
    children: ReactNode;
    interactive?: boolean;
}) {
    return (
        <section
            className={`billing-panel${interactive ? ' interactive-card' : ''}`}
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
