import { router } from "@inertiajs/react";
import { Download } from "lucide-react";
import { useState } from "react";

export type HistoryFilters = {
    from: string | null;
    to: string | null;
    status: string | null;
    type: string | null;
};
/** The query string for these filters, leaving out empty ones. */
export function historyQuery(
    org: string | null,
    filters: HistoryFilters,
    extra: Record<string, string> = {},
) {
    return new URLSearchParams(
        Object.entries({ organisation: org, ...filters, ...extra }).filter(
            (entry): entry is [string, string] => !!entry[1],
        ),
    ).toString();
}
const none: HistoryFilters = { from: null, to: null, status: null, type: null };

export default function HistoryFilterBar({
    org,
    filters,
}: {
    org: string | null;
    filters: HistoryFilters;
}) {
    const [draft, setDraft] = useState(filters);
    const apply = (next: HistoryFilters) => {
        setDraft(next);
        // Wait for a valid range: the server rejects an end date before the start date.
        if (next.from && next.to && next.from > next.to) return;
        router.get(`/billing?${historyQuery(org, next)}`, {}, {
            preserveScroll: true,
            preserveState: true,
            replace: true,
        });
    };
    const set = (key: keyof HistoryFilters, value: string) =>
        apply({ ...draft, [key]: value || null });
    const invalid = !!draft.from && !!draft.to && draft.from > draft.to;
    const query = historyQuery(org, draft);
    return (
        <>
            <div className="subscriber-billing-filters">
                <label>
                    From
                    <input
                        type="date"
                        value={draft.from ?? ""}
                        onChange={(event) => set("from", event.target.value)}
                    />
                </label>
                <label>
                    To
                    <input
                        type="date"
                        value={draft.to ?? ""}
                        onChange={(event) => set("to", event.target.value)}
                    />
                </label>
                <label>
                    Status
                    <select
                        value={draft.status ?? ""}
                        onChange={(event) => set("status", event.target.value)}
                    >
                        <option value="">All</option>
                        <option value="paid">Paid</option>
                        <option value="pending">Pending</option>
                        <option value="processing">Processing</option>
                        <option value="failed">Failed</option>
                        <option value="cancelled">Cancelled</option>
                        <option value="refunded">Refunded</option>
                    </select>
                </label>
                <label>
                    Type
                    <select
                        value={draft.type ?? ""}
                        onChange={(event) => set("type", event.target.value)}
                    >
                        <option value="">All</option>
                        <option value="subscription">Subscription</option>
                        <option value="extra_users">Extra users</option>
                    </select>
                </label>
                <button
                    type="button"
                    className="subscriber-billing-button"
                    disabled={!Object.values(draft).some(Boolean)}
                    onClick={() => apply(none)}
                >
                    Clear
                </button>
                {invalid ? (
                    <button type="button" className="subscriber-billing-button is-primary" disabled>
                        <Download size={15} aria-hidden="true" />
                        Download PDF
                    </button>
                ) : (
                    <a
                        className="subscriber-billing-button is-primary"
                        href={`/billing/history.pdf${query ? `?${query}` : ""}`}
                    >
                        <Download size={15} aria-hidden="true" />
                        Download PDF
                    </a>
                )}
            </div>
            {invalid && (
                <p role="alert" className="subscriber-billing-error">
                    The end date must be on or after the start date.
                </p>
            )}
        </>
    );
}
