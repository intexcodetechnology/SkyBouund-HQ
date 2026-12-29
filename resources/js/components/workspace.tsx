import { ChevronLeft, ChevronRight } from 'lucide-react';
import { Link, usePage } from '@inertiajs/react';
import { cloneElement, isValidElement, type ReactNode } from 'react';
import { Button } from '@/components/ui/button';
import { Label } from '@/components/ui/label';

export type Workspace = {
    organisation: string;
    branch: string;
    branch_id: string;
    roles: string[];
    permissions: string[];
    branches: {
        branch_id: string;
        branch_name: string;
        organisation_name: string;
    }[];
};
export type PageLink = { url: string | null; label: string; active: boolean };
export type Paginated<T> = {
    data: T[];
    links: PageLink[];
    total: number;
    from: number | null;
    to: number | null;
};
export function useWorkspace() {
    return usePage<{
        workspace?: Workspace;
        flash?: { success?: string; notice?: string };
    }>().props;
}
export function can(permission: string, workspace?: Workspace) {
    return workspace?.permissions.includes(permission) ?? false;
}
export function Panel({
    title,
    children,
    action,
    className = '',
    animated = true,
}: {
    title?: string;
    children: ReactNode;
    action?: ReactNode;
    className?: string;
    animated?: boolean;
}) {
    return (
        <section
            className={`hq-panel ${animated ? 'animated-card' : ''} ${className}`}
            data-card-animation={animated ? undefined : 'none'}
        >
            {title && (
                <div className="hq-panel-heading">
                    <h2>{title}</h2>
                    {action}
                </div>
            )}
            {children}
        </section>
    );
}
export function PageIntro({
    description,
    action,
}: {
    description: string;
    action?: ReactNode;
}) {
    return (
        <div className="hq-page-intro">
            <div>
                <p>{description}</p>
            </div>
            {action}
        </div>
    );
}
export function Field({
    name,
    label,
    error,
    children,
    required = false,
}: {
    name: string;
    label: string;
    error?: string;
    children: ReactNode;
    required?: boolean;
}) {
    return (
        <div className="hq-field">
            <Label htmlFor={name}>
                {label}
                {required && (
                    <>
                        <span className="text-destructive" aria-hidden="true">
                            {' '}
                            *
                        </span>
                        <span className="sr-only"> (required)</span>
                    </>
                )}
            </Label>
            {isValidElement<{
                'aria-invalid'?: boolean;
                'aria-describedby'?: string;
            }>(children)
                ? cloneElement(children, {
                      'aria-invalid': !!error,
                      'aria-describedby': error ? `${name}-error` : undefined,
                  })
                : children}
            {error && (
                <p
                    id={`${name}-error`}
                    role="alert"
                    className="hq-error whitespace-pre-line"
                >
                    {error}
                </p>
            )}
        </div>
    );
}
function PageLabel({
    first,
    last,
    label,
}: {
    first: boolean;
    last: boolean;
    label: string;
}) {
    if (first)
        return (
            <>
                <ChevronLeft aria-hidden="true" /> Previous
            </>
        );
    if (last)
        return (
            <>
                Next <ChevronRight aria-hidden="true" />
            </>
        );
    return <>{label}</>;
}
export function Pagination({ page }: { page: Paginated<unknown> }) {
    return (
        <div className="hq-pagination">
            <span>
                {page.total === 0
                    ? 'No records'
                    : `${page.from}–${page.to} of ${page.total}`}
            </span>
            <nav aria-label="Pagination">
                {page.links.map((link, i) => (
                    <Button
                        key={i}
                        size="sm"
                        variant={link.active ? 'default' : 'outline'}
                        disabled={!link.url}
                        asChild={!!link.url}
                    >
                        {link.url ? (
                            <Link href={link.url} preserveScroll>
                                <PageLabel
                                    first={i === 0}
                                    last={i === page.links.length - 1}
                                    label={link.label}
                                />
                            </Link>
                        ) : (
                            <>
                                <PageLabel
                                    first={i === 0}
                                    last={i === page.links.length - 1}
                                    label={link.label}
                                />
                            </>
                        )}
                    </Button>
                ))}
            </nav>
        </div>
    );
}
export function Empty({ children }: { children: ReactNode }) {
    return <div className="hq-empty">{children}</div>;
}
