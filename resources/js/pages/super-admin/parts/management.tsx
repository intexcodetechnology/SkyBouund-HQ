import { type Flat } from "@/components/billing-ui";
import { PlatformShell, type Filters } from "@/components/platform-ui";
import type { Plan } from "@/pages/billing/types";
import Configuration, { type SystemStatus } from "./configuration-view";
import PlansView from "./plans-view";
import RecordsView, { type RecordsProps } from "./records-view";

type Props = {
    section: string;
    plans: Plan[];
    archivedPlans?: Plan[];
    orderedPlanIds?: string[];
    configuration: Flat;
    ready: boolean;
    systemStatus: SystemStatus;
    timezones?: string[];
    filters: Filters;
} & Partial<Omit<RecordsProps, "section" | "filters">>;
const descriptions: Record<string, string> = {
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
        props.section === "Plans"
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
            {props.section === "Configuration" ? (
                <Configuration
                    configuration={props.configuration}
                    systemStatus={props.systemStatus}
                    ready={props.ready}
                    timezones={props.timezones}
                />
            ) : props.section === "Plans" ? (
                <PlansView
                    plans={props.plans}
                    archivedPlans={props.archivedPlans}
                    orderedPlanIds={props.orderedPlanIds}
                    ready={props.ready}
                    dummyEnabled={props.systemStatus.dummy_enabled}
                />
            ) : (
                <RecordsView {...(props as unknown as RecordsProps)} />
            )}
        </PlatformShell>
    );
}
