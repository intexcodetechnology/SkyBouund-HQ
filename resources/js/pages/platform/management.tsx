import { useState } from "react";
import PlatformOrganisationTools from "@/components/platform-organisation-tools";
import { Check, Pencil, Plus, ShieldCheck, Users } from "lucide-react";
import { money, type Flat } from "@/components/billing-ui";
import { Button } from "@/components/ui/button";
import { PlatformShell, RecordDialog, StatusBadge, type Filters } from "@/components/platform-ui";
import type { Plan } from "@/pages/billing/types";
import AuditLog, { type AuditProps } from "./audit-log";
import Configuration, { type SystemStatus } from "./configuration-view";
import PlanEditor from "./plan-editor";
import RecordsView, { type RecordsProps } from "./records-view";

type Props = {
    organizationOptions?: {id:string;name:string}[];
    section: string;
    plans: Plan[];
    configuration: Flat;
    ready: boolean;
    systemStatus: SystemStatus;
    filters: Filters;
} & Partial<Omit<RecordsProps, "section" | "filters">> &
    Partial<Omit<AuditProps, "rows" | "filters">>;
const featureNames: Record<string, string> = {
    dashboard: "Workspace Dashboard",
    customers: "Customer Database & CRM",
    tasks: "Task Management",
    agents: "Agent Management",
    reports: "Reports & Analytics",
    products: "Product Management",
    "auto-dialing": "Auto Dialing workspace",
    "system-settings": "Workspace Settings",
};
const descriptions: Record<string, string> = {
    Audit: "Explore recorded platform and CRM activity, with clear context, secure metadata and a chronological event timeline.",
    Plans: "Configure monthly packages for 5, 10 and 15 users, including the Admin.",
    Configuration:
        "Manage approved billing and policy details, and review the platform’s operational configuration.",
    Organizations:
        "Monitor real subscriber workspaces, account ownership and organization availability.",
    Subscriptions:
        "Track paid periods, pending onboarding, renewals and authorized subscription changes.",
    Payments:
        "Review recorded transactions and settlement evidence. Simulated transactions are clearly separated from real funds.",
    Invoices:
        "Find billing documents, review payment status and securely view or download invoice PDFs.",
};
export default function Management(props: Props) {
    const [editing, setEditing] = useState(false);
    const [selectedPlan, setSelectedPlan] = useState<string>();
    const plan = props.plans.find((p) => p.id === selectedPlan) ?? props.plans[0];
    const title =
        props.section === "Audit"
            ? "Audit Logs"
            : props.section === "Plans"
              ? "Subscription Plans"
              : props.section === "Configuration"
                ? "System Configuration"
                : props.section;
    return (
        <PlatformShell
            title={title}
            description={
                descriptions[props.section] ??
                "Manage platform operations using recorded system data."
            }
            action={
                props.section === "Plans" ? (
                    <Button onClick={() => setEditing(true)}>
                        {plan ? <Pencil size={14} /> : <Plus size={14} />}
                        {plan ? "Edit Plan" : "Configure Plan"}
                    </Button>
                ) : undefined
            }
        >
            {props.section === "Audit" ? (
                <AuditLog {...(props as unknown as AuditProps)} />
            ) : props.section === "Configuration" ? (
                <Configuration
                    configuration={props.configuration}
                    systemStatus={props.systemStatus}
                    ready={props.ready}
                />
            ) : props.section === "Plans" ? (
                <>
                    <div className="mb-6 flex flex-wrap gap-3" aria-label="Subscription packages">
                        {props.plans.map((p) => (
                            <Button
                                key={p.id}
                                variant={p.id === plan?.id ? "default" : "outline"}
                                onClick={() => setSelectedPlan(p.id)}
                            >
                                {p.limits.users} users · {money(p.monthly_amount ?? 0)}/month
                            </Button>
                        ))}
                    </div>
                    <section
                        className="platform-single-plan platform-section animated-card"
                        data-platform-reveal
                    >
                        <div>
                            <div className="platform-eyebrow">
                                <ShieldCheck size={14} />
                                Monthly subscription package
                            </div>
                            <h2>{plan?.name ?? "Configure your SkyBound HQ plan"}</h2>
                            <p>
                                {plan?.description ||
                                    "Publish one configurable package for subscribers, with monthly and yearly billing options."}
                            </p>
                            <div className="platform-plan-prices">
                                <div>
                                    <span>Monthly billing</span>
                                    <strong>
                                        {plan?.monthly_amount
                                            ? money(plan.monthly_amount)
                                            : "Not configured"}
                                    </strong>
                                    <span>One calendar month per period</span>
                                </div>
                                <div>
                                    <span>Yearly billing</span>
                                    <strong>
                                        {plan?.yearly_amount
                                            ? money(plan.yearly_amount)
                                            : "Not configured"}
                                    </strong>
                                    <span>One calendar year per period</span>
                                </div>
                            </div>
                            <StatusBadge value={plan?.active ? "available" : "not published"} />
                            <p className="platform-footnote">
                                {props.ready
                                    ? "Billing and policy configuration is ready. Existing orders retain their saved price and entitlement snapshots."
                                    : "Checkout remains closed until the required billing details and approved policies are configured."}
                            </p>
                            {props.systemStatus.dummy_enabled && (
                                <p className="platform-footnote">
                                    Development payments are simulations. No real funds are
                                    collected.
                                </p>
                            )}
                        </div>
                        <div>
                            <h3 className="platform-section-subtitle">Included capabilities</h3>
                            {plan ? (
                                <ul className="platform-plan-features">
                                    {Object.entries(plan.features)
                                        .filter(([, enabled]) => enabled)
                                        .map(([feature]) => (
                                            <li key={feature}>
                                                <Check size={14} />
                                                {featureNames[feature] ?? feature}
                                            </li>
                                        ))}
                                </ul>
                            ) : (
                                <p>
                                    Features and usage limits will appear after the plan is
                                    configured.
                                </p>
                            )}
                            {plan && (
                                <div className="platform-plan-limits">
                                    {Object.entries(plan.limits).map(([key, count]) => (
                                        <div key={key}>
                                            <Users size={14} />
                                            <strong>{count}</strong>
                                            <span>{key}</span>
                                        </div>
                                    ))}
                                </div>
                            )}
                            {plan?.terms && (
                                <div className="platform-plan-terms">
                                    <h3>Plan terms</h3>
                                    <p>{plan.terms}</p>
                                </div>
                            )}
                        </div>
                    </section>
                    <RecordDialog
                        title={plan ? "Edit subscription plan" : "Configure subscription plan"}
                        open={editing}
                        onClose={() => setEditing(false)}
                    >
                        <PlanEditor
                            key={`${plan?.id ?? "new"}-${plan?.version ?? 0}`}
                            plan={plan}
                        />
                    </RecordDialog>
                </>
            ) : (
                <>
                    {props.section === "Organizations" && <PlatformOrganisationTools organizations={props.organizationOptions ?? []} />}
                    <RecordsView {...(props as unknown as RecordsProps)} />
                </>
            )}
        </PlatformShell>
    );
}
