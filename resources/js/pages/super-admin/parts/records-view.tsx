import { useState } from 'react';
import { ArrowUpRight, Download, Eye, Trash2 } from 'lucide-react';
import { money } from '@/components/billing-ui';
import {
    ConfirmedEditor,
    EmptyState,
    FiltersToolbar,
    MetricCards,
    Pagination,
    RecordDialog,
    SortHeading,
    StatusBadge,
    statusOptions,
    timestamp,
    type Filters,
} from '@/components/platform-ui';
import { DeleteOrganizationDialog } from '@/components/platform-user-dialogs';
import { Panel } from '@/components/workspace';
import { DirectoryFilters } from '../users';

export type ManagementRow = {
    id: string;
    name?: string;
    subscriber?: string | null;
    email?: string;
    organization?: string;
    status: string;
    subscription_status?: string | null;
    created_at: string;
    plan?: string;
    cycle?: string;
    period_start?: string;
    period_end?: string;
    payment_mode?: string;
    entitlement_source?: string;
    cancel_at_period_end?: boolean;
    paid?: number | boolean;
    amount?: number;
    provider?: string;
    payment_method?: string | null;
    bank_name?: string | null;
    simulation_scenario?: string | null;
    verified_reference?: string;
    submitted_reference?: string;
    verified_at?: string;
    review_note?: string;
    subscription_id?: string;
    invoice_id?: string;
    invoice_number?: string;
    number?: string;
    issued_at?: string;
};
export type RecordsProps = {
    section: string;
    rows: ManagementRow[];
    stats: Record<string, number>;
    filters: Filters;
    page: number;
    total: number;
    hasMore: boolean;
};
function mode(row: ManagementRow) {
    return row.provider === 'dummy' || row.payment_mode === 'dummy'
        ? 'Dummy / Test'
        : row.entitlement_source === 'internal_test'
          ? 'Internal test'
          : 'Live / historical';
}
const organizationSorts: Record<string, string> = {
    'created_at:desc': 'Newest created',
    'created_at:asc': 'Oldest created',
    'name:asc': 'Name A–Z',
    'name:desc': 'Name Z–A',
    'status:asc': 'Status A–Z',
    'status:desc': 'Status Z–A',
};
export default function RecordsView(props: RecordsProps) {
    const [selected, setSelected] = useState<string | null>(null);
    const [deleting, setDeleting] = useState<ManagementRow | null>(null);
    const record = props.rows.find((row) => row.id === selected);
    const { section, filters } = props;
    const organization = section === 'Organizations';
    const subscriptions = section === 'Subscriptions';
    const invoices = section === 'Invoices';
    const payments = section === 'Payments';
    const statuses = organization
        ? ['ready', 'pending', 'provisioning', 'suspended']
        : subscriptions
          ? [
                'active',
                'expired',
                'pending_payment',
                'pending_registration',
                'pending_verification',
                'suspended',
                'cancelled',
            ]
          : ['pending', 'paid', 'failed', 'cancelled', 'refunded'];
    const records = (
        <>
            <div className="platform-table-wrap">
                {props.rows.length ? (
                    <table className="platform-table">
                        <caption className="sr-only">
                            {section} management records
                        </caption>
                        <thead>
                            <tr>
                                <th>
                                    {organization ? (
                                        <SortHeading
                                            label="Organization"
                                            field="name"
                                            filters={filters}
                                        />
                                    ) : invoices ? (
                                        'Invoice number'
                                    ) : subscriptions ? (
                                        'Subscriber'
                                    ) : (
                                        'Transaction reference'
                                    )}
                                </th>
                                <th>
                                    {organization
                                        ? 'Assigned subscriber'
                                        : 'Organization'}
                                </th>
                                <th>
                                    {organization ? (
                                        'Subscription'
                                    ) : subscriptions ? (
                                        'Plan / interval'
                                    ) : (
                                        <SortHeading
                                            label="Amount · MYR"
                                            field="amount"
                                            filters={filters}
                                        />
                                    )}
                                </th>
                                <th>
                                    <SortHeading
                                        label="Status"
                                        field="status"
                                        filters={filters}
                                    />
                                </th>
                                <th>
                                    {organization ? (
                                        'Created'
                                    ) : subscriptions ? (
                                        'Paid period'
                                    ) : invoices ? (
                                        <SortHeading
                                            label="Issue date"
                                            field="issued_at"
                                            filters={filters}
                                        />
                                    ) : (
                                        'Transaction date'
                                    )}
                                </th>
                                {!organization && (
                                    <th>
                                        {subscriptions
                                            ? 'Payment mode'
                                            : 'Method / mode'}
                                    </th>
                                )}
                                <th>Actions</th>
                            </tr>
                        </thead>
                        <tbody>
                            {props.rows.map((row) => (
                                <tr key={row.id}>
                                    <td>
                                        {organization ? (
                                            <>
                                                <strong>{row.name}</strong>
                                                <small>{row.id}</small>
                                            </>
                                        ) : invoices ? (
                                            <>
                                                <strong>{row.number}</strong>
                                                <small>{row.plan}</small>
                                            </>
                                        ) : subscriptions ? (
                                            <>
                                                <strong>
                                                    {row.subscriber ??
                                                        'Awaiting registration'}
                                                </strong>
                                                <small>{row.email}</small>
                                            </>
                                        ) : (
                                            <>
                                                <strong className="platform-record-id">
                                                    {row.verified_reference ??
                                                        row.submitted_reference}
                                                </strong>
                                                <small>
                                                    {row.subscriber ??
                                                        row.email ??
                                                        'Awaiting registration'}
                                                </small>
                                            </>
                                        )}
                                    </td>
                                    <td>
                                        {organization ? (
                                            <>
                                                <strong>
                                                    {row.subscriber ??
                                                        'No linked subscriber'}
                                                </strong>
                                                <small>{row.email}</small>
                                            </>
                                        ) : (
                                            <>
                                                <strong>
                                                    {row.organization ??
                                                        'Not provisioned'}
                                                </strong>
                                                {invoices && (
                                                    <small>{row.email}</small>
                                                )}
                                            </>
                                        )}
                                    </td>
                                    <td>
                                        {organization ? (
                                            <StatusBadge
                                                value={
                                                    row.subscription_status ??
                                                    'not recorded'
                                                }
                                            />
                                        ) : subscriptions ? (
                                            <>
                                                <strong>{row.plan}</strong>
                                                <small>{row.cycle}</small>
                                            </>
                                        ) : (
                                            <>
                                                <strong>
                                                    {money(
                                                        Number(row.amount ?? 0),
                                                    )}
                                                </strong>
                                                {payments && (
                                                    <small>
                                                        {row.plan} · {row.cycle}
                                                    </small>
                                                )}
                                            </>
                                        )}
                                    </td>
                                    <td>
                                        <StatusBadge value={row.status} />
                                        {subscriptions &&
                                        row.cancel_at_period_end ? (
                                            <small>
                                                Cancellation scheduled
                                            </small>
                                        ) : null}
                                    </td>
                                    <td>
                                        {subscriptions ? (
                                            <>
                                                <span>
                                                    {timestamp(
                                                        row.period_start,
                                                    )}
                                                </span>
                                                <small>
                                                    to{' '}
                                                    {timestamp(row.period_end)}
                                                </small>
                                            </>
                                        ) : (
                                            timestamp(
                                                invoices
                                                    ? row.issued_at
                                                    : (row.verified_at ??
                                                          row.created_at),
                                            )
                                        )}
                                    </td>
                                    {!organization && (
                                        <td>
                                            <span className="platform-mode">
                                                {mode(row)}
                                            </span>
                                            {payments && (
                                                <>
                                                    <small>
                                                        {row.payment_method ===
                                                        'dummy_card'
                                                            ? 'Dummy Card'
                                                            : row.payment_method ===
                                                                'dummy_fpx'
                                                              ? 'Dummy FPX'
                                                              : row.provider}
                                                    </small>
                                                    {row.bank_name && (
                                                        <small>
                                                            {row.bank_name}
                                                        </small>
                                                    )}
                                                    {row.simulation_scenario ===
                                                        'declined' && (
                                                        <small>
                                                            Card declined
                                                        </small>
                                                    )}
                                                </>
                                            )}
                                        </td>
                                    )}
                                    <td>
                                        <button
                                            className="platform-row-action"
                                            onClick={() => setSelected(row.id)}
                                            aria-label={`View details for ${row.number ?? row.name ?? row.verified_reference ?? row.id}`}
                                        >
                                            View details
                                            <ArrowUpRight size={13} />
                                        </button>
                                        {organization && (
                                            <button
                                                type="button"
                                                className="platform-row-action platform-row-delete"
                                                onClick={() => setDeleting(row)}
                                                aria-label={`Delete ${row.name}`}
                                            >
                                                <Trash2 size={13} />
                                                Delete
                                            </button>
                                        )}
                                        {invoices && (
                                            <div className="platform-document-actions">
                                                <a
                                                    title="View invoice PDF"
                                                    aria-label={`View invoice ${row.number}`}
                                                    href={`/platform/billing/invoices/${row.id}?view=1`}
                                                    target="_blank"
                                                    rel="noreferrer"
                                                >
                                                    <Eye size={14} />
                                                </a>
                                                <a
                                                    title="Download invoice PDF"
                                                    aria-label={`Download invoice ${row.number}`}
                                                    href={`/platform/billing/invoices/${row.id}`}
                                                >
                                                    <Download size={14} />
                                                </a>
                                            </div>
                                        )}
                                    </td>
                                </tr>
                            ))}
                        </tbody>
                    </table>
                ) : (
                    <EmptyState
                        title={`No matching ${section.toLowerCase()}`}
                        description="Adjust the filters or search terms. Only real records from the platform database are shown."
                    />
                )}
            </div>
            <Pagination
                page={props.page}
                total={props.total}
                count={props.rows.length}
                hasMore={props.hasMore}
                filters={filters}
            />
        </>
    );
    return (
        <>
            <MetricCards stats={props.stats} />
            <Panel className="hq-users-panel">
                {organization ? (
                    <DirectoryFilters
                        filters={filters}
                        total={props.total}
                        statuses={statuses}
                        statusLabel="workspace statuses"
                        roles={null}
                        noun="organization"
                        searchLabel="Search organization, subscriber or email"
                        sortOptions={organizationSorts}
                        defaultSort="created_at:desc"
                    />
                ) : (
                    <FiltersToolbar
                        showDates
                        filters={filters}
                        total={props.total}
                        noun={section.slice(0, -1).toLowerCase()}
                        searchLabel={
                            invoices
                                ? 'Search invoice or customer'
                                : 'Search subscriber, organization or reference'
                        }
                        fields={[
                            ...(payments
                                ? [
                                      {
                                          key: 'method',
                                          label: 'Payment method',
                                          options: [
                                              {
                                                  value: 'dummy_card',
                                                  label: 'Dummy Card',
                                              },
                                              {
                                                  value: 'dummy_fpx',
                                                  label: 'Dummy FPX',
                                              },
                                          ],
                                      },
                                  ]
                                : []),
                            {
                                key: 'status',
                                label: 'Status',
                                options: statusOptions(statuses),
                            },
                            {
                                key: 'mode',
                                label: 'Payment mode',
                                options: [
                                    { value: 'dummy', label: 'Dummy / Test' },
                                    { value: 'live', label: 'Live / historical' },
                                ],
                            },
                        ]}
                    />
                )}
                {records}
            </Panel>
            <DeleteOrganizationDialog
                organization={deleting}
                onClose={() => setDeleting(null)}
            />
            {record && (
                <RecordDialog
                    title={
                        organization
                            ? (record.name ?? 'Organization details')
                            : invoices
                              ? `Invoice ${record.number}`
                              : `${section.slice(0, -1)} details`
                    }
                    open
                    onClose={() => setSelected(null)}
                >
                    <dl className="platform-record-facts">
                        {Object.entries(
                            organization
                                ? {
                                      'Organization ID': record.id,
                                      Name: record.name,
                                      Subscriber:
                                          record.subscriber ??
                                          'No linked subscriber',
                                      Email: record.email,
                                      'Workspace status': record.status,
                                      'Subscription status':
                                          record.subscription_status ??
                                          'Not recorded',
                                      Created: timestamp(
                                          record.created_at,
                                          true,
                                      ),
                                  }
                                : {
                                      'Record ID': record.id,
                                      Subscriber:
                                          record.subscriber ??
                                          record.email ??
                                          'Awaiting registration',
                                      Organization:
                                          record.organization ??
                                          'Not provisioned',
                                      Plan: record.plan,
                                      Interval: record.cycle,
                                      Status: record.status,
                                      'Payment mode': mode(record),
                                      Amount:
                                          record.amount === undefined
                                              ? undefined
                                              : money(record.amount),
                                      'Start date': record.period_start
                                          ? timestamp(record.period_start)
                                          : undefined,
                                      'Expiry date': record.period_end
                                          ? timestamp(record.period_end)
                                          : undefined,
                                      'Transaction reference':
                                          record.verified_reference ??
                                          record.submitted_reference,
                                      'Transaction date': timestamp(
                                          record.verified_at ??
                                              record.issued_at ??
                                              record.created_at,
                                          true,
                                      ),
                                      'Subscription ID': record.subscription_id,
                                      'Review note': record.review_note,
                                      'Payment method': record.payment_method,
                                      'Fictional bank': record.bank_name,
                                      'Test scenario':
                                          record.simulation_scenario,
                                  },
                        )
                            .filter(
                                ([, value]) =>
                                    value !== undefined && value !== null,
                            )
                            .map(([key, value]) => (
                                <div key={key}>
                                    <dt>{key}</dt>
                                    <dd>{String(value)}</dd>
                                </div>
                            ))}
                    </dl>
                    {record.invoice_id && (
                        <a
                            className="platform-row-action"
                            href={`/platform/billing/invoices/${record.invoice_id}?view=1`}
                            target="_blank"
                            rel="noreferrer"
                        >
                            <Eye size={14} />
                            View invoice {record.invoice_number}
                        </a>
                    )}
                    {record.invoice_id && (
                        <a
                            className="platform-row-action"
                            href={`/platform/billing/invoices/${record.invoice_id}?type=receipt`}
                        >
                            <Download size={14} aria-hidden="true" />
                            Download Receipt
                        </a>
                    )}
                    {invoices && (
                        <div className="platform-dialog-actions">
                            <a
                                className="platform-row-action"
                                href={`/platform/billing/invoices/${record.id}?view=1`}
                                target="_blank"
                                rel="noreferrer"
                            >
                                <Eye size={14} />
                                View PDF
                            </a>
                            <a
                                className="platform-row-action"
                                href={`/platform/billing/invoices/${record.id}`}
                            >
                                <Download size={14} />
                                Download PDF
                            </a>
                        </div>
                    )}
                    {organization && (
                        <ConfirmedEditor
                            key={`${record.id}-${record.status}`}
                            action={`/platform/billing/organisations/${record.id}`}
                            confirmation="This changes workspace availability. Subscription and membership checks remain in place."
                            initial={{
                                status:
                                    record.status === 'suspended'
                                        ? 'ready'
                                        : 'suspended',
                                reason: '',
                            }}
                            fields={[
                                {
                                    name: 'status',
                                    label: 'Workspace availability',
                                    type: 'select',
                                    options: [
                                        {
                                            value: 'ready',
                                            label: 'Ready · retain subscription checks',
                                        },
                                        {
                                            value: 'suspended',
                                            label: 'Suspend workspace',
                                        },
                                    ],
                                },
                                {
                                    name: 'reason',
                                    label: 'Reason for change',
                                    type: 'textarea',
                                    required: true,
                                },
                            ]}
                            submit="Update organization"
                        />
                    )}
                    {subscriptions &&
                        Boolean(record.paid) &&
                        record.period_end &&
                        new Date(
                            record.period_end.includes('T')
                                ? record.period_end
                                : record.period_end.replace(' ', 'T') + 'Z',
                        ).getTime() > Date.now() &&
                        ['active', 'suspended', 'past_due'].includes(
                            record.status,
                        ) && (
                            <ConfirmedEditor
                                key={`${record.id}-${record.status}`}
                                action={`/platform/subscriptions/${record.id}/state`}
                                confirmation="This changes subscription availability or schedules cancellation at the prepaid period end. No customer data will be deleted."
                                initial={{ action: '', reason: '' }}
                                fields={[
                                    {
                                        name: 'action',
                                        label: 'Subscription action',
                                        type: 'select',
                                        required: true,
                                        options: [
                                            {
                                                value: '',
                                                label: 'Choose an action',
                                            },
                                            {
                                                value: 'suspend',
                                                label: 'Suspend subscription access',
                                            },
                                            {
                                                value: 'reactivate',
                                                label: 'Reactivate unexpired paid access',
                                            },
                                            {
                                                value: 'cancel',
                                                label: 'Cancel at paid period end',
                                            },
                                        ],
                                    },
                                    {
                                        name: 'reason',
                                        label: 'Reason for change',
                                        type: 'textarea',
                                        required: true,
                                    },
                                ]}
                                submit="Update subscription"
                            />
                        )}
                    {payments &&
                        record.provider !== 'dummy' &&
                        ['pending', 'processing'].includes(record.status) && (
                            <ConfirmedEditor
                                key={`review-${record.id}`}
                                action={`/platform/billing/payments/${record.id}/review`}
                                confirmation="Confirm that you have independently verified the payment evidence. Only an exact verified amount and unique settlement reference may activate access."
                                initial={{
                                    decision: '',
                                    amount: record.amount ?? null,
                                    currency: 'MYR',
                                    reference: '',
                                    note: '',
                                }}
                                fields={[
                                    {
                                        name: 'decision',
                                        label: 'Payment decision',
                                        type: 'select',
                                        required: true,
                                        options: [
                                            {
                                                value: '',
                                                label: 'Select decision',
                                            },
                                            {
                                                value: 'paid',
                                                label: 'Independently verified paid',
                                            },
                                            {
                                                value: 'failed',
                                                label: 'Payment not verified / failed',
                                            },
                                        ],
                                    },
                                    {
                                        name: 'amount',
                                        label: 'Verified amount · MYR cents',
                                        type: 'number',
                                        min: 1,
                                    },
                                    {
                                        name: 'reference',
                                        label: 'Unique verified settlement reference',
                                    },
                                    {
                                        name: 'note',
                                        label: 'Verification evidence / reason',
                                        type: 'textarea',
                                        required: true,
                                    },
                                ]}
                                submit="Record payment review"
                            />
                        )}
                    {payments && record.status === 'paid' && (
                        <ConfirmedEditor
                            key={`refund-${record.id}`}
                            action={`/platform/billing/payments/${record.id}/refund`}
                            confirmation={
                                record.provider === 'dummy'
                                    ? 'Record a test refund and cancel this test entitlement. No money will move.'
                                    : 'Only record a refund already completed externally. This cancels the associated subscription and does not transfer funds.'
                            }
                            initial={{ reason: '' }}
                            fields={[
                                {
                                    name: 'reason',
                                    label: 'Refund evidence / reason',
                                    type: 'textarea',
                                    required: true,
                                },
                            ]}
                            submit={
                                record.provider === 'dummy'
                                    ? 'Record test refund'
                                    : 'Record external refund'
                            }
                        />
                    )}
                    {payments &&
                        record.provider === 'dummy' &&
                        record.status !== 'paid' && (
                            <p className="platform-footnote">
                                Dummy outcomes are controlled by the authorized
                                development checkout. This screen does not
                                simulate a bank settlement.
                            </p>
                        )}
                </RecordDialog>
            )}
        </>
    );
}
