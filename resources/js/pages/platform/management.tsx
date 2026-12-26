import PlatformOrganisationTools from "@/components/platform-organisation-tools";
import { type Flat } from "@/components/billing-ui";
import { PlatformShell, type Filters } from "@/components/platform-ui";
import type { Plan } from "@/pages/billing/types";
import AuditLog, { type AuditProps } from "./audit-log";
import Configuration, { type SystemStatus } from "./configuration-view";
import PlansView from "./plans-view";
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
const descriptions: Record<string, string> = {
    Audit: "Explore recorded platform and CRM activity, with clear context, secure metadata and a chronological event timeline.",
    Plans: "Create, edit and retire subscription packages. Existing subscribers keep the terms they purchased.",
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
                <PlansView
                    plans={props.plans}
                    ready={props.ready}
                    dummyEnabled={props.systemStatus.dummy_enabled}
                />
            ) : (
                <>
                    {props.section === "Organizations" && <PlatformOrganisationTools organizations={props.organizationOptions ?? []} />}
                    <RecordsView {...(props as unknown as RecordsProps)} />
                </>
            )}
        </PlatformShell>
    );
}
