import { router } from "@inertiajs/react";
import {
    Plus,
    Trash2,
    X,
    Pencil,
    Eye,
    EyeOff,
} from "lucide-react";
import { useState } from "react";
import { date, money } from "@/components/billing-ui";
import { CardAction, PersonCard, PersonCards, type CardLine } from "@/components/person-card";
import { MetricCards, RecordDialog } from "@/components/platform-ui";
import { Button } from "@/components/ui/button";
import {
    Dialog,
    DialogContent,
    DialogDescription,
    DialogHeader,
    DialogTitle,
} from "@/components/ui/dialog";
import { Empty, Panel } from "@/components/workspace";
import type { Plan } from "@/pages/billing/types";
import PlanEditor from "./plan-editor";

/** A plan counts as published unless it says otherwise, matching the database default. */
const isPublished = (plan: Plan) => plan.published !== false;

const price = (amount: number | null, period: string) =>
    amount ? `${money(amount)} / ${period}` : "Not offered";

/** The facts shown on every plan card, current or archived. */
const planLines = (plan: Plan): CardLine[] => [
    {
        label: "Monthly",
        value: price(plan.monthly_amount, "month"),
        accent: Boolean(plan.monthly_amount),
    },
    { label: "Yearly", value: price(plan.yearly_amount, "year") },
    {
        label: "Seats",
        value: `${plan.limits.users} users · ${plan.limits.agents} agents`,
    },
    { label: "Branches", value: plan.limits.branches },
    {
        label: "Features",
        value: `${Object.values(plan.features).filter(Boolean).length} of ${Object.keys(plan.features).length || 8}`,
    },
];

/** Subscription plans as cards, like the Users page: create, edit, publish, delete and unarchive. */
export default function PlansView({
    plans,
    archivedPlans = [],
    orderedPlanIds = [],
    ready,
    dummyEnabled,
}: {
    plans: Plan[];
    archivedPlans?: Plan[];
    /** Plans someone has ordered: they cannot be deleted, so Delete is hidden. */
    orderedPlanIds?: string[];
    ready: boolean;
    dummyEnabled: boolean;
}) {
    const [editing, setEditing] = useState<Plan | "new" | null>(null);
    const [deleting, setDeleting] = useState<Plan | null>(null);
    const [busy, setBusy] = useState<string | null>(null);
    const published = plans.filter(isPublished).length;

    const publish = (plan: Plan, value: boolean) =>
        router.post(
            `/platform/billing/plans/${plan.id}/publish`,
            { published: value, version: plan.version },
            {
                preserveScroll: true,
                onStart: () => setBusy(plan.id),
                onFinish: () => setBusy(null),
            },
        );

    const unarchive = (plan: Plan) =>
        router.post(
            `/platform/billing/plans/${plan.id}/unarchive`,
            { version: plan.version },
            {
                preserveScroll: true,
                onStart: () => setBusy(plan.id),
                onFinish: () => setBusy(null),
            },
        );

    const remove = () => {
        if (!deleting) return;
        router.delete(`/platform/billing/plans/${deleting.id}`, {
            data: { version: deleting.version },
            preserveScroll: true,
            onStart: () => setBusy(deleting.id),
            onFinish: () => setBusy(null),
            onSuccess: () => setDeleting(null),
        });
    };

    return (
        <>
            <MetricCards
                stats={{
                    "Total plans": plans.length,
                    Published: published,
                    Drafts: plans.length - published,
                }}
            />
            <Panel className="hq-users-panel">
                <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
                    <p className="text-sm text-muted-foreground">
                        Only <strong>published</strong> plans appear on the public
                        Plans page.{" "}
                        {ready
                            ? "Existing orders keep the price and features they were bought with."
                            : "Checkout stays closed until System Configuration is complete."}
                        {dummyEnabled && " Development payments are simulations; no real money moves."}
                    </p>
                    <Button onClick={() => setEditing("new")}>
                        <Plus size={15} />
                        New Plan
                    </Button>
                </div>
                <PersonCards>
                    {plans.map((plan) => {
                        const live = isPublished(plan);
                        return (
                            <PersonCard
                                key={plan.id}
                                name={plan.name}
                                showAvatar={false}
                                tone={live ? "ok" : "wait"}
                                status={live ? "Published" : "Draft · not on the Plans page"}
                                lines={planLines(plan)}
                                actions={
                                    <>
                                        <CardAction
                                            onClick={() => setEditing(plan)}
                                            label={`Edit ${plan.name}`}
                                        >
                                            <Pencil aria-hidden="true" /> Edit
                                        </CardAction>
                                        <CardAction
                                            onClick={() => busy || publish(plan, !live)}
                                            label={`${live ? "Unpublish" : "Publish"} ${plan.name}`}
                                        >
                                            {live ? <EyeOff aria-hidden="true" /> : <Eye aria-hidden="true" />}
                                            {busy === plan.id ? "Saving…" : live ? "Unpublish" : "Publish"}
                                        </CardAction>
                                        {!orderedPlanIds.includes(plan.id) && (
                                            <CardAction
                                                danger="delete"
                                                onClick={() => setDeleting(plan)}
                                                label={`Delete ${plan.name}`}
                                            >
                                                <Trash2 aria-hidden="true" /> Delete
                                            </CardAction>
                                        )}
                                    </>
                                }
                            />
                        );
                    })}
                </PersonCards>
                {plans.length === 0 && (
                    <Empty>No plans yet. Press New Plan to create your first package.</Empty>
                )}
            </Panel>

            {archivedPlans.length > 0 && (
                <Panel className="hq-users-panel mt-5">
                    <details>
                        <summary className="cursor-pointer font-semibold">
                            Archived plans ({archivedPlans.length})
                        </summary>
                        <p className="my-4 text-sm text-muted-foreground">
                            Customers cannot see or buy these plans; existing subscribers
                            keep their terms. Unarchive returns a plan to the list above
                            as a draft, ready to edit and publish.
                        </p>
                        <PersonCards>
                            {archivedPlans.map((plan) => (
                                <PersonCard
                                    key={plan.id}
                                    name={plan.name}
                                    showAvatar={false}
                                    tone="off"
                                    status="Archived"
                                    lines={[
                                        ...planLines(plan),
                                        { label: "Archived on", value: date(plan.archived_at) },
                                    ]}
                                    actions={
                                        <CardAction
                                            onClick={() => busy || unarchive(plan)}
                                            label={`Unarchive ${plan.name}`}
                                        >
                                            {busy === plan.id ? "Saving…" : "Unarchive"}
                                        </CardAction>
                                    }
                                />
                            ))}
                        </PersonCards>
                    </details>
                </Panel>
            )}

            <RecordDialog
                title={editing === "new" ? "Create subscription plan" : "Edit subscription plan"}
                open={editing !== null}
                onClose={() => setEditing(null)}
            >
                {editing !== null && (
                    <PlanEditor
                        key={editing === "new" ? "new" : `${editing.id}-${editing.version}`}
                        plan={editing === "new" ? undefined : editing}
                        onSaved={() => setEditing(null)}
                    />
                )}
            </RecordDialog>

            <Dialog
                open={deleting !== null}
                onOpenChange={(open) => {
                    if (!open && !busy) setDeleting(null);
                }}
            >
                <DialogContent>
                    <DialogHeader>
                        <DialogTitle>Delete {deleting?.name}?</DialogTitle>
                        <DialogDescription>
                            Nobody has ordered this plan, so it will be deleted permanently.
                            If an order arrives first, it moves to Archived plans instead.
                        </DialogDescription>
                    </DialogHeader>
                    <div className="platform-dialog-actions">
                        <Button variant="outline" disabled={busy !== null} onClick={() => setDeleting(null)}>
                            <X aria-hidden="true" />
                            Cancel
                        </Button>
                        <Button variant="destructive" disabled={busy !== null} onClick={remove}>
                            <Trash2 size={14} />
                            {busy ? "Deleting…" : "Delete Plan"}
                        </Button>
                    </div>
                </DialogContent>
            </Dialog>
        </>
    );
}
