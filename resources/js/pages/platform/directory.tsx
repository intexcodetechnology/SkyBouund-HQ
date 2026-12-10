import { Head, Link, router } from '@inertiajs/react';
import { useState } from 'react';
import { Editor, Panel } from '@/components/billing-ui';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import '../../../css/platform.css';

type Row = {
    id: number;
    name: string;
    email: string;
    account_status: string;
    platform_role: string | null;
    company_name: string | null;
    organisation_id: string | null;
    workspace_status: string | null;
};
export default function Directory({
    section,
    rows,
    page,
    hasMore,
    search,
}: {
    section: string;
    rows: Row[];
    page: number;
    hasMore: boolean;
    search: string;
}) {
    const [query, setQuery] = useState(search);
    const path =
        section === 'Subscribers' ? '/platform/subscribers' : '/platform/users';
    return (
        <div className="platform-portal">
            <Head title={section} />
            <div className="platform-heading">
                <h1>
                    {section === 'Users'
                        ? 'User Management'
                        : 'Subscriber Management'}
                </h1>
                <p>
                    Platform administration changes account availability; it
                    does not bypass verification, paid subscription, or tenant
                    membership checks.
                </p>
            </div>
            <form
                className="platform-search"
                onSubmit={(e) => {
                    e.preventDefault();
                    router.get(path, { search: query });
                }}
            >
                <label className="sr-only" htmlFor="directory-search">
                    Search by name, email or company
                </label>
                <Input
                    id="directory-search"
                    value={query}
                    onChange={(e) => setQuery(e.target.value)}
                    placeholder="Search by name, email or company"
                />
                <Button>Search</Button>
            </form>
            {rows.length === 0 && (
                <Panel>
                    <p>No matching accounts.</p>
                </Panel>
            )}
            {rows.map((user) => (
                <Panel key={user.id} title={user.name}>
                    <p>
                        {user.email} ·{' '}
                        {user.account_status.replaceAll('_', ' ')}
                    </p>
                    <p>
                        {user.platform_role === 'super_admin'
                            ? 'Super Admin (Platform Owner)'
                            : user.organisation_id
                              ? 'Subscriber — Organization Administrator'
                              : user.company_name
                                ? 'Pending subscriber'
                                : 'Organization / workspace account'}
                    </p>
                    {user.company_name && (
                        <p>
                            {user.company_name} ·{' '}
                            {user.workspace_status ||
                                'awaiting paid activation'}
                        </p>
                    )}
                    {!user.platform_role && (
                        <details>
                            <summary>Manage account status</summary>
                            <Editor
                                action={`/platform/users/${user.id}/status`}
                                initial={{
                                    status:
                                        user.account_status === 'suspended'
                                            ? 'active'
                                            : 'suspended',
                                    reason: '',
                                }}
                                fields={[
                                    {
                                        name: 'status',
                                        label: 'Account availability',
                                        type: 'select',
                                        options: [
                                            {
                                                value: 'active',
                                                label: 'Reactivate (verification still required)',
                                            },
                                            {
                                                value: 'suspended',
                                                label: 'Suspend',
                                            },
                                        ],
                                    },
                                    {
                                        name: 'reason',
                                        label: 'Administrative reason',
                                        type: 'textarea',
                                        required: true,
                                    },
                                ]}
                                submit="Update account"
                            />
                        </details>
                    )}
                </Panel>
            ))}
            <nav className="billing-actions" aria-label="Directory pagination">
                {page > 1 && (
                    <Link
                        href={`${path}?page=${page - 1}&search=${encodeURIComponent(search)}`}
                    >
                        Previous page
                    </Link>
                )}
                <span>Page {page}</span>
                {hasMore && (
                    <Link
                        href={`${path}?page=${page + 1}&search=${encodeURIComponent(search)}`}
                    >
                        Next page
                    </Link>
                )}
            </nav>
        </div>
    );
}
