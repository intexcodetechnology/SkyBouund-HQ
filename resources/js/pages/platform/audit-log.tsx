import { ChevronDown, LockKeyhole } from 'lucide-react';
import {
    EmptyState,
    FiltersToolbar,
    Pagination,
    StatusBadge,
    statusOptions,
    timestamp,
    type Filters,
} from '@/components/platform-ui';
import { Panel } from '@/components/workspace';

type Meta = string | number | boolean | null | { [key: string]: Meta } | Meta[];
export type AuditRecord = {
    id: string | number;
    source: string;
    action: string;
    actor_id: number | null;
    actor_name: string | null;
    organization_name: string | null;
    organisation_id: string | null;
    resource: string;
    entity_id: string | null;
    status: string;
    created_at: string;
    metadata: Meta;
};
export type AuditProps = {
    rows: AuditRecord[];
    filters: Filters;
    total: number;
    nextCursor: string | null;
    options: {
        actors: { id: number; name: string }[];
        organizations: { id: string; name: string }[];
        events: string[];
    };
};
function Metadata({ value }: { value: Meta }) {
    if (value === null || value === undefined) return <span>Not recorded</span>;
    if (typeof value !== 'object')
        return (
            <span>
                {typeof value === 'boolean'
                    ? value
                        ? 'Yes'
                        : 'No'
                    : String(value)}
            </span>
        );
    if (Array.isArray(value) && value.every((v) => typeof v !== 'object'))
        return <span>{value.join(', ') || 'None'}</span>;
    return (
        <dl className="platform-record-facts">
            {Object.entries(value).map(([key, v]) => (
                <div key={key}>
                    <dt>{key.replaceAll('_', ' ')}</dt>
                    <dd>
                        <Metadata value={v} />
                    </dd>
                </div>
            ))}
        </dl>
    );
}
export default function AuditLog(props: AuditProps) {
    return (
        <Panel className="hq-users-panel">
            <FiltersToolbar
                filters={props.filters}
                total={props.total}
                noun="event"
                searchLabel="Search event, actor, organization or resource"
                showDates
                fields={[
                    {
                        key: 'event',
                        label: 'Event type',
                        options: props.options.events.map((v) => ({
                            value: v,
                            label: v,
                        })),
                    },
                    {
                        key: 'actor',
                        label: 'Actor',
                        options: [
                            { value: 'system', label: 'System / CLI' },
                            ...props.options.actors.map((v) => ({
                                value: String(v.id),
                                label: v.name,
                            })),
                        ],
                    },
                    {
                        key: 'organization',
                        label: 'Organization',
                        options: props.options.organizations.map((v) => ({
                            value: v.id,
                            label: v.name,
                        })),
                    },
                    {
                        key: 'status',
                        label: 'Status',
                        options: statusOptions([
                            'recorded',
                            'failed',
                            'pending',
                            'suspended',
                        ]),
                    },
                ]}
            />
            <p className="platform-audit-note">
                <LockKeyhole size={13} />
                Read-only activity history · Sensitive metadata is masked ·
                Times shown in Malaysia time. “Recorded” confirms an event was
                logged, not a separately verified outcome.
            </p>
            {props.rows.length ? (
                <div className="platform-audit-list">
                    <div
                        className="platform-audit-summary platform-audit-labels"
                        aria-hidden="true"
                    >
                        <span>Date & time</span>
                        <span>Event</span>
                        <span>Actor</span>
                        <span>Organization</span>
                        <span>Resource</span>
                        <span>Outcome</span>
                        <span />
                    </div>
                    {props.rows.map((row) => (
                        <details
                            className="platform-audit-record animated-card"
                            key={`${row.source}-${row.id}`}
                        >
                            <summary className="platform-audit-summary">
                                <time
                                    dateTime={
                                        row.created_at.replace(' ', 'T') + 'Z'
                                    }
                                >
                                    {timestamp(row.created_at, true)}
                                </time>
                                <strong>{row.action}</strong>
                                <span>
                                    {row.actor_name ??
                                        (row.actor_id
                                            ? `User ${row.actor_id}`
                                            : 'System / CLI')}
                                </span>
                                <span>
                                    {row.organization_name ?? 'Platform scope'}
                                </span>
                                <span className="platform-audit-resource">
                                    {row.resource}
                                </span>
                                <StatusBadge value={row.status} />
                                <ChevronDown
                                    size={15}
                                    aria-label="Expand activity details"
                                />
                            </summary>
                            <div className="platform-audit-body">
                                <dl className="platform-record-facts">
                                    <div>
                                        <dt>Event ID</dt>
                                        <dd>
                                            {row.source}:{row.id}
                                        </dd>
                                    </div>
                                    <div>
                                        <dt>Timestamp · MYT</dt>
                                        <dd>
                                            {timestamp(row.created_at, true)}
                                        </dd>
                                    </div>
                                    <div>
                                        <dt>Actor</dt>
                                        <dd>
                                            {row.actor_name ?? 'System / CLI'}
                                            {row.actor_id
                                                ? ` · ${row.actor_id}`
                                                : ''}
                                        </dd>
                                    </div>
                                    <div>
                                        <dt>Organization</dt>
                                        <dd>
                                            {row.organization_name ??
                                                'Platform scope'}
                                            {row.organisation_id && (
                                                <small className="block">
                                                    {row.organisation_id}
                                                </small>
                                            )}
                                        </dd>
                                    </div>
                                    <div>
                                        <dt>Resource ID</dt>
                                        <dd>
                                            {row.entity_id ?? 'Not recorded'}
                                        </dd>
                                    </div>
                                    <div>
                                        <dt>Outcome</dt>
                                        <dd>
                                            <StatusBadge value={row.status} />
                                        </dd>
                                    </div>
                                </dl>
                                <section className="platform-audit-meta">
                                    <h3>Recorded event details</h3>
                                    {row.metadata &&
                                    Object.keys(Object(row.metadata)).length ? (
                                        <Metadata value={row.metadata} />
                                    ) : (
                                        <p>
                                            No additional metadata was recorded
                                            for this event.
                                        </p>
                                    )}
                                </section>
                                <details className="platform-audit-json">
                                    <summary>View masked JSON details</summary>
                                    <pre>
                                        {JSON.stringify(row.metadata, null, 2)}
                                    </pre>
                                </details>
                            </div>
                        </details>
                    ))}
                </div>
            ) : (
                <EmptyState
                    title="No activities match these filters"
                    description="Change the event type, date range or search terms. Only recorded system events appear here."
                />
            )}
            <Pagination
                total={props.total}
                count={props.rows.length}
                filters={props.filters}
                nextCursor={props.nextCursor}
                page={Number(props.filters.page ?? 1)}
            />
        </Panel>
    );
}
