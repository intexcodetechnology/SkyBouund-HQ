import { router } from "@inertiajs/react";
import { ArrowUpRight, ShieldCheck, Users } from "lucide-react";
import {
    ConfirmedEditor,
    EmptyState,
    FiltersToolbar,
    MetricCards,
    Pagination,
    PlatformShell,
    RecordDialog,
    SortHeading,
    StatusBadge,
    statusOptions,
    timestamp,
    type Filters,
} from "@/components/platform-ui";
import { useState } from "react";

type Row = {
    id: number;
    user_code: string | null;
    name: string;
    email: string;
    account_status: string;
    platform_role: string | null;
    portal_role?: string;
    company_name: string | null;
    organisation_id: string | null;
    workspace_status: string | null;
    subscription_status: string | null;
    created_at: string;
    last_login_at: string | null;
};
export default function Directory({
    section,
    rows,
    page,
    total,
    hasMore,
    filters,
    stats,
}: {
    section: string;
    rows: Row[];
    page: number;
    total: number;
    hasMore: boolean;
    filters: Filters;
    stats: Record<string, number>;
}) {
    const [selected, setSelected] = useState<number | null>(null);
    const user = rows.find((row) => row.id === selected);
    const subscribers = section === "Subscribers";
    return (
        <PlatformShell
            title={subscribers ? "Subscriber Management" : "User Management"}
            description={
                subscribers
                    ? "Review subscriber accounts, workspace availability and recorded subscription status in one place."
                    : "Manage account access while preserving the designated Super Admin and subscriber permissions."
            }
            action={
                <span className="platform-status">
                    <Users size={12} />
                    {total.toLocaleString()} matching accounts
                </span>
            }
        >
            <MetricCards stats={stats} />
            <FiltersToolbar
                filters={filters}
                searchLabel="Search name, email or organization"
                fields={[
                    {
                        key: "status",
                        label: subscribers ? "Subscription status" : "Account status",
                        options: statusOptions(
                            subscribers
                                ? [
                                      "active",
                                      "expired",
                                      "pending_payment",
                                      "pending_registration",
                                      "pending_verification",
                                      "suspended",
                                      "cancelled",
                                  ]
                                : ["active", "pending_verification", "suspended"],
                        ),
                    },
                    ...(!subscribers
                        ? [
                              {
                                  key: "role",
                                  label: "Role",
                                  options: [
                                      {
                                          value: "super_admin",
                                          label: "Super Admin",
                                      },
                                      {
                                          value: "subscriber",
                                          label: "Workspace accounts",
                                      },
                                      { value: "admin", label: "Admin" },
                                      { value: "agent", label: "Agent" },
                                      { value: "manager", label: "Manager" },
                                  ],
                              },
                          ]
                        : []),
                ]}
            />
            <div className="platform-table-wrap">
                {rows.length ? (
                    <table className="platform-table">
                        <caption className="sr-only">{section} records</caption>
                        <thead>
                            <tr>
                                <th
                                    aria-sort={
                                        filters.sort === "name"
                                            ? filters.direction === "desc"
                                                ? "descending"
                                                : "ascending"
                                            : "none"
                                    }
                                >
                                    <SortHeading
                                        label={subscribers ? "Subscriber" : "User"}
                                        field="name"
                                        filters={filters}
                                    />
                                </th>
                                <th>Account role</th>
                                <th>
                                    <SortHeading
                                        label="Organization"
                                        field="company_name"
                                        filters={filters}
                                    />
                                </th>
                                <th>Account status</th>
                                <th>Subscription</th>
                                <th>
                                    <SortHeading
                                        label="Registered"
                                        field="created_at"
                                        filters={filters}
                                    />
                                </th>
                                <th>Actions</th>
                            </tr>
                        </thead>
                        <tbody>
                            {rows.map((row) => (
                                <tr key={row.id}>
                                    <td>
                                        <div className="platform-person">
                                            <span className="platform-person-avatar">
                                                {row.name
                                                    .trim()
                                                    .split(/\s+/)
                                                    .slice(0, 2)
                                                    .map((n) => n[0])
                                                    .join("")}
                                            </span>
                                            <div>
                                                <strong>{row.name}</strong>
                                                <small>{row.email}</small>
                                            </div>
                                        </div>
                                    </td>
                                    <td>
                                        {row.platform_role === "super_admin" ? (
                                            <span className="platform-role">
                                                <ShieldCheck size={12} />
                                                Super Admin
                                            </span>
                                        ) : row.portal_role === "admin" ? (
                                            "Admin"
                                        ) : row.portal_role === "manager" ? (
                                            "Manager"
                                        ) : (
                                            "Agent"
                                        )}
                                    </td>
                                    <td>
                                        <strong>{row.company_name ?? "No linked workspace"}</strong>
                                        {row.workspace_status && (
                                            <small>{row.workspace_status}</small>
                                        )}
                                    </td>
                                    <td>
                                        <StatusBadge value={row.account_status} />
                                    </td>
                                    <td>
                                        {row.platform_role === "super_admin" ? (
                                            <small>Subscription exempt</small>
                                        ) : (
                                            <StatusBadge
                                                value={row.subscription_status ?? "not recorded"}
                                            />
                                        )}
                                    </td>
                                    <td>{timestamp(row.created_at)}</td>
                                    <td>
                                        <button
                                            className="platform-row-action"
                                            onClick={() => setSelected(row.id)}
                                            aria-label={`View details for ${row.name}`}
                                        >
                                            View details
                                            <ArrowUpRight size={13} />
                                        </button>
                                    </td>
                                </tr>
                            ))}
                        </tbody>
                    </table>
                ) : (
                    <EmptyState
                        title={`No matching ${section.toLowerCase()}`}
                        description="Try another name, email or status. Accounts will appear here when they are registered."
                    />
                )}
            </div>
            <Pagination
                filters={filters}
                page={page}
                total={total}
                count={rows.length}
                hasMore={hasMore}
            />
            {user && (
                <RecordDialog title={user.name} open onClose={() => setSelected(null)}>
                    <dl className="platform-record-facts">
                        {Object.entries({
                            "Account ID": user.user_code ?? user.id,
                            Email: user.email,
                            Role:
                                user.platform_role === "super_admin"
                                    ? "Super Admin"
                                    : user.portal_role === "admin"
                                      ? "Admin"
                                      : user.portal_role === "manager"
                                        ? "Manager"
                                        : "Agent",
                            Organization: user.company_name ?? "Not linked",
                            "Workspace ID": user.organisation_id ?? "Not provisioned",
                            "Workspace status": user.workspace_status ?? "Not provisioned",
                            "Subscription status":
                                user.platform_role === "super_admin"
                                    ? "Exempt"
                                    : (user.subscription_status ?? "Not recorded"),
                            "Last login": timestamp(user.last_login_at, true),
                            Registered: timestamp(user.created_at, true),
                        }).map(([key, value]) => (
                            <div key={key}>
                                <dt>{key}</dt>
                                <dd>{value}</dd>
                            </div>
                        ))}
                    </dl>
                    {user.platform_role !== "super_admin" && (
                        <button
                            className="platform-row-action"
                            onClick={() => router.post(`/platform/users/${user.id}/password-reset`)}
                        >
                            Queue password reset email
                        </button>
                    )}
                    {user.platform_role === "super_admin" ? (
                        <p className="platform-footnote">
                            The designated Super Admin is protected and cannot be suspended or
                            modified through subscriber management.
                        </p>
                    ) : (
                        <ConfirmedEditor
                            key={`${user.id}-${user.account_status}`}
                            action={`/platform/users/${user.id}/status`}
                            confirmation="This changes account availability. Verification, paid entitlement and workspace permissions will continue to be enforced."
                            initial={{
                                status:
                                    user.account_status === "suspended" ? "active" : "suspended",
                                reason: "",
                            }}
                            fields={[
                                {
                                    name: "status",
                                    label: "Account availability",
                                    type: "select",
                                    options: [
                                        {
                                            value: "active",
                                            label: "Reactivate · verification still required",
                                        },
                                        {
                                            value: "suspended",
                                            label: "Suspend account access",
                                        },
                                    ],
                                },
                                {
                                    name: "reason",
                                    label: "Administrative reason",
                                    type: "textarea",
                                    required: true,
                                },
                            ]}
                            submit="Update account status"
                        />
                    )}
                </RecordDialog>
            )}
        </PlatformShell>
    );
}
